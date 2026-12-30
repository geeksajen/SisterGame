import { describe, expect, it } from 'vitest'
import { ShareSign, type Lull } from './nudge'

/** 過這麼多秒，路牌一共出現幾秒 */
function watch(sign: ShareSign, seconds: number, lull: Lull | null) {
  let shown = 0
  for (let t = 0; t < seconds; t += 0.1) if (sign.update(0.1, lull)) shown += 0.1
  return shown
}

describe('提醒可以分享雪道的路牌', () => {
  it('滑行時和坐纜車時各出現一次，幾秒後收起來', () => {
    const sign = new ShareSign()
    expect(watch(sign, 5, 'ride')).toBe(0)
    expect(watch(sign, 10, 'ride')).toBeCloseTo(4.6, 0)
    expect(watch(sign, 60, 'ride')).toBe(0)
    expect(watch(sign, 20, 'lift')).toBeCloseTo(7, 0)
    expect(watch(sign, 20, 'ride') + watch(sign, 20, 'lift')).toBe(0)
  })

  it('正在忙就不出現，要重新空閒一陣子', () => {
    const sign = new ShareSign()
    for (let i = 0; i < 5; i++) expect(watch(sign, 4, 'ride') + watch(sign, 1, null)).toBe(0)
    expect(watch(sign, 7, 'ride')).toBeGreaterThan(0)
    expect(sign.update(0.1, null)).toBe(false)
  })
})
