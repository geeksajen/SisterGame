import { describe, expect, it } from 'vitest'
import { ShareSign, STAY } from './nudge'

/** 過這麼多秒，路牌一共出現幾秒 */
function watch(sign: ShareSign, seconds: number, run: string | null) {
  let shown = 0
  for (let t = 0; t < seconds; t += 0.1) if (sign.update(0.1, run)) shown += 0.1
  return shown
}

describe('提醒可以分享雪道的路牌', () => {
  it('一到新的雪道就出現，幾秒後收起來；同一條不再提醒', () => {
    const sign = new ShareSign()
    expect(watch(sign, 1, 'a')).toBeGreaterThan(0)
    watch(sign, 10, 'a')
    expect(watch(sign, 10, 'b')).toBeCloseTo(STAY, 0)
    expect(watch(sign, 10, 'a') + watch(sign, 10, null) + watch(sign, 10, 'b')).toBe(0)
    expect(watch(sign, 10, 'c')).toBeCloseTo(STAY, 0)
  })

  it('正在忙就不出現；才剛出現就被打斷的，等一下再提醒', () => {
    const sign = new ShareSign()
    expect(watch(sign, 10, null)).toBe(0)
    expect(watch(sign, 1, 'a')).toBeGreaterThan(0)
    expect(watch(sign, 5, null)).toBe(0)
    expect(watch(sign, 10, 'a')).toBeCloseTo(STAY, 0)
  })

  it('看過大半的不再提醒', () => {
    const sign = new ShareSign()
    watch(sign, 3.5, 'a')
    watch(sign, 1, null)
    expect(watch(sign, 10, 'a')).toBe(0)
  })

  it('剛分享過的那一條不提醒，別條照樣提醒', () => {
    const sign = new ShareSign()
    watch(sign, 1, 'a')
    sign.skip('a')
    expect(watch(sign, 10, 'a')).toBe(0)
    expect(watch(sign, 10, 'b')).toBeGreaterThan(0)
  })
})
