import { describe, expect, it } from 'vitest'
import { RESORTS } from './resorts'
import { loadResort } from './resorts/local'
import { lanternsOf, lookOf, THEMES } from './themes'

describe('黃昏的橘燈', () => {
  it('只有黃昏才亮，夜滑靠雪道的照明', () => {
    expect(THEMES.filter((t) => lanternsOf(lookOf(t.id)) > 0).map((t) => t.id)).toEqual(['dusk'])
  })

  it.each(RESORTS.map((r) => r.id))('%s：每座雪場都有，另外立的燈桿離滑道很遠，也不貼著房子', (id) => {
    const resort = loadResort(id)
    expect(resort.lanterns.filter((l) => !l.pole).length).toBeGreaterThan(10)
    for (const { x, z } of resort.lanterns.filter((l) => l.pole)) {
      expect(resort.clearance(x, z)).toBeGreaterThan(7.9)
      expect(resort.buildingAt(x, z, 1.5)).toBeNull()
      // 看得到的燈桿就碰得到
      expect(resort.postAt(x, z, 0)).not.toBeNull()
    }
  })

  it('愈靠近燈愈亮，遠了就照不到', () => {
    const resort = loadResort('naeba'), { x, z, reach } = resort.lanterns[0]
    expect(resort.lanternLight(x, z)).toBe(1)
    expect(resort.lanternLight(x + 3, z)).toBeLessThan(1)
    expect(resort.lanternLight(-resort.halfX - reach * 2, -resort.halfZ - reach * 2)).toBe(0)
  })
})
