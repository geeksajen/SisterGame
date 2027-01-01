import { describe, expect, it } from 'vitest'
import { LINGER, MAP_HINTS, MapCue, ShareSign, STAY } from './nudge'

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

describe('坐纜車時提醒小地圖可以點', () => {
  /** 坐這麼多秒，提醒一共出現幾秒 */
  const sit = (cue: MapCue, seconds: number, seen: number, free = true) => {
    let shown = 0
    for (let t = 0; t < seconds; t += 0.1) if (cue.update(0.1, true, free, seen)) shown += 0.1
    return shown
  }

  it('一趟只提醒一次，停夠久就收起來；下一趟再提醒', () => {
    const cue = new MapCue()
    expect(cue.update(0.1, true, true, 0)).toBe(false)
    expect(sit(cue, 20, 0)).toBeCloseTo(LINGER, 0)
    expect(sit(cue, 20, 1)).toBe(0)
    cue.update(0.1, false, true, 1)
    expect(sit(cue, 20, 1)).toBeCloseTo(LINGER, 0)
  })

  it('提醒滿了就不再出現，但最後一次要停滿', () => {
    expect(sit(new MapCue(), 20, MAP_HINTS)).toBe(0)
    const cue = new MapCue()
    expect(sit(cue, 4, MAP_HINTS - 1)).toBeGreaterThan(0)
    expect(sit(cue, 20, MAP_HINTS)).toBeGreaterThan(3)
  })

  it('正在跳徽章時先等；打開過大地圖，這一趟就不再提醒', () => {
    const cue = new MapCue()
    expect(sit(cue, 20, 0, false)).toBe(0)
    expect(sit(cue, 4, 0)).toBeGreaterThan(0)
    cue.stop()
    expect(sit(cue, 20, 0)).toBe(0)
  })
})
