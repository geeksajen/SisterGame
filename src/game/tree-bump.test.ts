import { describe, expect, it } from 'vitest'
import { CarveRide } from './carve-ride'
import { FreeRide } from './freeride'
import { TREE_CELL, type Tree } from './resort'
import { loadResort } from './resorts/local'
import type { Input } from './skater'

/** 撞到樹：順著樹幹滑開，不翻、不停、不會跳到別的地方。 */
const nekoma = loadResort('nekoma'), DT = 1 / 60, idle: Input = { steer: 0, up: false, down: false, jump: false }
const start = { ...nekoma.starts[0], run: nekoma.runs[0], along: 0 }
const RIGS = ['輕鬆操控', 'gs', 'all'] as const

/** 樹林區裡的樹，和滑道旁邊密林裡的樹。 */
const inGrove: Tree[] = [], beside: Tree[] = []
for (const g of nekoma.groves) for (let s = 60; s < g.length - 40; s += 90) for (const side of [-12, 12]) {
  const p = nekoma.pointOn(g, s), t = nekoma.treeAt(Math.floor((p.x + Math.cos(p.heading) * side) / TREE_CELL), Math.floor((p.z + Math.sin(p.heading) * side) / TREE_CELL))
  if (t && nekoma.groveAt(t.x, t.z)) inGrove.push(t)
}
for (const run of nekoma.runs) for (let s = 80; s < run.length - 60; s += 900) {
  const p = nekoma.pointOn(run, s), off = nekoma.widthAt(run, s) + 9, t = nekoma.treeAt(Math.floor((p.x + Math.cos(p.heading) * off) / TREE_CELL), Math.floor((p.z + Math.sin(p.heading) * off) / TREE_CELL))
  if (t && !nekoma.groveAt(t.x, t.z) && nekoma.clearance(t.x, t.z) > 3) beside.push(t)
}

function hit(tree: Tree, speed: number, aside: number, rig: (typeof RIGS)[number]) {
  const f = rig === '輕鬆操控' ? new FreeRide(nekoma, start, 'instant') : new CarveRide(nekoma, start, rig, 'instant')
  const near = nekoma.near(tree.x, tree.z)[0], g = nekoma.groveAt(tree.x, tree.z), heading = g ? nekoma.laneAt(g.grove, g.along).heading : near ? nekoma.pointOn(near.run, near.along).heading : 0
  const sin = Math.sin(heading), cos = Math.cos(heading)
  Object.assign(f, { x: tree.x - sin * 1.7 + cos * aside, z: tree.z + cos * 1.7 + sin * aside, heading, speed })
  f.y = nekoma.heightAt(f.x, f.z)
  let turned = 0, jumped = 0, inside = 0, crashes = 0, down = 0, slowest = Infinity, hard = false
  const from = { x: f.x, z: f.z }
  for (let n = 0; n < 120; n++) {
    const { x, z, heading: was } = f
    f.update(DT, idle)
    turned = Math.max(turned, Math.abs(Math.atan2(Math.sin(f.heading - was), Math.cos(f.heading - was))))
    jumped = Math.max(jumped, Math.hypot(f.x - x, f.z - z))
    if (Math.hypot(f.x - tree.x, f.z - tree.z) < 0.26 * tree.scale + 0.2) inside++
    for (const e of f.events) if (e.type === 'crash' && e.kind === 'tree') {
      crashes++
      hard ||= e.tree!.hard
    }
    f.events = []
    if (f.crash > 0) down += DT
    slowest = Math.min(slowest, f.speed)
  }
  return { f, turned, jumped, inside, crashes, down, slowest, hard, far: Math.hypot(f.x - from.x, f.z - from.z) }
}

const sample = (list: Tree[]) => list.filter((_, i) => i % 3 === 0).flatMap((t) => [0.02, 0.14].map((aside) => [t, aside] as const))

describe('撞到樹', () => {
  for (const [place, trees] of [['樹林區', inGrove], ['滑道旁邊', beside]] as const) it.each(RIGS)(`${place}，%s：順著樹幹滑開，不會跳接、穿過樹或卡住`, (rig) => {
    let hits = 0
    for (const speed of [6, 12, 22]) for (const [t, aside] of sample(trees)) {
      const r = hit(t, speed, aside, rig)
      if (!r.crashes) continue
      hits++
      expect(r.turned).toBeLessThan(0.12)
      expect(r.jumped).toBeLessThan(0.5)
      expect(r.inside).toBe(0)
      expect(r.crashes).toBeLessThan(3)
      expect(r.far).toBeGreaterThan(2.5)
      if (r.crashes === 1) expect(r.f.crash).toBe(0)
    }
    expect(hits).toBeGreaterThan(20)
  })

  it('慢的只頓一下，很快又正面才坐進雪裡；撞得愈重停愈久，撞到一定比沒撞慢', () => {
    for (const [t, aside] of sample(inGrove)) {
      const soft = hit(t, 6, aside, '輕鬆操控'), hard = hit(t, 22, aside, '輕鬆操控')
      if (soft.crashes === 1) {
        expect(soft.hard).toBe(false)
        expect(soft.down).toBeLessThan(0.4)
        expect(soft.slowest).toBeLessThan(4)
      }
      expect(hard.hard).toBe(true)
      expect(hard.down).toBeGreaterThan(0.7)
      expect(hard.slowest).toBeLessThan(8)
    }
  })
})
