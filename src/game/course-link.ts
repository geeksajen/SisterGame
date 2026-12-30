import { BitReader, BitWriter } from './bits'
import { markOf, type Trouble } from './challenge'
import { dailyEvent, dayIn, EDITION } from './daily'
import { EVENTS, MISS_PENALTY } from './gates'
import { readSigned, sign } from './run-link'

/**
 * 分享練習的賽道：哪一條賽道、誰分享的、滑了幾秒，寫成很短的一串字放進網址。朋友打開就站在那條賽道的起點。
 * 沒有影子（那是挑戰，見 challenge.ts），所以連結才短。內容來自別人，讀的時候每一項都要檢查。
 * main.ts 會用到，所以不要 import 滑行規則。
 */
export interface CourseInvite {
  /** 誰分享的 */
  name: string
  /** 賽道的 id，每日賽道也是 */
  event: string
  /** 分享的人滑了幾秒，算到百分之一秒，包含漏門加的時間 */
  time: number
  missed: number
}

/** 網址裡放分享的地方。已經傳出去的連結都靠它，不能改 */
export const COURSE_LINK = '#g='
/** 寫法改了就加一，舊的要照樣讀得出來 */
const VERSION = 1
const FIXED = 0, DAILY = 1
const MARK = 16

export function writeCourse({ name, event, time, missed }: CourseInvite) {
  const to = new BitWriter(), day = dayIn(event)
  to.raw(VERSION, 6)
  if (day === null) {
    to.raw(FIXED, 1)
    to.raw(markOf(event, MARK), MARK)
  } else {
    // 每日賽道寫日期就夠了，隔天打開還是同一條
    to.raw(DAILY, 1)
    to.raw(EDITION, 4)
    to.raw(day, MARK)
  }
  to.raw(Math.round(time * 100), 20)
  to.raw(missed, 7)
  return sign(to, name)
}

/** 從網址或貼上的一段文字裡找分享的賽道；沒有的話是 null，有但是讀不出來時說明原因。 */
export function findCourse(text: string): CourseInvite | Extract<Trouble, 'newer' | 'gone'> | 'lost' | null {
  const code = text.match(/(?:#|%23)g(?:=|%3D)([\w-]*)/i)?.[1]
  if (code === undefined) return null
  try {
    const from = new BitReader(code), version = from.raw(6)
    if (version > VERSION) return 'newer'
    if (version < VERSION) return 'lost'
    let event: string | undefined, edition = EDITION
    if (from.raw(1) === DAILY) {
      edition = from.raw(4)
      event = dailyEvent(from.raw(MARK)).id
    } else {
      const mark = from.raw(MARK)
      event = EVENTS.find((e) => markOf(e.id, MARK) === mark)?.id
    }
    const time = from.raw(20) / 100, missed = from.raw(7), name = readSigned(code, from)
    if (name === null || time <= missed * MISS_PENALTY) return 'lost'
    if (edition > EDITION) return 'newer'
    // 算法改過以後，同一天已經是不同的賽道
    if (!event || edition < EDITION) return 'gone'
    return { name, event, time, missed }
  } catch (error) {
    if (error instanceof RangeError) return 'lost'
    throw error
  }
}
