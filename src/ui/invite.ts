import { LINK, resortOf, writeChallenge, type Challenge, type Outcome } from '../game/challenge'
import { dateOf, dayIn } from '../game/daily'
import { findEvent } from '../game/gates'
import { LEAGUE_LINK } from '../game/league-link'
import { SHORT_LINK } from '../game/short-link'
import { RESORTS } from '../game/resorts'
import { pageIn, type Page } from '../page'
import { SITE } from '../site'
import { DISCIPLINES, gear, rig, stopwatch } from './format'
import { placeName, say } from '../text'
import { language, manyLanguages } from '../text/language'

/** 把挑戰寫成人看得懂的話。這裡不用 React。 */

/** 競速練習的一條賽道，寫出在哪一座雪場。 */
export function courseName(id: string) {
  const event = findEvent(id)!, day = dayIn(id), { name } = RESORTS.find((r) => r.id === event.resort)!
  return day === null ? say.common.of(name, event.name) : say.common.dailyCourse(dateOf(day), name, placeName(event.run), DISCIPLINES[event.kind])
}
/** 在哪裡滑。start 是起點的名稱，要下載好雪場才知道。 */
export function placeOf(run: Challenge, start?: string) {
  const { name } = RESORTS.find((r) => r.id === resortOf(run))!
  if ('event' in run.course) return courseName(run.course.event)
  return say.invite.toFoot(name, start)
}

/** 用什麼滑、滑得怎樣。 */
export function manner({ board, stance, course, missed }: Challenge) {
  if ('event' in course) return [gear(board!), missed ? say.common.missedGates(missed) : say.common.clean].join(say.common.comma)
  return [rig(!!stance), course.crowded ? say.invite.crowded : say.names.crowds.empty].join(say.common.comma)
}

/** 比完以後的大標題。 */
export const VERDICTS: Record<Outcome, (name: string) => string> = {
  won: say.invite.won, tied: () => say.invite.tied, close: () => say.invite.close, lost: say.invite.lost,
}
/** 和對方差多少。 */
export function margin(mine: number, theirs: number, name: string) {
  const gap = Math.round((mine - theirs) * 100) / 100
  return gap === 0 ? say.invite.same(name) : gap < 0 ? say.invite.faster(name, (-gap).toFixed(2)) : say.invite.slower(name, gap.toFixed(2))
}

/** 挑戰連結要接在哪個網址後面：網頁版是現在這一頁；桌面版，或被別的網站放在框裡時，用 SITE。不知道的話是空字串。page 是哪一種分享，聊天室的小圖和標題照它換。 */
export function address(page?: Page) {
  const { protocol, hostname, origin, pathname } = location
  const site = protocol.startsWith('http') && window.top === window && hostname !== 'localhost' ? origin + pathname : SITE
  return pageIn(site, manyLanguages ? language : 'zh', page)
}

const agent = typeof navigator !== 'undefined' ? navigator.userAgent : ''
/** iPhone 或 iPad；iPad 說自己是 Mac，但是有觸控螢幕 */
const IOS = /iPhone|iPad|iPod/.test(agent) || (/Macintosh/.test(agent) && navigator.maxTouchPoints > 1)
/** 手機或平板 */
export const PHONE = IOS || /Android/.test(agent)
/** 在 LINE 裡面的瀏覽器打開的 */
export const inLine = / Line\//.test(agent)
/** 打開 LINE 選朋友或群組，訊息已經填好。只有手機的 LINE 支援。 */
export const lineShare = (message: string) => `https://line.me/R/share?text=${encodeURIComponent(message)}`
/**
 * 打開 LINE 傳出去。iPhone 直接換網址：系統會打開 LINE，遊戲留在原地；用 window.open 會多留一頁空白的，擋住遊戲（WebKit 199029）。
 * 其他手機沒有裝 LINE 時會打開網頁，開在新分頁才不會離開遊戲。
 */
export function sendToLine(message: string) {
  if (inLine || IOS) location.href = lineShare(message)
  else window.open(lineShare(message), '_blank', 'noopener')
}

/** 一起滑的訊息最多寫幾條雪道 */
const MOST_RUNS = 3

/** 每一門過得怎樣的顏色：乾淨、打滑、漏門 */
const SQUARES: Record<string, string> = { c: '🟩', s: '🟨', m: '🟥' }
/** 一行最多幾門，手機的聊天視窗才放得下 */
const ROW = 12
/** 每一門一個方塊，不用打開連結就看得出滑得怎樣。 */
export function squares(marks: string) {
  const row = Math.ceil(marks.length / Math.ceil(marks.length / ROW))
  return [...marks].map((m, i) => (i && i % row === 0 ? '\n' : '') + SQUARES[m]).join('')
}

/** 揪朋友來滑同一條雪道的訊息。link 是接在網址後面的那一段；沒有網址就請對方在遊戲裡貼上。 */
export const runMessage = (run: string, resort: string, link: string, site: string) =>
  `${say.invite.run(resort, run, !!site)}\n${site}${link}`

/** 揪朋友一起滑剛剛那一段的訊息。names 是照順序滑過的雪道，太多就只寫前幾條；wild 是自己鑽樹林，從第一條到最後一條。沒有網址就請對方在遊戲裡貼上。 */
export function togetherFor(run: Challenge, { names, wild }: { names: string[]; wild: boolean }, { site, short }: { site: string; short?: string }) {
  const { name } = RESORTS.find((r) => r.id === resortOf(run))!
  return { words: wild ? say.invite.wild(name, names[0], names[1] ?? '', !!site) : say.invite.together(name, names.slice(0, MOST_RUNS).join(' → '), !!site), tail: site ? site + (short ? SHORT_LINK + short : LINK + writeChallenge(run)) : writeChallenge(run) }
}

/** 揪朋友來滑同一條練習賽道的訊息。 */
export const courseMessage = (event: string, time: number, link: string, site: string) =>
  `${say.invite.course(courseName(event), stopwatch(time), !!site)}\n${site}${link}`

/** 這一趟有沒有贏過剛剛的對手。 */
const beats = (run: Challenge, beaten?: Challenge | null) => !!beaten && beaten.time > run.time
/** 挑戰要用哪一頁的小圖：贏了朋友再傳回去，和主動下戰帖不一樣。 */
export const darePage = (run: Challenge, beaten?: Challenge | null): Page => (beats(run, beaten) ? 'beat' : 'dare')

/** 邀請朋友進房間的訊息。沒有網址就請對方在遊戲裡貼上。 */
export const duelMessage = (event: string, link: string, site: string) => `${say.invite.duel(courseName(event), !!site)}\n${site}${link}`

/** 傳到群組的訊息，連結每個星期都一樣。words 是 say.league 的其中一句。沒有網址就請對方在遊戲裡貼上。 */
export const leagueMessage = (words: string, id: string) => {
  const site = address('week')
  return `${words}${site ? '' : `\n${say.invite.paste}`}\n${site}${LEAGUE_LINK}${id}`
}

/** 要貼給朋友的訊息，分成說明和後面那一長串。site 是空的就沒有連結，改成請對方在遊戲裡貼上。beaten 是剛贏過的對手。short 是存在資料庫的代號（use-short.ts），沒有的話整串寫在網址裡。 */
export function messageFor(run: Challenge, { site, short, start, beaten }: { site: string; short?: string; start?: string; beaten?: Challenge | null }) {
  const time = stopwatch(run.time), marks = run.marks && `\n${squares(run.marks)}`
  // 有方塊就看得出漏了幾門，沒有才用寫的
  const place = placeOf(run, start) + (run.missed && !marks ? say.common.comma + say.common.missedGates(run.missed) : '')
  const words = (beats(run, beaten) ? say.invite.beat((beaten!.time - run.time).toFixed(2), time, place) : say.invite.dare(time, place)) + marks
  if (!site) return { words: `${words}\n${say.invite.paste}`, tail: writeChallenge(run) }
  return { words: beats(run, beaten) ? words : `${words}\n${say.invite.waits}`, tail: site + (short ? SHORT_LINK + short : LINK + writeChallenge(run)) }
}
