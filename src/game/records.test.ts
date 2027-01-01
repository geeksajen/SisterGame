import { describe, expect, it } from 'vitest'
import { writeChallenge, type Course } from './challenge'
import { keptRaces } from './records'
import type { BoardId } from './carve'

const TODAY = 9862
/** 直直滑下去的一趟，每 0.2 秒記一次 */
const code = (course: Course, board: BoardId | null, time: number, marks = 'c') => {
  const points = Array.from({ length: time * 5 + 1 }, (_, i) => i)
  return writeChallenge({
    name: '', outfit: 'mint', board, stance: null, course, time, missed: 0, splits: board ? [1, time] : [], marks: board ? marks : '', route: { gap: 0.2, x: points.map(() => 0), z: points.map((i) => -i), lift: points.map(() => 0) },
  })
}
const daily = (day: number) => ({ event: `daily-${day}` })
const list = (ghosts: Record<string, string>, first?: string, races = {}) => keptRaces({ ghosts, races, name: '小雪' }, first)

describe('我的紀錄', () => {
  const ghosts = {
    'daily-9858+gs': code(daily(9858), 'gs', 40),
    'daily-9862+gs': code(daily(TODAY), 'gs', 42), 'daily-9862+sl': code(daily(TODAY), 'sl', 41),
    'naeba-gs+gs': code({ event: 'naeba-gs' }, 'gs', 38),
    'somewhere+people': code({ resort: 'naeba', start: 5, crowded: true }, null, 90),
    broken: 'x'.repeat(90),
  }
  it('一條賽道一張，留最快的那塊雪板；自由滑和讀不出來的不列', () => {
    expect(list(ghosts).map(({ event, run }) => [event, run.board, run.time])).toEqual([['naeba-gs', 'gs', 38], ['daily-9862', 'sl', 41], ['daily-9858', 'gs', 40]])
  })
  it('現在的賽道排第一', () => {
    expect(list(ghosts, 'daily-9858').map((r) => r.event)).toEqual(['daily-9858', 'naeba-gs', 'daily-9862'])
  })
  it('寫上現在的名字，沒有寫每一門的從成績補上', () => {
    const races = { 'naeba-gs+gs': { time: 38, missed: 0, splits: [1, 38], marks: 's' } }
    expect(list({ 'naeba-gs+gs': code({ event: 'naeba-gs' }, 'gs', 38, '') }, undefined, races)[0].run).toMatchObject({ name: '小雪', marks: 's', route: { gap: 0.2 } })
  })
  it('改手感以前的每日賽道標出來；後來又滑過，或看不出日期的不標', () => {
    const old = (course: { event: string }, marks: string) => list({ k: code(course, 'gs', 40, marks) })[0].old
    expect([old(daily(9860), ''), old(daily(9860), 'c'), old(daily(9861), ''), old({ event: 'naeba-gs' }, '')]).toEqual([true, false, false, false])
  })
  it('還沒滑過就是空的', () => expect(list({})).toEqual([]))
})
