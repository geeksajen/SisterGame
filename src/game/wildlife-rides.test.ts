import { describe, expect, it } from 'vitest'
import { DT, idle, naeba, startNamed } from './dodge-bot'
import { FreeRide } from './freeride'
import { TREE_CELL } from './resort'
import { gapTo, ride } from './wildlife-bot'
import type { Animal } from './wildlife'

describe('滑行時的動物', () => {
  it('跑動時不會瞬間移動，也不會穿過樹和房子', () => {
    let last = new Map<Animal, [number, number]>()
    let ran = 0, bumped = 0
    // 一趟遇到的動物不一定會跑，多滑幾趟才看得夠多
    for (const seed of [6, 7, 8]) ride('王子第 1 纜車', seed, () => idle, (f, w) => {
      if (f.time < 2 * DT) last = new Map()
      for (const a of w.near) {
        const before = last.get(a)
        if (before && gapTo(a, f) < 200) {
          const step = Math.hypot(a.x - before[0], a.z - before[1])
          if (gapTo(a, f) > 2.3) expect(step, a.herd.kind).toBeLessThan(0.45)
          if (step > 0.05) {
            ran++
            const [i, j] = [Math.floor(a.x / TREE_CELL), Math.floor(a.z / TREE_CELL)]
            for (let k = 0; k < 9; k++) {
              const t = naeba.treeAt(i + (k % 3) - 1, j + Math.floor(k / 3) - 1)
              if (t && Math.hypot(t.x - a.x, t.z - a.z) < 0.45 * t.scale) bumped++
            }
            expect(naeba.buildingAt(a.x, a.z)).toBeNull()
          }
        }
        last.set(a, [a.x, a.z])
      }
      for (const a of [...last.keys()]) if (!w.near.includes(a)) last.delete(a)
    }, true)
    expect(ran).toBeGreaterThan(200)
    expect(bumped / ran).toBeLessThan(0.01)
  })

  it('一趟會遇到幾次，每一群只算一次，動物不影響滑行', () => {
    let met = 0
    const rides = [['筍山雙人纜椅', 11], ['王子第 2 纜車', 12], ['大斜面雙人纜椅', 13]] as const
    for (const [name, seed] of rides) {
      const { f, events } = ride(name, seed, () => idle, () => {})
      const seen = events.filter((e) => e.type === 'animal')
      met += seen.length
      expect(Object.values(f.met).reduce((a, b) => a + b)).toBe(seen.reduce((n, e) => n + e.count, 0))
      const alone = new FreeRide(naeba, startNamed(name), 'instant')
      while (alone.finishTime === null && alone.time < 260) alone.update(DT, idle)
      expect(f.finishTime).toBe(alone.finishTime)
    }
    expect(met / rides.length).toBeGreaterThan(1.5)
    expect(met / rides.length).toBeLessThan(11)
  })

  it('會趁玩家還遠的時候跑過滑道，玩家到之前就離開了', () => {
    let crossings = 0
    for (let seed = 20; seed < 25; seed++) {
      const sides = new Map<Animal, number>()
      ride('大斜面雙人纜椅', seed, () => idle, (f, w) => {
        for (const a of w.near) {
          if (!a.goal?.dash || gapTo(a, f) > 130) {
            sides.delete(a)
            continue
          }
          const here = naeba.near(a.x, a.z).find((n) => n.run === a.herd.home)
          if (!here) continue
          const p = naeba.pointOn(here.run, here.along), side = (a.x - p.x) * Math.cos(p.heading) + (a.z - p.z) * Math.sin(p.heading)
          const before = sides.get(a)
          if (before !== undefined && Math.sign(before) !== Math.sign(side) && Math.abs(side) < 3) {
            crossings++
            expect(gapTo(a, f)).toBeGreaterThan(8)
          }
          sides.set(a, side)
        }
      })
    }
    expect(crossings).toBeGreaterThan(1)
  })
})
