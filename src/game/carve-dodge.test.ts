import { describe, expect, it } from 'vitest'
import { BOARDS } from './carve'
import { careful, open, ride } from './carve-bot'
import { loadResort } from './resorts/local'

const naeba = loadResort('naeba')

describe('用競速操控閃人', () => {
  it('雪板轉得沒那麼急，有在看路還是閃得過', () => {
    let bumps = 0, passed = 0
    for (const [i, start] of naeba.starts.entries()) {
      const f = open(naeba, start, BOARDS[i % BOARDS.length].id, 'normal', 100 + i)
      ride(f, 400, careful)
      // 閃人時可能滑進半山腰的搭車處，停在那裡等車也算平安到站
      expect(f.finishTime !== null || !!f.dock, start.name).toBe(true)
      bumps += f.bumps
      passed += f.passed
    }
    expect(passed / naeba.starts.length).toBeGreaterThan(4)
    expect(bumps / naeba.starts.length).toBeLessThan(0.6)
  })
})
