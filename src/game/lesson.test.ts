import { describe, expect, it } from 'vitest'
import { FreeRide } from './freeride'
import { dailyEvent } from './daily'
import { EVENTS } from './gates'
import { lineOf } from './host'
import { courseOf, DUEL_PAGE, isDuelPage, Lesson, LESSON, type LessonStep } from './lesson'
import { loadResort } from './resorts/local'
import { parseSave } from './save'
import type { Input, JumpMode } from './skater'

const DT = 1 / 60
const idle: Input = { steer: 0, up: false, down: false, jump: false }
const ground = { airborne: false, crash: 0 }
const resort = loadResort(LESSON.resort)
const start = resort.starts.find((s) => s.id === LESSON.start)!

/** 按著幾秒，回傳學會了幾招。 */
function press(lesson: Lesson, seconds: number, input: Partial<Input> = {}, body = ground) {
  let learned = 0
  for (let t = 0; t < seconds; t += DT) if (lesson.update(DT, { ...idle, ...input }, body)) learned++
  return learned
}
/** 已經教到某一招。 */
function at(step: LessonStep) {
  const lesson = new Lesson()
  press(lesson, 2)
  lesson.step = step
  return lesson
}
/** 從教學的起點滑到山腳，回傳學會每一招的時間。 */
function slide(jumpMode: JumpMode, drive: (lesson: Lesson, t: number) => Partial<Input>) {
  const f = new FreeRide(resort, start, jumpMode), lesson = new Lesson(), learned: number[] = [], levels = new Set<string>()
  let crashes = 0
  for (let t = 0; t < 150 && !f.finished; t += DT) {
    const input = { ...idle, ...drive(lesson, t) }
    f.update(DT, input)
    levels.add(f.run?.level ?? 'off')
    crashes += f.events.filter((e) => e.type === 'crash').length
    f.events = []
    if (!f.finished && lesson.update(DT, input, f)) learned.push(f.time)
  }
  return { f, lesson, learned, levels, crashes }
}
/** 照著畫面上的提示按。 */
const obey = ({ state }: Lesson, t: number): Partial<Input> => {
  if (!state || state.praised) return {}
  if (state.step === 'turn') return { steer: t % 1 < 0.5 ? -1 : 1 }
  if (state.step === 'brake') return { down: true }
  return { jump: state.step === 'jump' && t % 1.5 < 0.3 }
}

describe('第一趟的教學', () => {
  it('出發先看風景，再依序教轉彎、煞車、跳躍', () => {
    const lesson = new Lesson()
    expect(lesson.state).toBeNull()
    press(lesson, 2)
    expect(lesson.state).toEqual({ step: 'turn', at: 0, praised: false })
    // 兩邊都要按過
    expect(press(lesson, 2, { steer: -1 })).toBe(0)
    expect(press(lesson, 0.4, { steer: 1 })).toBe(1)
    expect(lesson.state).toMatchObject({ step: 'turn', praised: true })
    press(lesson, 1.5)
    expect(lesson.state).toEqual({ step: 'brake', at: 1, praised: false })
    expect(press(lesson, 0.6, { down: true })).toBe(1)
    press(lesson, 1.5)
    expect(lesson.state).toEqual({ step: 'jump', at: 2, praised: false })
    press(lesson, 0.1, { jump: true })
    // 落地站穩才算
    expect(press(lesson, 0.8, {}, { airborne: true, crash: 0 })).toBe(0)
    expect(press(lesson, 0.1)).toBe(1)
    press(lesson, 1.5)
    expect(lesson.state).toMatchObject({ step: 'free', praised: false })
    expect(lesson.over).toBe(false)
    press(lesson, 6)
    expect(lesson.state).toBeNull()
    // 教完了，慶祝和儀表才可以出現
    expect(lesson.over).toBe(true)
  })

  it('小甯招呼完才出現第一張卡片，不會兩邊一起說話', () => {
    const lesson = new Lesson()
    let clock = 0
    while (!lesson.state) {
      press(lesson, DT / 2)
      clock += DT
    }
    expect(lineOf(0)).toBe('follow')
    expect(lineOf(clock)).toBeNull()
  })

  it('沒照著做就一直提醒，不會自己跳過', () => {
    const lesson = new Lesson()
    expect(press(lesson, 60, { up: true })).toBe(0)
    expect(lesson.state).toEqual({ step: 'turn', at: 0, praised: false })
  })

  it('自己跳起來才算會跳：被顛起來、落地摔倒都不算', () => {
    const lesson = at('jump')
    press(lesson, 1, {}, { airborne: true, crash: 0 })
    expect(press(lesson, 0.5)).toBe(0)
    press(lesson, 0.1, { jump: true })
    press(lesson, 0.6, {}, { airborne: true, crash: 0 })
    expect(press(lesson, 1, {}, { airborne: false, crash: 1 })).toBe(0)
    expect(press(lesson, 0.5)).toBe(0)
    expect(lesson.state).toMatchObject({ step: 'jump', praised: false })
  })

  it('起點放著不動，也會沿同一條雪道滑到山腳，不會摔倒，不超過一分鐘', () => {
    const { f, levels, crashes, learned } = slide('instant', () => ({}))
    expect(f.finished).toBe(true)
    expect(f.time).toBeLessThan(60)
    // 中級道，但不會跑到旁邊的高級道
    expect(levels).not.toContain('advanced')
    expect(f.visited.map((r) => r.level)).toEqual(['intermediate'])
    expect(crashes).toBe(0)
    expect(learned).toEqual([])
  })

  it.each<JumpMode>(['instant', 'charge'])('照著提示按，還沒到山腳就三招都學會（%s）', (jumpMode) => {
    const { f, learned, crashes, lesson } = slide(jumpMode, obey)
    expect(learned).toHaveLength(3)
    expect(learned[2]).toBeLessThan(25)
    expect(lesson.step).toBe('free')
    expect(crashes).toBe(0)
    expect(f.finished).toBe(true)
  })
})

describe('「即時對戰」的專用網址', () => {
  it('只認得這一個，房間和挑戰的連結不算', () => {
    for (const hash of [DUEL_PAGE, '#Duel']) expect(isDuelPage(hash)).toBe(true)
    for (const hash of ['', '#', '#duel2', '#d=ABCDEFGHIJ', '#c=AAAAAAAAAAAA']) expect(isDuelPage(hash)).toBe(false)
  })
  it('第一次來的人站在固定的賽道，用競速滑過的人站在今天的賽道', () => {
    const race = { time: 2, missed: 0, splits: [1, 2] }
    expect(courseOf(parseSave(null), 9000)).toBe(EVENTS[0])
    expect(courseOf(parseSave(JSON.stringify({ races: { 'naeba-gs+gs': race } })), 9000)).toEqual(dailyEvent(9000))
  })
})
