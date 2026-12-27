import { describe, expect, it } from 'vitest'
import { BOARDS, type BoardId } from './carve'
import { dailyEvent } from './daily'
import { curved, laneOf, NOVICE, race, REGULAR } from './gate-bot'
import { layTrack, type Discipline } from './gates'
import { loadResort } from './resorts/local'

/** 每種項目最拿手的雪板 */
const NATURAL: Record<Discipline, BoardId> = { sl: 'sl', gs: 'gs', sg: 'dh' }
const trackOn = (day: number) => {
  const event = dailyEvent(day)
  return { event, track: layTrack(loadResort(event.resort), event) }
}

/** 每日賽道換場地也要滑得順；三種項目各試兩天，兩座雪場都有。 */
describe.each([9857, 9858, 9859, 9860, 9861, 9862])('第 %i 天的賽道', (day) => {
  it('新手也滑得完，不會撞到東西，頂多漏兩門', () => {
    const { event, track } = trackOn(day)
    const { ride, events } = race(track, NATURAL[event.kind], NOVICE)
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

describe('每塊雪板都有擅長的日子', () => {
  it.each([9857, 9858, 9859])('第 %i 天，會挑線的人用拿手的板最快', (day) => {
    const { event, track } = trackOn(day), lane = laneOf(track), path = curved(track, lane)
    const times = BOARDS.map(({ id }) => ({ id, time: race(track, id, REGULAR, { lane, path }).ride.total })).sort((a, b) => a.time - b.time)
    expect(times[0].id, JSON.stringify(times)).toBe(NATURAL[event.kind])
  })
})
