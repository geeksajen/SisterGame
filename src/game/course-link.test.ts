import { describe, expect, it } from 'vitest'
import { BitWriter } from './bits'
import { SOMEONE } from './challenge'
import { COURSE_LINK, findCourse, writeCourse, type CourseInvite } from './course-link'
import { dailyEvent, EDITION } from './daily'
import { EVENTS, findEvent } from './gates'
import { sign } from './run-link'

const invite: CourseInvite = { name: '小美', event: 'naeba-gs', time: 46.88, missed: 0 }

describe('分享練習賽道的連結', () => {
  it('寫進網址再讀出來一樣，而且很短；前後有別的字也沒關係', () => {
    const code = COURSE_LINK + writeCourse(invite)
    expect(code.length).toBeLessThan(35)
    for (const text of [code, `來滑！\nhttps://example.com/snow/${code}\n等你`, `x${code.replace('#', '%23').replace('=', '%3D')}`]) expect(findCourse(text)).toEqual(invite)
    // 已經傳出去的連結都是這個寫法，要一直讀得出來
    expect(code).toBe('#g=BKYGAkoABuWwj-e-jgm1a')
  })

  it('每一條固定的賽道和每日賽道都認得，隔天打開還是同一條', () => {
    for (const { id } of [...EVENTS, dailyEvent(9860), dailyEvent(12000)]) {
      const found = findCourse(COURSE_LINK + writeCourse({ ...invite, event: id, time: 83.05, missed: 4 }))
      expect(found).toEqual({ ...invite, event: id, time: 83.05, missed: 4 })
      expect(findEvent((found as CourseInvite).event)!.id).toBe(id)
    }
  })

  it('沒有留名字的人叫朋友', () => {
    expect(findCourse(COURSE_LINK + writeCourse({ ...invite, name: '' }))).toEqual({ ...invite, name: SOMEONE })
  })

  it('缺了、被改過或不合理的會說讀不出來，沒有的是 null', () => {
    const code = COURSE_LINK + writeCourse(invite)
    const bad = ['#g=', '#g=Bbc', code.slice(0, -5), code.replace(/^(.{6})(.)/, (_, head: string, c: string) => head + (c === 'B' ? 'C' : 'B')), COURSE_LINK + writeCourse({ ...invite, time: 9, missed: 2 })]
    for (const text of bad) expect(findCourse(text)).toBe('lost')
    for (const none of ['', '#duel', '#c=abc', '#r=abc', '一起滑雪吧']) expect(findCourse(none)).toBeNull()
  })

  it('比較新的寫法請對方更新；改過算法的每日賽道和不在的賽道說已經沒有了', () => {
    const daily = (edition: number) => {
      const to = new BitWriter()
      for (const [value, bits] of [[1, 6], [1, 1], [edition, 4], [9860, 16], [4688, 20], [0, 7]]) to.raw(value, bits)
      return COURSE_LINK + sign(to, '小美')
    }
    expect(findCourse(daily(EDITION))).toEqual({ ...invite, event: 'daily-9860' })
    expect(findCourse(daily(EDITION - 1))).toBe('gone')
    expect(findCourse(daily(EDITION + 1))).toBe('newer')
    expect(findCourse(COURSE_LINK + writeCourse({ ...invite, event: 'nowhere' }))).toBe('gone')
    const next = new BitWriter()
    next.raw(2, 6)
    expect(findCourse(COURSE_LINK + next)).toBe('newer')
  })
})
