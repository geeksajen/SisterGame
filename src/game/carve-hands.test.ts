import { describe, expect, it } from 'vitest'
import { BOARDS } from './carve'
import { open, ride } from './carve-bot'
import { loadResort, RESORTS } from './resorts/local'

/** 每座雪場都要通過；新增雪場時會自動納入。 */
describe.each(RESORTS)('$name用競速操控', ({ id }) => {
  const resort = loadResort(id)
  it.each(BOARDS)('$name：從每個起點放開方向鍵，都會順著滑道到山腳，不會撞到東西', ({ id: board }) => {
    for (const start of resort.starts) {
      const f = open(resort, start, board), events = ride(f, 320)
      expect(f.finishTime, start.name).not.toBeNull()
      expect(events.filter((e) => e.type === 'crash' || e.type === 'return'), start.name).toEqual([])
    }
  })
})
