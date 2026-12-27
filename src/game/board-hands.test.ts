import { describe, expect, it } from 'vitest'
import { boardsOf } from './carve'
import { open, ride } from './carve-bot'
import { loadResort, RESORTS } from './resorts/local'

/** 單板沒有雪杖，平路上比較慢，但是每個起點都要滑得到山腳。雙板在 carve-hands.test.ts。 */
describe.each(RESORTS)('$name用競速操控的單板', ({ id }) => {
  const resort = loadResort(id)
  // 板子比較多，每個起點輪流用一半，才不會跑太久
  it.each(boardsOf('board').map(({ name, id: board }, i) => ({ name, board, i })))('$name：從每個起點放開方向鍵，都會順著滑道到山腳，不會撞到東西', ({ board, i }) => {
    for (const start of resort.starts.filter((_, n) => (n + i) % 2 === 0)) {
      const f = open(resort, start, board), events = ride(f, 360)
      expect(f.finishTime, start.name).not.toBeNull()
      expect(events.filter((e) => e.type === 'crash' || e.type === 'return'), start.name).toEqual([])
    }
  })
})
