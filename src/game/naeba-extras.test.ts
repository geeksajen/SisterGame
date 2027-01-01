import { describe, expect, it } from 'vitest'
import { FreeRide } from './freeride'
import { GateRide } from './gate-ride'
import { EVENTS, layTrack } from './gates'
import { loadResort } from './resorts/local'

const resort = loadResort('naeba'), run = (key: string) => resort.runs.find((r) => r.key === key)!

describe('苗場照官方地圖補上的東西', () => {
  it('四條快速纜椅是四人座，只有第 8 有罩子，其他是雙人座', () => {
    const chairs = resort.lifts.filter((l) => l.kind === 'chair'), fast = chairs.filter((l) => l.seats === 4)
    expect(fast.map((l) => l.name).sort()).toEqual(['第 3 快速纜椅', '第 4 快速纜椅', '第 5 快速纜椅', '第 8 快速纜椅'])
    expect(chairs.filter((l) => l.hood).map((l) => l.name)).toEqual(['第 8 快速纜椅'])
  })

  it('夜滑的燈立在五條雪道旁邊，不擋在任何滑道上，也離單獨的樹遠一點', () => {
    for (const key of ['第 5 雪道', '第 4 雪道南側', '第 4 雪道北側', '第 2 雪道', '第 3 雪道']) {
      const r = run(key), lit = resort.lamps.filter((l) => resort.near(l.x, l.z).some((n) => n.run === r && n.gap < n.width + 6))
      // 大雪坡上只立一側，所以疏一點
      expect(lit.length * 95, key).toBeGreaterThan(r.length)
    }
    for (const { x, z } of resort.lamps) {
      expect(resort.offRun(x, z)).toBeGreaterThan(2.5)
      expect(resort.buildingAt(x, z, 2)).toBeNull()
      for (const [a, b] of resort.slopes.flatMap((s) => s.lone)) expect(Math.hypot(a - x, b - z)).toBeGreaterThan(20)
    }
  })

  it('官方寫不壓雪的五條都鋪了鬆雪', () => {
    const loose = resort.powder.map((p) => p.run.key)
    for (const key of ['筍山雪道', '飛濺雪碗', '男子大迴轉', '女子大迴轉', '男子迴轉']) expect(loose).toContain(key)
  })

  it('比賽時是壓過的雪，回到自由滑才變回鬆雪', () => {
    const p = resort.pointOn(run('男子大迴轉'), 200)
    new GateRide(layTrack(resort, EVENTS.find((e) => e.id === 'naeba-gs')!), 'gs', 'instant')
    expect(resort.powderAt(p.x, p.z)).toBeNull()
    new FreeRide(resort, resort.starts[0], 'instant')
    expect(resort.powderAt(p.x, p.z)?.depth).toBe(1)
  })
})
