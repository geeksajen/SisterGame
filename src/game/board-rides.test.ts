import { describe, expect, it } from 'vitest'
import type { BoardId } from './carve'
import { dailyEvent } from './daily'
import { curved, laneOf, NATURAL, race, REGULAR } from './gate-bot'
import { layTrack } from './gates'
import { loadResort } from './resorts/local'

/** 會挑線的人用每塊單板滑同一天的賽道。公園板和粉雪板本來就不是拿來比賽的，不用試。雙板在 daily-rides.test.ts。 */
describe('競速的單板各有擅長的日子', () => {
  it.each([9857, 9858, 9859])('第 %i 天，用拿手的板最快，而且每一門都過得了', (day) => {
    const event = dailyEvent(day), track = layTrack(loadResort(event.resort), event), lane = laneOf(track), path = curved(track, lane)
    const times = (['psl', 'pgs', 'hh', 'all'] satisfies BoardId[]).map((id) => {
      const { ride } = race(track, id, REGULAR, { lane, path })
      return { id, time: ride.total, missed: ride.missed }
    }).sort((a, b) => a.time - b.time)
    expect(times[0].id, JSON.stringify(times)).toBe(NATURAL.board[event.kind])
    expect(times[0].missed).toBe(0)
    // 全能板慢一點，但是差不到兩成，剛開始滑單板的人也有得比
    const all = times.find(({ id }) => id === 'all')!
    expect(all.time).toBeLessThan(times[0].time * 1.2)
  })
})
