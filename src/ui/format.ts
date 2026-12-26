import type { Level } from '../game/resort'

export const number = (n: number) => n.toLocaleString('zh-TW')
/** 秒數寫成 分:秒，例如 1:23.4 */
export const clock = (seconds: number) => {
  const tenths = Math.round(seconds * 10)
  return `${Math.floor(tenths / 600)}:${((tenths % 600) / 10).toFixed(1).padStart(4, '0')}`
}
export const LEVEL_NAMES: Record<Level, string> = { easy: '初級', intermediate: '中級', advanced: '高級' }
