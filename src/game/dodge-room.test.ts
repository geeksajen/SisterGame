import { describe, expect, it } from 'vitest'
import { Crowd } from './crowd'
import { DT, naeba, startNamed } from './dodge-bot'

describe('閃人的空間', () => {
  it('滑道上永遠留著一條過得去的路', () => {
    let tight = 0, checks = 0
    for (const [name, seed] of [['第 4 快速纜椅', 1], ['大斜面雙人纜椅', 2], ['第 3 快速纜椅', 3]] as const) {
      const start = startNamed(name), c = new Crowd(naeba, 'busy', seed)
      for (let i = 0; i < 60 * 60; i++) {
        const eye = naeba.pointOn(start.run, start.along + 100 + i * 0.1)
        c.update(DT, eye)
        if (i % 30) continue
        for (let s = 0; s < start.run.length; s += 6) {
          const here = naeba.pointOn(start.run, s), width = naeba.widthAt(start.run, s)
          if (Math.hypot(here.x - eye.x, here.z - eye.z) > 200) continue
          const sides = c.near.flatMap((p) => {
            const dx = p.x - here.x, dz = p.z - here.z
            const along = dx * Math.sin(here.heading) - dz * Math.cos(here.heading), side = dx * Math.cos(here.heading) + dz * Math.sin(here.heading)
            return Math.abs(along) < 3 && Math.abs(side) < width ? [side] : []
          }).sort((a, b) => a - b)
          const walls = [-width - 1, ...sides, width + 1]
          const widest = Math.max(...walls.slice(1).map((v, k) => v - walls[k]))
          checks++
          if (widest < 6) tight++
        }
      }
    }
    expect(checks).toBeGreaterThan(3000)
    // 人的寬度約 1.7 公尺（含玩家），留 6 公尺以上很好過
    expect(tight / checks).toBeLessThan(0.003)
  })
})
