import { describe, expect, it } from 'vitest'
import { DT, naeba, startNamed } from './dodge-bot'
import { chase, gapTo, ride } from './wildlife-bot'
import { Wildlife, type Animal, type Species } from './wildlife'

describe('野生動物', () => {
  it('三種都有，待在滑道附近的空地，不會站在樹裡或房子裡', () => {
    const w = new Wildlife(naeba, 1)
    // 不管哪一次出發，三種都遇得到
    for (let seed = 0; seed < 12; seed++) {
      const herds: Record<Species, number> = { hare: 0, fox: 0, serow: 0 }
      for (const h of new Wildlife(naeba, seed).herds) herds[h.kind]++
      for (const n of Object.values(herds)) expect(n).toBeGreaterThan(3)
    }
    for (const h of w.herds) {
      for (const a of h.animals) {
        expect(naeba.clearance(a.x, a.z), h.kind).toBeLessThan(12)
        expect(naeba.buildingAt(a.x, a.z)).toBeNull()
      }
    }
    expect(w.herds.length).toBeGreaterThan(20)
    expect(w.herds.length).toBeLessThan(90)
  })

  it('怎麼滑都碰不到，就算故意去追也一樣', () => {
    let closest = Infinity, shoved = 0, steps = 0
    for (const [name, seed] of [['筍山雙人纜椅', 1], ['王子第 1 纜車', 2], ['大斜面雙人纜椅', 3], ['第 8 快速纜椅', 4], ['第 3 快速纜椅', 5]] as const) {
      const { events } = ride(name, seed, chase, (f, w) => {
        for (const a of w.near) {
          const gap = gapTo(a, f)
          closest = Math.min(closest, gap)
          if (gap < 40) steps++
          if (gap < 2.25) shoved++
        }
      })
      // 追動物時可能撞到樹，但不會是撞到動物
      expect(events.filter((e) => e.type === 'crash').every((e) => ['tree', 'tower', 'building', 'landing'].includes(e.kind))).toBe(true)
    }
    expect(closest).toBeGreaterThan(2.1)
    // 大多是自己先跑開，很少需要最後那一步
    expect(shoved / steps).toBeLessThan(0.01)
  })

  it('走遠後會換地方，不會在玩家眼前冒出來', () => {
    const w = new Wildlife(naeba, 30), start = startNamed('第 5 快速纜椅'), eye = naeba.pointOn(start.run, start.along + 300)
    for (const h of w.herds) h.met = true
    let seen = new Set<Animal>()
    for (let i = 0; i < 60 * 40; i++) {
      w.update(DT, eye)
      for (const a of w.near) if (i > 0 && !seen.has(a)) expect(gapTo(a, eye)).toBeGreaterThan(200)
      seen = new Set(w.near)
    }
    expect(seen.size).toBeGreaterThan(0)
  })
})
