import type { Level } from './resort'
import { RESORTS, type ResortCard, type ResortId } from './resorts'
import { FINDS } from './resorts/finds'
import { STARTS } from './resorts/starts'
import { placeName } from '../text'

/** 滑雪護照：每個起點滑到山腳就蓋一個章。只看存檔裡的最佳時間算出來，不另外存。樹林裡找到的小發現也收在同一頁，但不影響有沒有全滑過。 */

export interface Stamp {
  start: string
  name: string
  /** 從這裡下去，最簡單的那條是什麼難度 */
  level: Level
  /** 最快的一趟（秒），不分操控、雪板和人潮；還沒滑過是 null */
  time: number | null
}
/** 藏在樹林裡的小發現；grove 是藏在哪一片 */
export interface Find { id: string; name: string; grove: string; found: boolean }
export interface Page { resort: ResortCard; stamps: Stamp[]; done: number; finds: Find[] }

/** 每座雪場一頁。times 是存檔的 times，鍵是起點 id，後面可能加上人潮和雪板（見 recordKey）。 */
export function passport(times: Record<string, number>, found: readonly string[] = []): Page[] {
  const best = new Map<string, number>()
  for (const [key, time] of Object.entries(times)) {
    const start = key.split('+')[0]
    best.set(start, Math.min(time, best.get(start) ?? Infinity))
  }
  return RESORTS.map((resort) => {
    const stamps = STARTS[resort.id].map(([start, name, level]) => ({ start, name: placeName(name), level, time: best.get(start) ?? null }))
    return { resort, stamps, done: stamps.filter((s) => s.time !== null).length, finds: FINDS[resort.id].map(([id, name, grove]) => ({ id, name: placeName(name), grove: placeName(grove), found: found.includes(id) })) }
  })
}

const EASE: Level[] = ['easy', 'intermediate', 'advanced']
/** 下一個要蓋的章：先把現在這座滑完，再來是滑得最多的那座；同一座從簡單的開始。全部蓋滿是 null。 */
export function nextStamp(pages: Page[], here: ResortId): { resort: ResortCard; stamp: Stamp } | null {
  const [page] = pages.filter((p) => p.done < p.stamps.length)
    .sort((a, b) => Number(b.resort.id === here) - Number(a.resort.id === here) || b.done / b.stamps.length - a.done / a.stamps.length)
  if (!page) return null
  const [stamp] = page.stamps.filter((s) => s.time === null).sort((a, b) => EASE.indexOf(a.level) - EASE.indexOf(b.level))
  return { resort: page.resort, stamp }
}
