import type { Entry, Resort } from './resort'
import type { ResortId } from './resorts'
import type { ThemeId } from './themes'

/** 滑完一趟，邀玩家去別座雪場時帶去哪裡：每座挑一個最有名的玩法，點下去就直接在那裡滑。 */
interface Ticket {
  resort: ResortId
  /** 雪道或樹林區的日文名 */
  run: string
  /** 只有這一趟換成這個天色，不改玩家的設定 */
  sky?: ThemeId
}
export const TICKETS: Ticket[] = [
  { resort: 'naeba', run: '第８高速リフト北側' },
  { resort: 'nekoma', run: 'フローズンツリーB' },
  { resort: 'rusutsu', run: 'ヘブンリーキャニオン' },
  { resort: 'kiroro', run: 'センターA', sky: 'night' },
]
export const ticketTo = (id: ResortId) => TICKETS.find((t) => t.resort === id)!

/** 從哪裡出發；樹林要從車站滑過去，路上自己轉進去。 */
export function tripOf(resort: Resort, { run: ja }: Ticket): Entry {
  const into = resort.special(ja), way = into && resort.wayInto(into)
  if (way) return { start: way.start, way: way.way, midway: way.midway, into }
  return resort.entryTo(resort.runs.find((r) => r.ja === ja)!)
}
