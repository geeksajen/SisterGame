import type { Discipline, RaceEvent } from './gates'
import type { ResortId } from './resorts'
import { createRandom, lerp } from './terrain'
import { say } from '../text'

/** 每日賽道：每天換一條，只靠日期就算得出來，所以不用伺服器，大家同一天滑到的也都一樣。 */

/** 從 2000 年 1 月 1 日算起的第幾天，用玩家當地的日期。 */
export type Day = number

const EPOCH = Date.UTC(2000, 0, 1), LASTS = 864e5
export const dayOf = (now: Date): Day => Math.round((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - EPOCH) / LASTS)
/** 幾月幾日，例如 12/27。 */
export function dateOf(day: Day) {
  const date = new Date(EPOCH + day * LASTS)
  return `${date.getUTCMonth() + 1}/${date.getUTCDate()}`
}

/** 場地或算法改了就加一；挑戰碼裡有寫，日期一樣但賽道已經不同時才看得出來。 */
export const EDITION = 4

/** 三種項目輪流，每塊雪板都有擅長的日子。 */
const ORDER: Discipline[] = ['gs', 'sl', 'sg']
/** 每種項目的間隔和偏移範圍（公尺），以及賽道多長。 */
const RULES: Record<Discipline, { gap: [number, number]; offset: [number, number]; span: number }> = {
  sl: { gap: [19.5, 23], offset: [2.7, 3.3], span: 480 },
  gs: { gap: [33, 39], offset: [4.7, 5.4], span: 660 },
  sg: { gap: [62, 72], offset: [5.2, 5.9], span: 1000 },
}
/** 插得下旗門的滑道，以及從頂端往下幾公尺開始。照順序輪流，兩座雪場一天換一次；每一條都讓假人滑過。同一條滑道的上段和下段算兩個場地。 */
export const VENUES: Record<Discipline, [resort: ResortId, run: string, from: number][]> = {
  gs: [
    ['naeba', '第 8 快速纜椅北側', 0], ['nekoma', '達托', 800], ['naeba', '第 2 雪道', 40], ['nekoma', '霧冰 2', 0],
    ['naeba', '大斜面・一般滑道', 1000], ['nekoma', '深雪貓 1', 0], ['naeba', '第 5 雪道', 0], ['nekoma', '白谷 1', 0],
    ['naeba', '女子大迴轉', 0], ['nekoma', '魔鬼貓 1', 0], ['naeba', '第 8 快速纜椅南側', 0], ['nekoma', '祖奈 1', 320],
  ],
  sl: [
    ['nekoma', '魔鬼貓 1', 0], ['naeba', '第 3 雪道', 0], ['nekoma', '祖奈 2', 240], ['naeba', '第 8 快速纜椅南側', 0],
    ['nekoma', '魔鬼貓 3', 0], ['naeba', '男子大迴轉', 0], ['nekoma', '霧冰 3', 440], ['naeba', '第 5 雪道', 80],
    ['nekoma', '達托', 840], ['naeba', '大斜面・一般滑道', 1080], ['nekoma', '興奮貓 1', 160], ['naeba', '第 2 雪道', 80],
    ['nekoma', '白谷 1', 0], ['naeba', '第 8 快速纜椅北側', 280], ['nekoma', '深雪貓 2', 80], ['naeba', '第 4 快速纜椅南側', 40],
  ],
  sg: [
    ['naeba', '大斜面・一般滑道', 920], ['nekoma', '祖奈 1', 360], ['naeba', '男子大迴轉', 0], ['nekoma', '達托', 560],
    ['naeba', '大斜面・一般滑道', 200], ['nekoma', '黑谷 1', 0], ['naeba', '第 8 快速纜椅北側', 0], ['nekoma', '深雪貓 1', 0],
  ],
}

const ID = /^daily-(\d{1,5})$/
/** 這是哪一天的賽道；不是每日賽道就是 null。 */
export function dayIn(id: string): Day | null {
  const found = ID.exec(id)
  return found && Number(found[1])
}

/** 某一天的賽道。 */
export function dailyEvent(day: Day): RaceEvent {
  const kind = ORDER[day % ORDER.length], { gap, offset, span } = RULES[kind], venues = VENUES[kind]
  const [resort, run, from] = venues[Math.floor(day / ORDER.length) % venues.length], random = createRandom(day * 7919)
  return {
    id: `daily-${day}`, resort, run, get name() { return say.names.daily(dateOf(day)) }, kind,
    gap: lerp(...gap, random()), offset: lerp(...offset, random()), from, span, seed: day,
  }
}

/** 連續滑了幾天。day 是最近滑完的那一天。 */
export interface Streak { day: Day; count: number }
/** 滑完 day 那天的賽道以後。只有當天的才算；跨過午夜才滑完的也算。 */
export function extend(streak: Streak, day: Day, today: Day): Streak {
  if (day <= streak.day || day > today || day < today - 1) return streak
  return { day, count: day === streak.day + 1 ? streak.count + 1 : 1 }
}
/** 兩台裝置各滑各的，early 接得上 late 就算在一起。 */
export function extendBack(late: Streak, early: Streak): Streak {
  const from = late.day - late.count + 1
  return early.count && early.day >= from - 1 ? { day: late.day, count: late.day - Math.min(from, early.day - early.count + 1) + 1 } : late
}
/** 到今天為止連續幾天；昨天滑過、今天還沒滑，也還沒斷。 */
export const streakOn = ({ day, count }: Streak, today: Day) => (day >= today - 1 ? count : 0)

/** 每日賽道的成績留幾天 */
const KEEP = 30
/** 清掉太久以前的每日賽道，存檔才不會愈來愈大。鍵的開頭是賽道的 id。 */
export function forget<T>(kept: Record<string, T>, today: Day): Record<string, T> {
  return Object.fromEntries(Object.entries(kept).filter(([key]) => {
    const day = dayIn(key.split('+')[0])
    return day === null || day > today - KEEP
  }))
}
