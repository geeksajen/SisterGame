import { describe, expect, it } from 'vitest'
import { BOARDS } from './carve'
import { CarveRide } from './carve-ride'
import { FreeRide } from './freeride'
import { GROVE_LANE, TREE_CELL, type Grove, type Tree } from './resort'
import { loadResort } from './resorts/local'
import type { SimEvent } from './skater'

/** 官方地圖上的其他四區樹林；霧冰樹林 A 在 grove.test.ts。 */
const nekoma = loadResort('nekoma')
const idle = { steer: 0, up: false, down: false, jump: false }
const DT = 1 / 60
const runNamed = (name: string) => nekoma.runs.find((r) => r.name === name)!
const riderOf = (rig: string, along = 0, run = nekoma.runs[0]) => {
  const start = { ...nekoma.starts[0], run, along }, board = BOARDS.find((b) => b.id === rig)
  return board ? new CarveRide(nekoma, start, board.id, 'instant') : new FreeRide(nekoma, start, 'instant')
}
const RIGS = ['輕鬆操控', ...BOARDS.map((b) => b.id)]

/** 站在樹林區裡某個長度位置，往右偏 aside 公尺，面向前方。 */
function placeIn(f: FreeRide, grove: Grove, along: number, aside = 0) {
  const p = nekoma.pointOn(grove, along), x = p.x + Math.cos(p.heading) * aside, z = p.z + Math.sin(p.heading) * aside
  return Object.assign(f, { x, z, y: nekoma.heightAt(x, z), heading: p.heading, speed: 9 })
}
/** 滑到離開樹林 3 秒後；回傳發生過的事。 */
function ride(f: FreeRide, steer = () => 0) {
  const events: SimEvent[] = []
  for (let out = 0; out < 3 && f.time < 90;) {
    f.update(DT, { ...idle, steer: steer() })
    events.push(...f.events)
    f.events = []
    out = f.grove || f.time < 1 ? 0 : out + DT
  }
  return events
}
function treesIn(grove: Grove) {
  const trees: Tree[] = [], cells = (k: 0 | 1) => grove.path.map((p) => Math.floor(p[k] / TREE_CELL))
  for (let i = Math.min(...cells(0)) - 9; i <= Math.max(...cells(0)) + 9; i++) {
    for (let j = Math.min(...cells(1)) - 9; j <= Math.max(...cells(1)) + 9; j++) {
      const t = nekoma.treeAt(i, j)
      if (t && nekoma.groveAt(t.x, t.z)?.grove === grove) trees.push(t)
    }
  }
  return trees
}
/** 反應慢 0.25 秒、只能按左右的人，看著縫滑。 */
function threader(f: FreeRide, trees: Tree[]) {
  const queue: number[] = []
  return () => {
    const sin = Math.sin(f.heading), cos = Math.cos(f.heading)
    const seen = trees.map((t) => ({ far: (t.x - f.x) * sin - (t.z - f.z) * cos, side: (t.x - f.x) * cos + (t.z - f.z) * sin })).filter((t) => t.far > 1 && t.far < 17 && Math.abs(t.side) < 12)
    const down = f.grove ? nekoma.pointOn(f.grove.grove, f.grove.along + 15).heading : f.heading
    let best = 0, score = -Infinity
    for (let turn = -0.8; turn <= 0.81; turn += 0.1) {
      const room = Math.min(4, ...seen.map((t) => Math.abs(t.side * Math.cos(turn) - t.far * Math.sin(turn)) + Math.max(0, t.far - 8) * 0.15))
      const s = room * 1.2 - Math.abs(turn) * 0.8 - Math.abs(Math.atan2(Math.sin(f.heading + turn - down), Math.cos(f.heading + turn - down))) * 1.5
      if (s > score) [best, score] = [turn, s]
    }
    queue.push(Math.abs(best) > 0.06 ? Math.sign(best) : 0)
    return queue.length > 0.25 / DT ? queue.shift()! : 0
  }
}

describe.each([
  ['霧冰樹林 B', '霧冰 1', '山頂 4'],
  ['霧冰樹林 C', '霧冰 3', '霧冰 3'],
  ['黑樹林 D', '黑谷 3', '黑谷 4'],
  ['白樹林 E', '白谷 1', '白谷 1'],
])('樹林區：%s', (name, from, to) => {
  const grove = nekoma.groves.find((g) => g.name === name)!, trees = treesIn(grove)

  it(`從${from}進去，一路下坡，出來接到${to}`, () => {
    expect(nekoma.outlook(runNamed(from), 0, 900).junctions.some((j) => j.run === grove)).toBe(true)
    const heights = Array.from({ length: Math.ceil(grove.length / 20) }, (_, i) => nekoma.pointOn(grove, i * 20)).map((p) => nekoma.slopeHeight(p.x, p.z))
    expect(heights.every((y, i) => !i || y < heights[i - 1])).toBe(true)
    const out = nekoma.pointOn(grove, grove.length)
    expect(nekoma.near(out.x, out.z).some((n) => n.run.name === to && n.gap < n.width)).toBe(true)
    expect(nekoma.ending(grove)?.run?.name).toBe(to)
  })

  it('小路上沒有樹，也沒有柱子和房子擋著', () => {
    expect(trees.length).toBeGreaterThan(150)
    for (let s = 4; s < grove.length - 4; s += 2) {
      const p = nekoma.laneAt(grove, s)
      expect(Math.min(...trees.map((t) => Math.hypot(t.x - p.x, t.z - p.z)))).toBeGreaterThan(GROVE_LANE - 0.6)
      expect(nekoma.postAt(p.x, p.z, 1.5)).toBeFalsy()
    }
  })

  it.each(RIGS)('%s：放開方向鍵會滑出來，不會撞樹', (rig) => {
    const f = placeIn(riderOf(rig), grove, 16)
    const events = ride(f)
    expect(events.filter((e) => e.type === 'crash' || e.type === 'return')).toEqual([])
    expect(events.filter((e) => e.type === 'grove')).toMatchObject([{ name, clean: true }])
    expect(f.visited.map((r) => r.name)).toEqual([name, to])
  })

  it.each(['輕鬆操控', 'gs', 'all'])('%s：反應慢的人看著縫滑，很少撞樹', (rig) => {
    let falls = 0
    for (let k = -2; k <= 2; k++) {
      const f = placeIn(riderOf(rig), grove, 24, k * 3)
      falls += ride(f, threader(f, trees)).filter((e) => e.type === 'crash').length
    }
    expect(falls / 5).toBeLessThan(1.5)
  })
})

it('沒有要進去的人，順著滑道不會被帶進樹林', () => {
  for (const name of ['霧冰 1', '霧冰 2', '霧冰 3', '山頂 4', '黑谷 2', '黑谷 3', '黑谷 4', '白谷 1']) for (const rig of ['輕鬆操控', 'gs']) {
    const f = riderOf(rig, 0, runNamed(name)), p = nekoma.pointOn(f.start.run, 0)
    Object.assign(f, { x: p.x, z: p.z, y: nekoma.heightAt(p.x, p.z), heading: p.heading, speed: 6 })
    for (; f.time < 45 && f.finishTime === null;) {
      f.update(DT, idle)
      expect(f.grove, name).toBeNull()
    }
  }
})
