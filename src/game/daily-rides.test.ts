import { describe, expect, it } from 'vitest'
import { boardsOf } from './carve'
import { dailyEvent } from './daily'
import { curved, laneOf, NOVICE, race, REGULAR } from './gate-bot'
import { layTrack, NATURAL } from './gates'
import { loadResort } from './resorts/local'

const trackOn = (day: number) => {
  const event = dailyEvent(day)
  return { event, track: layTrack(loadResort(event.resort), event) }
}

/** 每日賽道換場地也要滑得順；三種項目各試兩天，兩座雪場都有。 */
describe.each([9857, 9858, 9859, 9860, 9861, 9862])('第 %i 天的賽道', (day) => {
  it.each(['ski', 'board'] as const)('%s：新手也滑得完，不會撞到東西，頂多漏兩門', (sport) => {
    const { event, track } = trackOn(day)
    // 剛開始滑單板的人，用的是全能板
    const { ride, events } = race(track, sport === 'ski' ? NATURAL.ski[event.kind] : 'all', NOVICE)
    expect(ride.finished).toBe(true)
    expect(events.filter((e) => e.type === 'crash' || e.type === 'return')).toEqual([])
    expect(ride.missed).toBeLessThanOrEqual(2)
    expect(ride.marks).toHaveLength(track.gates.length)
    expect([...ride.marks].filter((m) => m === 'm')).toHaveLength(ride.missed)
    // 一趟大約一分鐘，才會想再滑一次
    expect(ride.finishTime!).toBeGreaterThan(30)
    expect(ride.finishTime!).toBeLessThan(95)
  })
})

/** 單板的在 board-rides.test.ts。 */
describe('每塊雙板都有擅長的日子', () => {
  it.each([9857, 9858, 9859])('第 %i 天，會挑線的人用拿手的板最快', (day) => {
    const { event, track } = trackOn(day), lane = laneOf(track), path = curved(track, lane)
    const times = boardsOf('ski').map(({ id }) => ({ id, time: race(track, id, REGULAR, { lane, path }).ride.total })).sort((a, b) => a.time - b.time)
    expect(times[0].id, JSON.stringify(times)).toBe(NATURAL.ski[event.kind])
  })
})
