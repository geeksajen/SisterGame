import { OUTFITS } from './outfits'
import type { JumpMode } from './sim'

export interface SaveData {
  best: number
  bestDistance: number
  coins: number
  owned: string[]
  outfit: string
  muted: boolean
  jumpMode: JumpMode
  /** 主畫面上次選的人數 */
  players: 1 | 2
}

const KEY = 'avalanche-express/v1'
const DEFAULTS: SaveData = { best: 0, bestDistance: 0, coins: 0, owned: ['courier'], outfit: 'courier', muted: false, jumpMode: 'instant', players: 1 }

const count = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0)

/** 存檔可能不存在、損壞或來自舊版，逐欄檢查後才採用。 */
export function parseSave(raw: string | null): SaveData {
  let data: Partial<SaveData>
  try {
    data = (JSON.parse(raw ?? '{}') ?? {}) as Partial<SaveData>
  } catch {
    return { ...DEFAULTS, owned: [...DEFAULTS.owned] }
  }
  const saved: unknown[] = Array.isArray(data.owned) ? data.owned : []
  const owned = OUTFITS.filter((o) => o.price === 0 || saved.includes(o.id)).map((o) => o.id)
  return {
    best: count(data.best),
    bestDistance: count(data.bestDistance),
    coins: count(data.coins),
    owned,
    outfit: owned.includes(data.outfit as string) ? (data.outfit as string) : DEFAULTS.outfit,
    muted: data.muted === true,
    jumpMode: data.jumpMode === 'charge' ? 'charge' : DEFAULTS.jumpMode,
    players: data.players === 2 ? 2 : 1,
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
