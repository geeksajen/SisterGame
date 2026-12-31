import { findBoard, type BoardId, type Sport } from '../game/carve'
import type { CrowdLevel } from '../game/crowd'
import type { Discipline } from '../game/gates'
import type { SaveData } from '../game/save'
import type { AccountState } from '../game/keeper'
import type { Level } from '../game/resort'
import type { Stance } from '../game/skater'
import type { ThemeId } from '../game/themes'
import { say } from '../text'

export const number = (n: number) => n.toLocaleString('en-US')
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
export const LEVEL_NAMES: Record<Level, string> = say.names.levels

/** 競速的項目 */
export const DISCIPLINES: Record<Discipline, string> = say.names.disciplines
/** 雪場的天色 */
export const SKIES: [ThemeId, string][] = (['dawn', 'ice', 'dusk', 'night'] as const).map((id) => [id, say.names.skies[id]])
/** 滑什麼；滑單板時哪隻腳在前 */
export const SPORTS: [Sport, string][] = [['ski', say.names.sports.ski], ['board', say.names.sports.board]]
export const STANCES: [Stance, string][] = [['regular', say.names.stances.regular], ['goofy', say.names.stances.goofy]]
/** 用哪一塊雪板。光看名字認不出是單板，所以要寫出來。 */
export const gear = (id: BoardId) => {
  const { name, sport } = findBoard(id)
  return sport === 'board' ? say.names.snowboard(name) : name
}
/** 在雪場用什麼滑，只分是不是單板。 */
export const rig = (solo: boolean) => say.names.sports[solo ? 'board' : 'ski']
/** 雪場人潮的三種選擇 */
export const CROWDS: [CrowdLevel, string][] = (['empty', 'normal', 'busy'] as const).map((id) => [id, say.names.crowds[id]])
/** 選項的名稱 */
export const named = <T extends string>(options: [T, string][], id: T) => options.find(([o]) => o === id)![1]
/** 出發前看得到自己選了什麼 */
export const summary = ({ board, sky, crowd }: SaveData) => [
  rig(findBoard(board).sport === 'board'), named(SKIES, sky), say.names.crowdsInFull[crowd],
]
/** 帳號的進度現在存得怎樣，一句話。 */
export const progressOf = ({ busy, safe }: AccountState) => (busy === 'leaving' ? say.account.leaving : busy === 'erasing' ? say.account.erasing : busy ? say.account.saving : safe ? say.account.safe : say.account.unsaved)
