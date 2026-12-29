import { findBoard, type BoardId, type Sport } from '../game/carve'
import type { CrowdLevel } from '../game/crowd'
import type { Discipline } from '../game/gates'
import type { Handling, SaveData } from '../game/save'
import type { AccountState } from '../game/keeper'
import type { Level } from '../game/resort'
import type { Stance } from '../game/skater'
import type { ThemeId } from '../game/themes'

export const number = (n: number) => n.toLocaleString('zh-TW')
/** 秒數寫成 分:秒，例如 1:23.4 */
export const clock = (seconds: number) => {
  const tenths = Math.round(seconds * 10)
  return `${Math.floor(tenths / 600)}:${((tenths % 600) / 10).toFixed(1).padStart(4, '0')}`
}
/** 競速用的，算到百分之一秒，例如 0:43.27 */
export const stopwatch = (seconds: number) => {
  const parts = Math.round(seconds * 100)
  return `${Math.floor(parts / 6000)}:${((parts % 6000) / 100).toFixed(2).padStart(5, '0')}`
}
export const LEVEL_NAMES: Record<Level, string> = { easy: '初級', intermediate: '中級', advanced: '高級' }

/** 競速的項目 */
export const DISCIPLINES: Record<Discipline, string> = { sl: '迴轉', gs: '大迴轉', sg: '超級大迴轉' }
/** 雪場的天色 */
export const SKIES: [ThemeId, string][] = [['dawn', '清晨'], ['ice', '午後'], ['dusk', '黃昏'], ['night', '夜滑']]
/** 滑什麼；滑單板時哪隻腳在前 */
export const SPORTS: [Sport, string][] = [['ski', '雙板'], ['board', '單板']]
export const STANCES: [Stance, string][] = [['regular', '左腳在前'], ['goofy', '右腳在前']]
/** 用哪一塊雪板。光看名字認不出是單板，所以要寫出來。 */
export const gear = (id: BoardId) => {
  const { name, sport } = findBoard(id)
  return sport === 'board' ? `單板（${name}）` : name
}
/** 在雪場怎麼滑：board 是競速操控用的雪板，輕鬆操控是 null，這時只分是不是單板。 */
export const rig = (board: BoardId | null, solo: boolean) => (board ? `競速操控、${gear(board)}` : `輕鬆操控${solo ? '、單板' : ''}`)
/** 雪場自由滑的兩種操控 */
export const HANDLINGS: [Handling, string][] = [['easy', '輕鬆'], ['race', '競速']]
/** 兩種操控差在哪裡 */
export const MANNERS: Record<Handling, string> = { easy: '一按就轉，好上手，還能加速和做特技', race: '像真的刻滑，要挑雪板、顧抓地力' }
/** 雪場人潮的三種選擇 */
export const CROWDS: [CrowdLevel, string][] = [['empty', '清場'], ['normal', '普通'], ['busy', '熱鬧']]
/** 選項的名稱 */
export const named = <T extends string>(options: [T, string][], id: T) => options.find(([o]) => o === id)![1]
/** 出發前看得到自己選了什麼 */
export const summary = ({ board, handling, sky, crowd }: SaveData) => [
  handling === 'race' ? gear(board) : findBoard(board).sport === 'board' ? '單板' : '雙板',
  named(HANDLINGS, handling), named(SKIES, sky), `${crowd === 'empty' ? '' : '人潮'}${named(CROWDS, crowd)}`,
]
/** 帳號的進度現在存得怎樣，一句話。 */
export const progressOf = ({ busy, safe }: AccountState) => (busy === 'leaving' ? '正在登出' : busy === 'erasing' ? '正在刪除' : busy ? '正在存' : safe ? '都存好了' : '有新的進度，等一下會存')
