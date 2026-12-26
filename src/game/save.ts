import { OUTFITS } from './outfits'
import type { JumpMode } from './skater'
import { THEMES, type ThemeId } from './themes'

/** solo：雪崩山路一人玩；duo：兩人比賽；resort：真實雪場自由滑。 */
export type Mode = 'solo' | 'duo' | 'resort'

export interface SaveData {
  best: number
  bestDistance: number
  coins: number
  owned: string[]
  outfit: string
  muted: boolean
  jumpMode: JumpMode
  /** 主畫面上次選的玩法 */
  mode: Mode
  /** 雪場的天色 */
  sky: ThemeId
  /** 雪場上次選的起點，空字串代表還沒選過 */
  start: string
  /** 每個起點的最佳時間（秒） */
  times: Record<string, number>
}

const KEY = 'avalanche-express/v1'
const DEFAULTS: SaveData = {
  best: 0, bestDistance: 0, coins: 0, owned: ['courier'], outfit: 'courier', muted: false, jumpMode: 'instant',
  mode: 'solo', sky: 'dawn', start: '', times: {},
}

const count = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0)
const isMode = (v: unknown): v is Mode => v === 'solo' || v === 'duo' || v === 'resort'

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
  return {
    best: count(data.best),
    bestDistance: count(data.bestDistance),
    coins: count(data.coins),
    owned,
    outfit: owned.includes(data.outfit as string) ? (data.outfit as string) : DEFAULTS.outfit,
    muted: data.muted === true,
    jumpMode: data.jumpMode === 'charge' ? 'charge' : DEFAULTS.jumpMode,
    // 舊版只存人數
    mode: isMode(data.mode) ? data.mode : data.players === 2 ? 'duo' : DEFAULTS.mode,
    sky: THEMES.find((t) => t.id === data.sky)?.id ?? DEFAULTS.sky,
    start: typeof data.start === 'string' ? data.start : DEFAULTS.start,
    times: Object.fromEntries(times),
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
