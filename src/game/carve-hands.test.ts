import { describe, expect, it } from 'vitest'
import { boardsOf } from './carve'
import { open, ride } from './carve-bot'
import { loadResort, RESORTS } from './resorts/local'

/** 每座雪場都要通過；新增雪場時會自動納入。單板在 board-hands.test.ts，分開才能同時跑。 */
describe.each(RESORTS)('$name用競速操控的雙板', ({ id }) => {
  const resort = loadResort(id)
  it.each(boardsOf('ski'))('$name：從每個起點放開方向鍵，都會順著滑道到山腳，不會撞到東西', ({ id: board }) => {
    for (const start of resort.starts) {
      const f = open(resort, start, board), events = ride(f, 320)
      expect(f.finishTime, start.name).not.toBeNull()
      expect(events.filter((e) => e.type === 'crash' || e.type === 'return'), start.name).toEqual([])
    }
  })
})
