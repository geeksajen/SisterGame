import { BOARDS, sportOf, type Board, type BoardId } from './carve'
import { cleanName } from './challenge'
import type { CrowdLevel } from './crowd'
import type { Streak } from './daily'
import type { Earned } from './medals'
import { OUTFITS } from './outfits'
import { readJoined, type Joined } from './league'
import { RESORTS, type ResortId } from './resorts'
import type { JumpMode, Stance } from './skater'
import { THEMES, type ThemeId } from './themes'

/** solo：雪崩山路一人玩；duo：兩人比賽；resort：真實雪場自由滑；gates：競速練習。 */
export type Mode = 'solo' | 'duo' | 'resort' | 'gates'

/** 雪場滑行畫面的儀表：simple 只有時速、路牌和地圖；pro 再加上坡度、海拔和前方路況。 */
export type HudStyle = 'simple' | 'pro'

/** 一條競速賽道最快的一趟。 */
export interface RaceRecord {
  /** 成績（秒），包含漏門加的時間 */
  time: number
  missed: number
  /** 過每一門時的時間，最後一項是終點，等於 time */
  splits: number[]
  /** 每一門過得怎樣，一門一個字母（見 GateRide）；以前的紀錄沒有記，是空字串 */
  marks: string
}

export interface SaveData {
  best: number
  bestDistance: number
  coins: number
  owned: string[]
  outfit: string
  muted: boolean
  jumpMode: JumpMode
  /** 滑過第一趟的教學了；還沒的話，首頁只有「開始滑」 */
  taught: boolean
  /** 上次玩的玩法 */
  mode: Mode
  /** 雪場的天色 */
  sky: ThemeId
  /** 上次去的雪場 */
  resort: ResortId
  /** 雪場上次選的起點，空字串代表還沒選過 */
  start: string
  /** 每個起點的最佳時間（秒），用 recordKey 取得 */
  times: Record<string, number>
  /** 每個起點拿來比較的分段時間，最後一項是抵達終點的時間 */
  traces: Record<string, number[]>
  /** 在雪場跳得最遠的一次（公尺） */
  farthest: number
  /** 找到過的小發現（見 resorts/finds.ts），收在護照裡 */
  finds: string[]
  hud: HudStyle
  /** 雪場裡有多少其他人 */
  crowd: CrowdLevel
  /** 上次用的雪板，競速練習和雪場的競速共用。滑雙板還是單板也看它，放鬆也一樣 */
  board: BoardId
  /** 另一種運動上次用的板，在雙板和單板之間切換時換回來 */
  spare: BoardId
  /** 自己選過雙板或單板了，從分享的雪道進來就不再問。每台裝置各自記 */
  picked: boolean
  /** 滑單板時習慣哪隻腳在前 */
  stance: Stance
  /** 競速練習的最佳成績，用 raceKey 取得 */
  races: Record<string, RaceRecord>
  /** 每日賽道連續滑了幾天 */
  streak: Streak
  /** 競速時，和自己最快那一趟的影子一起滑 */
  shadow: boolean
  /** 直拿手機時用單手滑；false 是用螢幕上的按鈕 */
  oneHand: boolean
  /** 單手滑時，暫停鍵和暫停選單放在哪一隻手的拇指旁邊 */
  hand: 'left' | 'right'
  /** 有錄到路線的最快一趟，寫成挑戰碼；鍵和 times、races 一樣 */
  ghosts: Record<string, string>
  /** 傳挑戰給朋友時寫的名字 */
  name: string
  /** 朋友傳來、還沒贏過的挑戰碼；沒有就是空字串 */
  challenge: string
  /** 對上面的挑戰按了「先不要」：不佔首頁，收成一個小按鈕 */
  shelved: boolean
  /** 對上面的挑戰比過幾趟了，還沒贏；換一個挑戰就從 0 開始 */
  tries: number
  /** 每台裝置各自賺了和花了多少金幣，兩台合併時才不會重複算；還沒登入過的裝置是空字串。coins 就是加起來剩下的 */
  purses: Record<string, Purse>
  /** 這台裝置記在 purses 的哪一格 */
  purse: string
  /** 進度存在哪個帳號，空字串就是只存在這台裝置 */
  owner: string
  /** 最後一次換造型、雪板或名字的時間（毫秒），兩台不一樣時照後來的 */
  lookAt: number
  /** 提醒過可以登入保存進度了 */
  nudged: boolean
  /** 拿到的徽章（見 medals.ts），鍵是徽章的 id */
  medals: Record<string, Earned>
  /** 徽章要看、成績裡看不出來的事，各記最好的一次 */
  deeds: Record<string, number>
  /** 看過幾級徽章了；拿到的比較多，「滑雪護照」就有紅點。每台裝置各自記 */
  admired: number
  /** 看過幾次暫停選單裡的「分享雪道」；看夠了紅點就不再出現 */
  glances: number
  /** 提醒過幾趟小地圖可以點；打開過大地圖就直接算滿（見 nudge.ts 的 MAP_HINTS）。每台裝置各自記 */
  mapHints: number
  /** 在更衣室看過的新造型，看過就不再提醒。每台裝置各自記 */
  viewed: string[]
  /** 去過的群組（每週排名），最近的在前面；群組在資料庫裡的人是這個瀏覽器，所以每台裝置各記各的 */
  groups: Joined[]
}
export type Purse = readonly [earned: number, spent: number]

/** 有人和清場的難度不同，所以最佳時間分開記；清場沿用原本的紀錄。舊存檔裡還有加上雪板的（以前雪場可以選競速），留著但不再顯示。 */
export const recordKey = (start: string, crowded: boolean) => `${start}${crowded ? '+people' : ''}`
/** 每塊雪板的最佳成績分開記，才看得出哪一塊適合這條賽道。 */
export const raceKey = (event: string, board: BoardId) => `${event}+${board}`

/** 在雪場或競速練習，用這幾塊雪板的競速滑完過至少一趟。 */
export const hasCarved = ({ times, races }: SaveData, boards: Board[] = BOARDS) =>
  [...Object.keys(races), ...Object.keys(times)].some((key) => boards.some((b) => key.endsWith(`+${b.id}`)))

/** 換成這塊板。換到另一種運動時，把原本那塊留著，下次換回來還是它。 */
export const takeBoard = ({ board, spare }: Pick<SaveData, 'board' | 'spare'>, next: BoardId) => ({ board: next, spare: sportOf(next) === sportOf(board) ? spare : board })
/** 用這塊板時哪隻腳在前；雙板是 null。 */
/** 還沒說過要滑雙板還是單板：從朋友分享的雪道進來時問一次，以前玩過的人也是。已經在滑單板的，一定是自己換過。 */
export const isUndecided = ({ picked, board }: Pick<SaveData, 'picked' | 'board'>) => !picked && sportOf(board) === 'ski'

export const stanceOn = (board: BoardId, stance: Stance): Stance | null => (sportOf(board) === 'board' ? stance : null)

const KEY = 'avalanche-express/v1'
const DEFAULTS: SaveData = {
  best: 0, bestDistance: 0, coins: 0, owned: ['courier'], outfit: 'courier', muted: false, jumpMode: 'instant',
  taught: false, mode: 'solo', sky: 'dawn', resort: 'naeba', start: '', times: {}, traces: {}, farthest: 0, finds: [], hud: 'pro', crowd: 'normal',
  board: 'gs', spare: 'all', picked: false, stance: 'regular', races: {}, streak: { day: 0, count: 0 }, shadow: true, oneHand: true, hand: 'left', ghosts: {}, name: '', challenge: '', shelved: false, tries: 0,
  purses: {}, purse: '', owner: '', lookAt: 0, nudged: false, glances: 0, mapHints: 0, medals: {}, deeds: {}, admired: 0, viewed: [], groups: [],
}

const count = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0)
/** 分段時間一定從 0 開始、越來越大 */
const isTrace = (v: unknown): v is number[] =>
  Array.isArray(v) && v.length > 2 && v.length < 300 && v[0] === 0 && v.every((t, i) => typeof t === 'number' && Number.isFinite(t) && (!i || t >= v[i - 1]))

/** 所有裝置加起來還剩多少金幣。兩台離線時花了同一筆錢會不夠扣，就當作 0。 */
export const balance = (purses: Record<string, Purse>) => Math.max(0, Object.values(purses).reduce((sum, [earned, spent]) => sum + earned - spent, 0))
function change({ purses, purse }: SaveData, more: number, less: number) {
  const [earned, spent] = purses[purse] ?? [0, 0], next = { ...purses, [purse]: [earned + more, spent + less] as const }
  return { purses: next, coins: balance(next) }
}
/** 賺到金幣、花掉金幣。coins 不要直接改。 */
export const earn = (save: SaveData, coins: number) => change(save, coins, 0)
export const pay = (save: SaveData, coins: number) => change(save, 0, coins)
const isPurse = (v: unknown): v is Purse => Array.isArray(v) && v.length === 2 && v.every((n) => typeof n === 'number' && n === count(n))

/** 裡面寫了什麼，要用的時候 readChallenge 會仔細檢查 */
const isCode = (v: unknown): v is string => typeof v === 'string' && v.length < 9000 && /^[\w-]+$/.test(v)
const isEarned = (v: unknown): v is Earned => Array.isArray(v) && v.length === 2 && v[0] > 0 && v.every((n) => typeof n === 'number' && n === count(n))
/** 不認得的也留著，可能是新版的遊戲存的 */
const entriesOf = <T>(v: unknown, fits: (value: unknown) => value is T): Record<string, T> =>
  Object.fromEntries(Object.entries(v && typeof v === 'object' ? v : {}).filter((e): e is [string, T] => e[0].length < 40 && fits(e[1])).slice(0, 200))
const isMode = (v: unknown): v is Mode => v === 'solo' || v === 'duo' || v === 'resort' || v === 'gates'
/** 每一門的時間越來越大，最後一項就是成績 */
function isRecord(v: unknown): v is RaceRecord {
  const { time, missed, splits } = (v ?? {}) as Partial<RaceRecord>
  return typeof missed === 'number' && missed === count(missed) && Array.isArray(splits) && splits.length > 1 && splits.length < 300
    && splits.every((t, i) => typeof t === 'number' && Number.isFinite(t) && t > (i ? splits[i - 1] : 0)) && splits.at(-1) === time
}

/** 一門一個字母，數目要對；最後一項分段時間是終點，不算一門 */
const isMarks = (v: unknown, { splits }: RaceRecord): v is string => typeof v === 'string' && v.length === splits.length - 1 && /^[csm]+$/.test(v)

/** 存檔可能不存在、損壞或來自舊版，逐欄檢查後才採用。 */
export function parseSave(raw: string | null): SaveData {
  let data: Partial<SaveData> & { players?: unknown }
  try {
    data = (JSON.parse(raw ?? '{}') ?? {}) as Partial<SaveData>
  } catch {
    data = {}
  }
  const saved: unknown[] = Array.isArray(data.owned) ? data.owned : []
  const owned = OUTFITS.filter((o) => o.price === 0 || saved.includes(o.id)).map((o) => o.id)
  const times = Object.entries(data.times && typeof data.times === 'object' ? data.times : {})
    .filter(([, t]) => typeof t === 'number' && Number.isFinite(t) && t > 0)
  const races = Object.entries(data.races && typeof data.races === 'object' ? data.races : {}).filter(([, r]) => isRecord(r))
    .map(([key, r]) => [key, { time: r.time, missed: r.missed, splits: r.splits, marks: isMarks(r.marks, r) ? r.marks : '' }] as const)
  const traces = Object.entries(data.traces && typeof data.traces === 'object' ? data.traces : {}).filter(([, t]) => isTrace(t))
  const ghosts = Object.entries(data.ghosts && typeof data.ghosts === 'object' ? data.ghosts : {}).filter(([, code]) => isCode(code))
  // 加入教學以前就玩過的人，不用再從頭教
  const played = count(data.best) + count(data.coins) + times.length + races.length > 0 || owned.length > 1
  // 加入帳號以前只存剩下多少，花掉的從買過的造型算
  const spent = OUTFITS.reduce((sum, o) => sum + (owned.includes(o.id) ? o.price : 0), 0)
  const purses: Record<string, Purse> = data.purses && typeof data.purses === 'object' ? Object.fromEntries(Object.entries(data.purses).filter(([, p]) => isPurse(p)))
    : count(data.coins) + spent ? { '': [count(data.coins) + spent, spent] } : {}
  const board = BOARDS.find((b) => b.id === data.board)?.id ?? DEFAULTS.board
  return {
    best: count(data.best),
    bestDistance: count(data.bestDistance),
    coins: balance(purses),
    owned,
    outfit: owned.includes(data.outfit as string) ? (data.outfit as string) : DEFAULTS.outfit,
    muted: data.muted === true,
    jumpMode: data.jumpMode === 'charge' ? 'charge' : DEFAULTS.jumpMode,
    taught: typeof data.taught === 'boolean' ? data.taught : played,
    // 舊版只存人數
    mode: isMode(data.mode) ? data.mode : data.players === 2 ? 'duo' : DEFAULTS.mode,
    sky: THEMES.find((t) => t.id === data.sky)?.id ?? DEFAULTS.sky,
    resort: RESORTS.find((r) => r.id === data.resort)?.id ?? DEFAULTS.resort,
    start: typeof data.start === 'string' ? data.start : DEFAULTS.start,
    times: Object.fromEntries(times),
    traces: Object.fromEntries(traces),
    farthest: count(data.farthest),
    // 不認得的也留著，可能是新版的遊戲存的
    finds: Array.isArray(data.finds) ? [...new Set(data.finds.filter((id: unknown): id is string => typeof id === 'string' && id.length < 80))].slice(0, 200) : [],
    hud: data.hud === 'simple' || data.hud === 'pro' ? data.hud : DEFAULTS.hud,
    crowd: data.crowd === 'empty' || data.crowd === 'busy' ? data.crowd : DEFAULTS.crowd,
    board,
    // 一定是另一種運動的板
    spare: BOARDS.find((b) => b.id === data.spare && b.sport !== sportOf(board))?.id ?? (sportOf(board) === 'ski' ? DEFAULTS.spare : DEFAULTS.board),
    picked: data.picked === true,
    stance: data.stance === 'goofy' ? 'goofy' : DEFAULTS.stance,
    races: Object.fromEntries(races),
    streak: { day: count(data.streak?.day), count: count(data.streak?.count) },
    shadow: data.shadow !== false,
    oneHand: data.oneHand !== false,
    hand: data.hand === 'right' ? 'right' : DEFAULTS.hand,
    ghosts: Object.fromEntries(ghosts),
    name: typeof data.name === 'string' ? cleanName(data.name) : DEFAULTS.name,
    challenge: isCode(data.challenge) ? data.challenge : DEFAULTS.challenge,
    shelved: data.shelved === true,
    tries: count(data.tries),
    purses,
    purse: typeof data.purse === 'string' ? data.purse : DEFAULTS.purse,
    owner: typeof data.owner === 'string' ? data.owner : DEFAULTS.owner,
    lookAt: count(data.lookAt),
    nudged: data.nudged === true,
    glances: count(data.glances),
    mapHints: count(data.mapHints),
    medals: entriesOf(data.medals, isEarned),
    deeds: entriesOf(data.deeds, (v): v is number => typeof v === 'number' && v > 0 && v === count(v)),
    admired: count(data.admired),
    viewed: OUTFITS.filter((o) => Array.isArray(data.viewed) && data.viewed.includes(o.id)).map((o) => o.id),
    groups: readJoined(data.groups),
  }
}

export function loadSave(): SaveData {
  try {
    return parseSave(localStorage.getItem(KEY))
  } catch {
    return parseSave(null)
  }
}

export function writeSave(data: SaveData) {
  try {
    localStorage.setItem(KEY, JSON.stringify(data))
  } catch {
    // 無法寫入時仍可遊玩，只是不會保留紀錄
  }
}
