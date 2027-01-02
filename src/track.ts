import type { BeforeSendFn, PostHog } from 'posthog-js/dist/module.slim'
import { sportOf, type BoardId, type Sport } from './game/carve'
import type { RaceEvent } from './game/gates'
import { dayIn } from './game/daily'
import type { ResortId } from './game/resorts'
import { STARTS } from './game/resorts/starts'
import { putLink } from './put-link'
import { HOME, OLD_HOME } from './site'
import { language } from './text/language'

/**
 * 記下玩家做了哪幾件事，送到 PostHog。記哪些、怎麼看，寫在 docs/analytics.md。
 * 只有公開的網頁版會記；開發、測試和桌面版呼叫了也什麼都不做。不記名字、帳號，也不記朋友的連結裡寫了什麼。
 * 這裡的中文是報表上的名稱，玩家看不到，所以不翻譯；已經有資料了，改名會讓前後接不起來。
 */

/** 專案的公開金鑰，本來就會讓每個玩家的瀏覽器看到，只能送資料、不能讀。 */
const KEY = 'phc_tjo5XfKg5cTu7U5vAixWpJ9RXMKKkmNacu448mB6VhrJ'
const HOST = 'https://us.i.posthog.com'
/** 這台是自己測試用的，紀錄要和玩家分開 */
const TESTER = 'avalanche-express/tester'
const TESTER_LINK = /^#tester(=off)?$/

const RESORT: Record<ResortId, string> = { naeba: '苗場', nekoma: '貓魔', rusutsu: '留壽都', kiroro: 'Kiroro' }
const SPORT: Record<Sport, string> = { ski: '雙板', board: '單板' }
const MODE = { resort: '雪場自由滑', road: '雪崩山路', duo: '雪崩山路 2 人', gates: '競速練習', dare: '挑戰朋友', league: '群組排名', duel: '即時對戰' }
/** 這一趟是從哪裡開始的 */
const FROM = { home: '首頁', map: '選起點', passport: '滑雪護照', lift: '搭纜車再滑', ticket: '拿票去別座', friend: '朋友的連結', entry: '起點', again: '再滑一次' }
const LINK = { run: '雪道', together: '一起滑', dare: '挑戰', course: '賽道', duel: '對戰房間', league: '群組' }
const SHARED = { ...LINK, picture: '成績圖' }
const WAY = { line: 'LINE', copy: '複製', picture: '圖片' }
const LANGUAGE = { zh: '中文', ja: '日文', en: '英文' }

/** 出發的這一趟 */
export interface Outing {
  mode: keyof typeof MODE
  from: keyof typeof FROM
  board: BoardId
  resort?: ResortId
  start?: string
  event?: RaceEvent
  lesson?: boolean
}
/** 一趟在報表上寫成什麼樣子。 */
export const describe = ({ mode, from, board, resort, start, event, lesson }: Outing) => ({
  玩法: MODE[mode], 從哪裡開始: FROM[from], 板子: SPORT[sportOf(board)], 教學: !!lesson,
  ...(resort && { 雪場: RESORT[resort] }),
  ...(resort && start && { 起點: STARTS[resort].find(([id]) => id === start)?.[1] ?? start }),
  ...(event && { 賽道: dayIn(event.id) === null ? '固定賽道' : '每日賽道' }),
})

/** 網址只留網站和路徑：# 後面有朋友的名字和路線，? 後面可能有廣告的代號。 */
const bare = (value: unknown) => (typeof value === 'string' && /^https?:\/\//.test(value) ? value.split(/[?#]/)[0] : value)
const strip = <T extends object>(props: T) => Object.fromEntries(Object.entries(props).map(([key, value]) => [key, bare(value)])) as T
/** 送出去以前最後檢查一次。 */
export const clean: BeforeSendFn = (event) => event && {
  ...event, properties: strip(event.properties), ...(event.$set && { $set: strip(event.$set) }), ...(event.$set_once && { $set_once: strip(event.$set_once) }),
}

/** 歐洲要先徵求同意才能在裝置上留代號，所以那裡的人什麼都不留，每次打開都算新的人。 */
export const mustForget = (zone: string) => /^(Europe\/|Atlantic\/(Azores|Canary|Faeroe|Faroe|Madeira|Reykjavik)|Asia\/(Nicosia|Famagusta)|Africa\/Ceuta|Arctic\/Longyearbyen)/.test(zone)

/** 還沒下載好時先排隊；不用記的時候是 null */
let waiting: ((to: PostHog) => void)[] | null = null
let hog: PostHog | null = null
const send = (act: (to: PostHog) => void) => {
  if (hog) act(hog)
  else waiting?.push(act)
}
/** at 是事情發生的時候，不是送出的時候。 */
function note(name: string, props: object = {}, leaving = false) {
  const timestamp = new Date()
  // 接著會跳去 LINE，網頁可能馬上被關掉，所以不排隊直接送
  send((to) => to.capture(name, { ...props }, { timestamp, ...(leaving && { send_instantly: true, transport: 'sendBeacon' as const }) }))
}

/** 這台裝置是不是自己測試用的。 */
export function isTester() { try { return !!localStorage.getItem(TESTER) } catch { return false } }
/** 打開 #tester 就把這台記成測試用，#tester=off 改回來。 */
function readTester() {
  const found = TESTER_LINK.exec(location.hash)
  if (!found) return
  try {
    if (found[1]) localStorage.removeItem(TESTER)
    else localStorage.setItem(TESTER, '1')
  } catch { /* 不能存的瀏覽器就算了 */ }
  putLink()
}

/** 遊戲跑起來以後呼叫一次。下載不到或被擋廣告的程式擋住，遊戲照常玩。 */
export function startTracking() {
  readTester()
  if (waiting || !import.meta.env.PROD || ![HOME, OLD_HOME].some((site) => location.href.startsWith(site))) return
  waiting = []
  import('posthog-js/dist/module.slim').then(({ posthog }) => {
    posthog.init(KEY, {
      api_host: HOST, defaults: '2026-01-30', before_send: clean, respect_dnt: true, mask_personal_data_properties: true,
      persistence: mustForget(Intl.DateTimeFormat().resolvedOptions().timeZone) ? 'memory' : 'localStorage',
      capture_pageview: true, capture_pageleave: true,
      // 只記下面那幾件事，其他自動的都不要
      autocapture: false, rageclick: false, capture_dead_clicks: false, capture_heatmaps: false, capture_performance: false, capture_exceptions: false,
      disable_session_recording: true, disable_surveys: true, advanced_disable_flags: true, disable_external_dependency_loading: true,
      internal_or_test_user_hostname: null,
    })
    const tester = isTester()
    posthog.register({ 語言: LANGUAGE[language], ...(tester && { 測試裝置: true }) })
    if (tester) posthog.setInternalOrTestUser()
    else posthog.unregister('測試裝置')
    hog = posthog
    waiting!.splice(0).forEach((act) => act(posthog))
  }).catch(() => { waiting = null })
}

/** 正在滑的這一趟，滑完時接著寫；沒有在滑是 null */
let outing: object | null = null
/** 這次打開遊戲滑到第幾趟 */
let count = 0
export function setOff(ride: Outing) {
  outing = { ...describe(ride), 這次第幾趟: ++count }
  note('開始滑', outing)
}
/** 滑到終點；雪崩山路是被追上或比完。 */
export function finish(seconds: number) {
  if (outing) note('滑完', { ...outing, 秒數: Math.round(seconds) })
  outing = null
}
export const chooseSport = (sport: Sport) => note('選板子', { 板子: SPORT[sport] })
/** 從朋友的連結進來。重新載入時網址還留著，不算第二次。 */
export function arriveBy(link: keyof typeof LINK) {
  if (count || performance.getEntriesByType('navigation').every((entry) => (entry as PerformanceNavigationTiming).type !== 'reload')) note('從朋友連結進來', { 種類: LINK[link] })
}
/** 按下分享，真的打開 LINE、複製或傳圖的那一刻。 */
export const share = (what: keyof typeof SHARED, way: keyof typeof WAY) => note('分享給朋友', { 種類: SHARED[what], 方法: WAY[way] }, way === 'line')
