import { describe, expect, it } from 'vitest'
import { BOARDS } from './carve'
import { CarveRide } from './carve-ride'
import { FreeRide } from './freeride'
import { TREE_CELL, type Tree } from './resort'
import { loadResort } from './resorts/local'
import type { SimEvent } from './skater'

const nekoma = loadResort('nekoma')
const [grove] = nekoma.groves
const runNamed = (name: string) => nekoma.runs.find((r) => r.name === name)!
const frozen = runNamed('霧冰 1'), peak = runNamed('山頂 3')
const start = { ...nekoma.starts.find((s) => s.name === '霧冰纜椅')!, run: frozen, along: 0 }
const idle = { steer: 0, up: false, down: false, jump: false }
const DT = 1 / 60

/** 站在樹林區裡某個長度位置，面向前方。 */
function placeIn<T extends FreeRide>(f: T, along: number) {
  const { x, z, heading } = nekoma.pointOn(grove, along)
  return Object.assign(f, { x, z, y: nekoma.heightAt(x, z), heading, speed: 9 })
}
/** 滑到 until 成立為止，steer 決定每一步往哪邊轉；回傳發生過的事。 */
function ride(f: FreeRide, until: () => boolean, steer = () => 0) {
  const events: SimEvent[] = []
  while (!until() && f.time < 120) {
    f.update(DT, { ...idle, steer: steer() })
    events.push(...f.events)
    f.events = []
  }
  return events
}
function treesIn() {
  const trees: Tree[] = []
  const cells = (k: 0 | 1) => grove.path.map((p) => Math.floor(p[k] / TREE_CELL))
  for (let i = Math.min(...cells(0)) - 8; i <= Math.max(...cells(0)) + 8; i++) {
    for (let j = Math.min(...cells(1)) - 8; j <= Math.max(...cells(1)) + 8; j++) {
      const t = nekoma.treeAt(i, j)
      if (t && nekoma.groveAt(t.x, t.z)) trees.push(t)
    }
  }
  return trees
}

describe('樹林區：霧冰樹林 A', () => {
  it('從山頂 3 往右進去，一路下坡，出來接到山頂 4', () => {
    const fork = nekoma.outlook(frozen, 0, 600).junctions.find((j) => j.run === grove)
    expect(fork?.side).toBe(1)
    expect(nekoma.outlook(peak, 0, 600).junctions.some((j) => j.run === grove)).toBe(true)
    let before = Infinity
    for (let s = 0; s <= grove.length; s += 20) {
      const p = nekoma.pointOn(grove, s), y = nekoma.heightAt(p.x, p.z)
      expect(y).toBeLessThan(before)
      before = y
    }
    const out = nekoma.pointOn(grove, grove.length)
    expect(nekoma.near(out.x, out.z).some((n) => n.run === runNamed('山頂 4') && n.gap < n.width)).toBe(true)
  })

  it('有樹可以穿，但比旁邊的密林疏得多，每棵樹旁邊都過得去', () => {
    const trees = treesIn()
    expect(trees.length).toBeGreaterThan(50)
    // 平均一棵樹佔的面積；密林大約 47 平方公尺
    const area = grove.widths!.slice(1).reduce((sum, w, i) => sum + 2 * w * (grove.reach[i + 1] - grove.reach[i]), 0)
    expect(area / trees.length).toBeGreaterThan(110)
    for (const t of trees) {
      const gaps = trees.filter((o) => o !== t).map((o) => Math.hypot(o.x - t.x, o.z - t.z)).sort((a, b) => a - b)
      expect(gaps.filter((g) => g < 3.5).length).toBeLessThan(3)
    }
  })

  it.each(['輕鬆操控', ...BOARDS.map((b) => b.id)])('%s：放開方向鍵會順著中間滑出來，不會撞樹', (rig) => {
    const board = BOARDS.find((b) => b.id === rig)
    const f = placeIn(board ? new CarveRide(nekoma, start, board.id, 'instant') : new FreeRide(nekoma, start, 'instant'), 16)
    const events = ride(f, () => f.finishTime !== null)
    expect(f.finishTime).not.toBeNull()
    expect(events.filter((e) => e.type === 'crash' || e.type === 'return')).toEqual([])
    expect(events.filter((e) => e.type === 'grove')).toEqual([{ type: 'grove', name: grove.name, clean: true }])
    expect(f.visited.map((r) => r.name)).toEqual([grove.name, '山頂 4'])
  })

  it('從霧冰 1 往前直直滑過山頂 3，就進得去', () => {
    const f = new FreeRide(nekoma, start, 'instant')
    ride(f, () => f.run === peak || f.time > 60)
    const mouth = nekoma.pointOn(grove, 20)
    const off = () => Math.sin(Math.atan2(mouth.x - f.x, -(mouth.z - f.z)) - f.heading)
    const events = ride(f, () => f.grove !== null || f.time > 60, () => (Math.abs(off()) > 0.05 ? Math.sign(off()) : 0))
    expect(f.grove?.grove).toBe(grove)
    expect(events.some((e) => e.type === 'crash')).toBe(false)
  })

  it('沒有要進去的人，順著山頂 3 不會被帶進樹林', () => {
    const f = new FreeRide(nekoma, { ...start, run: peak }, 'instant')
    ride(f, () => {
      expect(f.grove).toBeNull()
      return f.finishTime !== null
    })
    expect(f.visited).not.toContain(grove)
  })

  it('小神社要自己離開中間去找，一趟只算一次', () => {
    const lazy = placeIn(new FreeRide(nekoma, start, 'instant'), 16)
    ride(lazy, () => lazy.finishTime !== null)
    expect(lazy.found).toEqual([])

    const f = placeIn(new FreeRide(nekoma, start, 'instant'), 60), { find } = grove
    f.x = find.x + 9
    f.z = find.z - 4
    f.y = nekoma.heightAt(f.x, f.z)
    const events = ride(f, () => f.time > 1)
    expect(events.filter((e) => e.type === 'found')).toEqual([{ type: 'found', name: find.name }])
    expect(f.found).toEqual([find.name])
  })
})
