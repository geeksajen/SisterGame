import { readChallenge, type Challenge } from './challenge'
import { dayIn } from './daily'
import type { SaveData } from './save'

/** 2026 年 12 月 31 日大改過競速的手感（從 2000 年算起的天數） */
const RETUNED = 9861

/** 一條競速賽道最快的一趟，可以直接傳給朋友。 */
export interface KeptRace {
  event: string
  run: Challenge
  /** 用改手感以前的滑法滑的，和現在比不太公平 */
  old: boolean
}

/** 存檔裡的影子，一條賽道只留最快的一趟（不管哪塊雪板）。現在的賽道 first 排第一，再來是固定的賽道，然後愈近的每日賽道愈前面。 */
export function keptRaces({ ghosts, races, name }: Pick<SaveData, 'ghosts' | 'races' | 'name'>, first: string | null = null): KeptRace[] {
  const best = new Map<string, KeptRace>()
  for (const [key, code] of Object.entries(ghosts)) {
    const run = readChallenge(code)
    // 雪場自由滑的、賽道已經不在的都不列
    if (typeof run !== 'object' || !('event' in run.course)) continue
    const { event } = run.course, kept = best.get(event), day = dayIn(event), record = races[key]
    if (kept && kept.run.time <= run.time) continue
    // 影子寫了每一門過得怎樣，就一定是改手感以後滑的；沒寫的從成績補上
    best.set(event, { event, old: !run.marks && day !== null && day < RETUNED, run: { ...run, name, marks: run.marks || (record?.time === run.time ? record.marks : '') } })
  }
  const rank = ({ event }: KeptRace) => (event === first ? Infinity : dayIn(event) ?? Number.MAX_SAFE_INTEGER)
  return [...best.values()].sort((a, b) => (rank(a) === rank(b) ? 0 : rank(b) - rank(a)))
}
