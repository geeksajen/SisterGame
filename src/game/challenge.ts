import { BitReader, BitWriter } from './bits'
import { BOARDS, sportOf, type BoardId } from './carve'
import { dailyEvent, dayIn, EDITION } from './daily'
import { EVENTS, findEvent, MISS_PENALTY } from './gates'
import { readRoute, writeRoute, type Route } from './ghost'
import { findOutfit, OUTFITS } from './outfits'
import type { Resort } from './resort'
import { RESORTS, type ResortId } from './resorts'
import type { Stance } from './skater'
import { opening } from '../text/opening'

/**
 * 挑戰：把一趟的成績和路線寫成一串字，放進網址就能傳給朋友，不用架伺服器。
 * 存檔裡最快那一趟的影子也用同一種寫法。內容來自別人，讀的時候每一項都要檢查。
 */

/** 在哪裡滑：競速練習的賽道（每日賽道也是），或雪場的一個起點。start 是起點 id 的記號，要有雪場資料才知道是哪一個。 */
/** together 是揪朋友一起滑，不比快慢：朋友從這條路線開始的地方滑，會互相等。 */
export type Course = { event: string } | { resort: ResortId; start: number; crowded: boolean; together?: true }

export interface Challenge {
  /** 誰滑的 */
  name: string
  outfit: string
  /** 用哪塊雪板；雪場的放鬆是 null */
  board: BoardId | null
  /** 滑單板時哪隻腳在前；雙板是 null */
  stance: Stance | null
  course: Course
  /** 成績（秒），算到百分之一秒，包含漏門加的時間 */
  time: number
  missed: number
  /** 過每一門時的時間，最後一項等於 time；雪場自由滑沒有旗門，是空的 */
  splits: number[]
  /** 每一門過得怎樣，和 RaceRecord.marks 一樣；雪場自由滑和以前的寫法沒有，是空字串 */
  marks: string
  route: Route
}

/** 寫法改了就加一，舊的遊戲看到新的寫法才知道要更新。2：加上單板；3：加上每一門過得怎樣；4：加上一起滑。沒有用到新東西的還是寫 3，舊的遊戲也讀得懂 */
const VERSION = 4
const MARKS = ['c', 's', 'm']
/** 名字最多幾個字 */
export const NAME_LENGTH = 12
/** 沒有留名字的人 */
export const SOMEONE = opening.someone
/** 網址裡放挑戰的地方。# 後面的字不會傳給網站，所以只有收到連結的人看得到 */
export const LINK = '#c='

const EVENT = 0, DAILY = 1, RIDE = 2, TOGETHER = 3
const MARK = 16
const CHECK = 18
/** 腳下踩什麼，依序是雙板、左腳在前的單板、右腳在前的單板 */
const STANCES: (Stance | null)[] = [null, 'regular', 'goofy']
/** 最後固定加一個英文字母。有些聊天軟體會把網址結尾的符號切掉 */
const TAIL = 'a'

/** 一段文字的記號，用來指認名單裡的某一個，或檢查內容有沒有缺。 */
export function markOf(text: string, bits = MARK) {
  let h = 2166136261
  for (const byte of new TextEncoder().encode(text)) h = Math.imul(h ^ byte, 16777619)
  return ((h ^ (h >>> 15)) >>> 0) % 2 ** bits
}

/** 名字只留看得到的字，最多 NAME_LENGTH 個。 */
export const cleanName = (text: string) => [...text.normalize('NFC').replace(/\p{C}/gu, '').replace(/\s+/g, ' ').trim()].slice(0, NAME_LENGTH).join('').trim()

const hundredths = (t: number) => Math.round(t * 100)

export function writeChallenge({ name, outfit, board, stance, course, time, missed, splits, marks, route }: Challenge) {
  const to = new BitWriter(), together = !('event' in course) && !!course.together
  to.raw(together ? VERSION : 3, 6)
  if ('event' in course) {
    const day = dayIn(course.event)
    if (day === null) {
      to.raw(EVENT, 2)
      to.raw(markOf(course.event), MARK)
    } else {
      // 每日賽道寫日期就夠了
      to.raw(DAILY, 2)
      to.raw(EDITION, 4)
      to.raw(day, MARK)
    }
  } else {
    to.raw(together ? TOGETHER : RIDE, 2)
    to.raw(markOf(course.resort), MARK)
    to.raw(course.start, MARK)
    to.raw(course.crowded ? 1 : 0, 1)
  }
  to.raw(board ? markOf(board) : 0, MARK)
  to.raw(STANCES.indexOf(stance), 2)
  to.raw(markOf(outfit), MARK)
  const letters = new TextEncoder().encode(cleanName(name))
  to.raw(letters.length, 6)
  for (const byte of letters) to.raw(byte, 8)
  to.raw(hundredths(time), 20)
  to.raw(missed, 7)
  to.raw(splits.length, 7)
  // 每一門花的時間差不多，寫和上一門差多少最省
  const laps = splits.map((t, i) => hundredths(t) - hundredths(splits[i - 1] ?? 0))
  to.series(laps.map((t, i) => t - (laps[i - 1] ?? 0)))
  to.raw(marks ? 1 : 0, 1)
  for (const mark of marks) to.raw(MARKS.indexOf(mark), 2)
  writeRoute(to, route)
  const text = to.toString(), check = new BitWriter()
  check.raw(markOf(text, CHECK), CHECK)
  return text + check + TAIL
}

/** 讀不出來的原因：內容缺了或被改過、是比較新的遊戲做的、賽道或雪場已經不在了。 */
export type Trouble = 'broken' | 'newer' | 'gone'

const known = <T extends { id: string }>(list: readonly T[], mark: number) => list.find((item) => markOf(item.id) === mark)

/** 讀一段挑戰碼，後面多了別的字也沒關係。 */
export function readChallenge(code: string): Challenge | Trouble {
  try {
    const from = new BitReader(code), version = from.raw(6)
    if (version > VERSION) return 'newer'
    const kind = from.raw(2)
    let course: Course | null
    if (kind === EVENT) {
      const event = known(EVENTS, from.raw(MARK))
      course = event ? { event: event.id } : null
    } else if (kind === DAILY) {
      const edition = from.raw(4), day = from.raw(MARK)
      if (edition > EDITION) return 'newer'
      course = edition === EDITION ? { event: dailyEvent(day).id } : null
    } else {
      const resort = known(RESORTS, from.raw(MARK)), start = from.raw(MARK), crowded = from.raw(1) === 1
      course = resort ? { resort: resort.id, start, crowded, ...(kind === TOGETHER ? { together: true } : {}) } : null
    }
    const boardMark = from.raw(MARK), board = known(BOARDS, boardMark)?.id ?? null
    // 最早的寫法還沒有單板
    const stance = version < 2 ? null : STANCES[from.raw(2)]
    const outfit = known(OUTFITS, from.raw(MARK))
    const letters = Uint8Array.from({ length: from.raw(6) }, () => from.raw(8))
    const total = from.raw(20), missed = from.raw(7)
    let lap = 0, at = 0
    const splits = from.series(from.raw(7)).map((change) => (at += lap += change) / 100)
    const seen = version < 3 || !from.raw(1) ? [] : splits.slice(1).map(() => MARKS[from.raw(2)]), marks = seen.join('')
    const route = readRoute(from), { length } = from
    const check = new BitReader(code.slice(length)).raw(CHECK)
    if (check !== markOf(code.slice(0, length), CHECK)) return 'broken'
    if (!course || (boardMark && !board)) return 'gone'

    if (stance === undefined || (board && (sportOf(board) === 'board') !== !!stance)) return 'broken'
    const gates = 'event' in course, time = total / 100, slid = time - missed * MISS_PENALTY, recorded = (route.x.length - 1) * route.gap
    if (gates !== splits.length > 1 || (gates && !board) || missed > Math.max(0, splits.length - 1)) return 'broken'
    if (seen.includes(undefined!) || (marks && seen.filter((m) => m === 'm').length !== missed)) return 'broken'
    if (splits.some((t, i) => t <= (splits[i - 1] ?? 0)) || (gates && splits.at(-1) !== time)) return 'broken'
    // 路線要和成績一樣長，影子才會準時抵達
    if (slid <= 0 || recorded > slid + 0.1 || recorded < slid - route.gap - 0.1) return 'broken'
    return { name: cleanName(new TextDecoder().decode(letters)) || SOMEONE, outfit: (outfit ?? findOutfit('')).id, board, stance, course, time, missed, splits, marks, route }
  } catch (error) {
    if (error instanceof RangeError) return 'broken'
    throw error
  }
}

/** 從貼上的一段文字裡找挑戰：可以是整則訊息、連結，或只有挑戰碼。完全不像的話回傳 null。 */
export function findChallenge(text: string): Challenge | Trouble | null {
  let trouble: Trouble | null = null
  // 有些軟體會把很長的網址斷成好幾行，或把符號改寫成 %3D 這種樣子
  for (const t of [text, text.replace(/\s/g, '')]) {
    const linked = t.split(/(?:#|%23)c(?:=|%3D)/i).slice(1), bare = t.match(/[\w-]{80,}/g) ?? []
    for (const code of [...linked, ...bare]) {
      const found = readChallenge(code)
      if (typeof found === 'object') return found
      if (linked.length || found !== 'broken') trouble ??= found
    }
  }
  return trouble
}

/** 是揪朋友一起滑，不是挑戰。 */
export const isTogether = ({ course }: Challenge) => 'together' in course && !!course.together
/** 從網址或貼上的一段文字裡找「一起滑」；沒有或讀不出來是 null。 */
export function findTogether(text: string): Challenge | null {
  const found = findChallenge(text)
  return found && typeof found === 'object' && isTogether(found) ? found : null
}

/** 還沒比完的挑戰：剛打開的連結優先，再來是上次留下來的。 */
export function pending(hash: string, kept: string): Challenge | null {
  for (const found of [findChallenge(hash), kept ? readChallenge(kept) : null]) if (found && typeof found === 'object' && !isTogether(found)) return found
  return null
}

/** 挑戰在哪一座雪場。 */
export const resortOf = ({ course }: Challenge): ResortId => ('event' in course ? findEvent(course.event)!.resort : course.resort)
/** 自由滑的挑戰從哪個起點出發；競速練習的賽道，或雪場裡已經沒有這個起點時是 null。 */
export const startOf = ({ course }: Challenge, { id, starts }: Resort) =>
  ('event' in course || course.resort !== id ? null : starts.find((s) => markOf(s.id) === course.start) ?? null)

/** 和挑戰的人比，結果如何：贏、平手、差不到一秒、輸。成績都算到百分之一秒。 */
export type Outcome = 'won' | 'tied' | 'close' | 'lost'
/** 差多少秒以內算是差一點 */
const CLOSE = 1
export function outcome(mine: number, theirs: number): Outcome {
  const gap = hundredths(mine) - hundredths(theirs)
  return gap < 0 ? 'won' : gap === 0 ? 'tied' : gap <= CLOSE * 100 ? 'close' : 'lost'
}

/** 一次看幾門 */
const SECTION = 4
/** 哪幾門之間輸最多：從第幾門到第幾門（從 1 開始，最後一項是終點）、輸幾秒。沒有輸給對方的地方，或旗門數不同時是 null。 */
export function weakest(mine: readonly number[], theirs: readonly number[]) {
  if (mine.length !== theirs.length || mine.length <= SECTION) return null
  const lost = (i: number) => (i < 0 ? 0 : mine[i] - theirs[i])
  let worst = { from: 0, to: 0, seconds: 0 }
  for (let i = 0; i + SECTION - 1 < mine.length; i++) {
    const seconds = lost(i + SECTION - 1) - lost(i - 1)
    if (seconds > worst.seconds) worst = { from: i + 1, to: i + SECTION, seconds }
  }
  return worst.seconds > 0.05 ? worst : null
}
