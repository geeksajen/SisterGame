import { describe, expect, it } from 'vitest'
import { loadResort } from '../resorts/local'
import { PRINCE, WINGS } from './prince'

describe('苗場王子的外觀', () => {
  const resort = loadResort('naeba'), hotel = resort.buildings.filter((b) => b.height > PRINCE.taller)

  it('每一棟都在地圖上的外圍裡面，看到的牆就是碰得到的牆', () => {
    for (const { outline } of WINGS) {
      const cx = outline.reduce((s, p) => s + p[0], 0) / outline.length, cz = outline.reduce((s, p) => s + p[1], 0) / outline.length
      for (const [i, [x, z]] of outline.entries()) {
        const [nx, nz] = outline[(i + 1) % outline.length]
        for (const t of [0, 0.25, 0.5, 0.75]) {
          const px = x + (nx - x) * t, pz = z + (nz - z) * t, away = Math.hypot(cx - px, cz - pz)
          // 往裡面 0.6 公尺，貼著邊的才不會因為小數誤差算錯
          const at = [px + ((cx - px) / away) * 0.6, pz + ((cz - pz) / away) * 0.6] as const
          expect(resort.buildingAt(...at)?.height, `${at}`).toBeGreaterThan(PRINCE.taller)
        }
      }
    }
  })

  it('外圍的每一塊上面都有房子，不會只剩裙樓', () => {
    for (const { minX, maxX, minZ, maxZ } of hotel) {
      expect(WINGS.some(({ outline }) => outline.some(([x, z]) => x > minX && x < maxX && z > minZ && z < maxZ))).toBe(true)
    }
  })
})
