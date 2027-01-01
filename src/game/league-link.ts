import { dailyEvent, type Day } from './daily'
import type { RaceEvent } from './gates'
import { isShort, SHORT_LETTERS } from './short-link'
import { say } from '../text'

/**
 * 群組每週排名的連結和每週賽道。連結只有群組的代號，成績存在資料庫（src/ledger.ts），所以同一個連結每個星期都能用。
 * main.ts 會用到，要保持很小，不能 import 滑行規則。
 */
export const LEAGUE_LINK = '#w='

/** 從網址或貼上的訊息裡找群組的代號；沒有就是 null。 */
export function findGroup(text: string) {
  const found = text.match(new RegExp(`(?:#|%23)w(?:=|%3D)([${SHORT_LETTERS}]+)`, 'i'))?.[1].toUpperCase()
  return found && isShort(found) ? found : null
}

/** 從 2000 年 1 月 3 日（星期一）算起的第幾週。不看玩家的時區，固定在台灣時間星期一 0:00 換，整個群組才會一起換。 */
export type Week = number
const WEEK = 7 * 864e5
/** 第 0 週開始的那一刻；firebase/database.rules.json 也有一份 */
const DAWN = Date.UTC(2000, 0, 2, 16)
export const weekOf = (now: number): Week => Math.floor((now - DAWN) / WEEK)
/** 這一週還剩幾天，今天也算；1 就是最後一天。 */
export const daysLeft = (now: number) => 7 - Math.floor(((now - DAWN) % WEEK) / 864e5)

/** 沿用每日賽道的做法，借用前一天（星期日）的那一條，所以挑戰碼和旗門的檢查都一樣。 */
const dayFor = (week: Week): Day => 1 + 7 * week
/** 這一週的賽道，只看日期就算得出來。 */
export const weeklyEvent = (week: Week): RaceEvent => Object.defineProperty(dailyEvent(dayFor(week)), 'name', { get: () => say.names.weekly, enumerable: true })
