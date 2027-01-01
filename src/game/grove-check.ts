import { describe, expect, it } from 'vitest'
import { BOARDS } from './carve'
import { CarveRide } from './carve-ride'
import { FreeRide } from './freeride'
import { GROVE_LANE, TREE_CELL, type Grove, type Tree } from './resort'
import type { ResortId } from './resorts'
import { loadResort } from './resorts/local'
import type { SimEvent } from './skater'

const idle = { steer: 0, up: false, down: false, jump: false }
const DT = 1 / 60
const RIGS = ['放鬆', ...BOARDS.map((b) => b.id)]

/** 每一片樹林要檢查什麼，每座雪場共用。rows 是樹林、從哪條進去、出來接到哪條；calm 是經過樹林旁邊、不能被帶進去的雪道。 */
export function checkGroves(id: ResortId, rows: [string, string, string][], calm: string[] = []) {
  const place = loadResort(id)
  const runNamed = (name: string) => place.runs.find((r) => r.name === name)!
  const riderOf = (rig: string, along = 0, run = place.runs[0]) => {
    const start = { ...place.starts[0], run, along }, board = BOARDS.find((b) => b.id === rig)
    return board ? new CarveRide(place, start, board.id, 'instant') : new FreeRide(place, start, 'instant')
  }
  /** 站在樹林區裡某個長度位置，往右偏 aside 公尺，面向前方。 */
  function placeIn(f: FreeRide, grove: Grove, along: number, aside = 0) {
    const p = place.pointOn(grove, along), x = p.x + Math.cos(p.heading) * aside, z = p.z + Math.sin(p.heading) * aside
    return Object.assign(f, { x, z, y: place.heightAt(x, z), heading: p.heading, speed: 9 })
  }
  /** 滑到離開樹林 3 秒後；回傳發生過的事。 */
  function ride(f: FreeRide, steer = () => 0) {
    const events: SimEvent[] = []
    for (let out = 0; out < 3 && f.time < 200;) {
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
        const t = place.treeAt(i, j)
        if (t && place.groveAt(t.x, t.z)?.grove === grove) trees.push(t)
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
      const down = f.grove ? place.pointOn(f.grove.grove, f.grove.along + 15).heading : f.heading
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

  describe.each(rows)('樹林區：%s', (name, from, to) => {
    const grove = place.groves.find((g) => g.name === name)!, trees = treesIn(grove)

    it(`從${from}進去，一路下坡，出來接到${to}`, () => {
      expect(place.outlook(runNamed(from), 0, 900).junctions.some((j) => j.run === grove)).toBe(true)
      const heights = Array.from({ length: Math.ceil(grove.length / 20) }, (_, i) => place.pointOn(grove, i * 20)).map((p) => place.slopeHeight(p.x, p.z))
      expect(heights.every((y, i) => !i || y < heights[i - 1])).toBe(true)
      const out = place.pointOn(grove, grove.length)
      expect(place.near(out.x, out.z).some((n) => n.run.name === to && n.gap < n.width)).toBe(true)
      expect(place.ending(grove)?.run?.name).toBe(to)
    })

    it('小路上沒有樹，也沒有柱子和房子擋著', () => {
      expect(trees.length).toBeGreaterThan(150)
      for (let s = 4; s < grove.length - 4; s += 2) {
        const p = place.laneAt(grove, s)
        expect(Math.min(...trees.map((t) => Math.hypot(t.x - p.x, t.z - p.z)))).toBeGreaterThan(GROVE_LANE - 0.65)
        expect(place.postAt(p.x, p.z, 1.5)).toBeFalsy()
      }
    })

    it.each(RIGS)('%s：放開方向鍵會滑出來，不會撞樹', (rig) => {
      const f = placeIn(riderOf(rig), grove, 16)
      const events = ride(f)
      expect(events.filter((e) => e.type === 'crash' || e.type === 'return')).toEqual([])
      expect(events.filter((e) => e.type === 'grove')).toMatchObject([{ name, clean: true }])
      expect(f.visited.map((r) => r.name)).toEqual([name, to])
    })

    it.each(['放鬆', 'gs', 'all'])('%s：反應慢的人看著縫滑，很少撞樹', (rig) => {
      let falls = 0
      for (let k = -2; k <= 2; k++) {
        const f = placeIn(riderOf(rig), grove, 24, k * 3)
        falls += ride(f, threader(f, trees)).filter((e) => e.type === 'crash').length
      }
      expect(falls / 5).toBeLessThan(1.5)
    })
  })

  if (calm.length) it('沒有要進去的人，順著滑道不會被帶進樹林', () => {
    for (const name of calm) for (const rig of ['放鬆', 'gs']) {
      const f = riderOf(rig, 0, runNamed(name)), p = place.pointOn(f.start.run, 0)
      Object.assign(f, { x: p.x, z: p.z, y: place.heightAt(p.x, p.z), heading: p.heading, speed: 6 })
      for (; f.time < 45 && f.finishTime === null;) {
        f.update(DT, idle)
        expect(f.grove, name).toBeNull()
      }
    }
  })
}
