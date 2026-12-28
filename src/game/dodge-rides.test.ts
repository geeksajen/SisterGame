import { describe, expect, it } from 'vitest'
import { careful, naeba, open, ride } from './dodge-bot'

describe('看路滑到山腳', () => {
  it('有在看路就閃得過：從每個起點滑到山腳，幾乎不會撞到人', () => {
    let bumps = 0, passed = 0, rides = 0
    for (const start of naeba.starts) {
      const f = open(start, 'normal', 100 + rides)
      ride(f, 320, careful)
      // 閃人時可能剛好滑進往纜椅的岔路，停在搭車處等車也算平安滑到
      expect(f.finishTime !== null || !!f.dock?.last, start.name).toBe(true)
      bumps += f.bumps
      passed += f.passed
      rides++
    }
    expect(passed / rides).toBeGreaterThan(4)
    expect(bumps / rides).toBeLessThan(0.6)
  })
})
