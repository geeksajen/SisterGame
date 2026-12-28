import { describe, expect, it } from 'vitest'
import { dailyEvent, dateOf, dayIn, dayOf, extend, forget, streakOn, VENUES } from './daily'
import type { Discipline } from './gates'

describe('日期', () => {
  it('照玩家當地的日期，同一天不管幾點都一樣，隔天多一', () => {
    let before = dayOf(new Date(2026, 11, 31))
    for (let i = 1; i < 800; i++) {
      const morning = new Date(2027, 0, i, 0, 0, 1), night = new Date(2027, 0, i, 23, 59, 59), day = dayOf(morning)
      expect(dayOf(night)).toBe(day)
      expect(day).toBe(before + 1)
      expect(dateOf(day)).toBe(`${morning.getMonth() + 1}/${morning.getDate()}`)
      before = day
    }
  })

  it('從賽道的代號看得出是哪一天', () => {
    expect(dayIn(dailyEvent(9857).id)).toBe(9857)
    for (const id of ['naeba-gs', 'daily-', 'daily-x', 'daily-123456', 'xdaily-12']) expect(dayIn(id)).toBeNull()
  })
})

describe('每日賽道', () => {
  it('同一天算出來都一樣，隔天就換項目、換雪場', () => {
    for (let day = 9857; day < 9857 + 200; day++) {
      const event = dailyEvent(day)
      expect(dailyEvent(day)).toEqual(event)
      expect(dailyEvent(day + 1).resort).not.toBe(event.resort)
      expect(new Set([event, dailyEvent(day + 1), dailyEvent(day + 2)].map((e) => e.kind)).size).toBe(3)
    }
  })

  it('每個場地都輪得到；再輪到同一個場地時，旗門也不一樣', () => {
    const seen = new Map<string, Set<number>>()
    for (let day = 0; day < 48 * 3; day++) {
      const { kind, resort, run, from, gap } = dailyEvent(day), key = `${kind} ${resort} ${run} ${from}`
      seen.set(key, (seen.get(key) ?? new Set()).add(gap))
    }
    const all = (Object.keys(VENUES) as Discipline[]).flatMap((kind) => VENUES[kind].map(([resort, run, from]) => `${kind} ${resort} ${run} ${from}`))
    expect([...seen.keys()].sort()).toEqual(all.sort())
    for (const [key, gaps] of seen) expect(gaps.size, key).toBeGreaterThan(2)
  })

  it('迴轉的旗門最密，超級大迴轉最開', () => {
    const gap = (kind: Discipline) => Array.from({ length: 90 }, (_, i) => dailyEvent(i)).filter((e) => e.kind === kind).map((e) => e.gap)
    expect(Math.max(...gap('sl'))).toBeLessThan(Math.min(...gap('gs')))
    expect(Math.max(...gap('gs'))).toBeLessThan(Math.min(...gap('sg')))
  })
})

describe('連續天數', () => {
  it('每天滑完一次就加一，同一天再滑不會多算，中間斷了就重新算', () => {
    let streak = { day: 0, count: 0 }
    const finish = (day: number, today = day) => { streak = extend(streak, day, today) }
    finish(100)
    finish(101)
    finish(101)
    expect(streak).toEqual({ day: 101, count: 2 })
    expect([streakOn(streak, 101), streakOn(streak, 102), streakOn(streak, 103)]).toEqual([2, 2, 0])
    finish(103)
    expect(streak).toEqual({ day: 103, count: 1 })
  })

  it('跨過午夜才滑完也算；朋友傳來的舊賽道不算', () => {
    expect(extend({ day: 100, count: 4 }, 101, 102)).toEqual({ day: 101, count: 5 })
    for (const [day, today] of [[90, 101], [101, 120], [105, 101]]) expect(extend({ day: 100, count: 4 }, day, today)).toEqual({ day: 100, count: 4 })
  })
})

it('一個月以前的每日成績會清掉，其他紀錄都留著', () => {
  const kept = { 'naeba-gs+sl': 1, 'daily-100+gs': 2, 'daily-131+gs': 3, 'naeba-第4高速リフト+people': 4 }
  expect(forget(kept, 131)).toEqual({ 'naeba-gs+sl': 1, 'daily-131+gs': 3, 'naeba-第4高速リフト+people': 4 })
  expect(forget(kept, 110)).toEqual(kept)
})
