import type { CrowdLevel } from '../game/crowd'
import type { Discipline } from '../game/gates'
import type { Handling } from '../game/save'
import type { Level } from '../game/resort'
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
/** 雪場自由滑的兩種操控 */
export const HANDLINGS: [Handling, string][] = [['easy', '輕鬆'], ['race', '競速']]
/** 雪場人潮的三種選擇 */
export const CROWDS: [CrowdLevel, string][] = [['empty', '清場'], ['normal', '普通'], ['busy', '熱鬧']]
