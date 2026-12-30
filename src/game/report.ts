import type { Face } from './banter'
import type { End } from './duel'
import { MISS_PENALTY } from './gates'

/**
 * 對戰的戰報：看兩個人過每一門的時間，決定標題怎麼下，以及輸的人出什麼糗。
 * 只用兩邊都有的成績和第幾場算，所以兩支手機的標題和姿勢都一樣，不用另外傳。
 */

/** 輸的人的糗樣：倒插在雪裡、趴平、跌坐 */
export type Sulk = 'dive' | 'flat' | 'sit'
export interface Story {
  /** 標題分成兩行，畫面上寬的地方接成一行 */
  title: [string, string]
  /** 標題上面的一小句，不寫名字 */
  why: string
  /** 平手時沒有人出糗 */
  sulk: Sulk | null
  /** 輸的人說的話 */
  words: string
  face: Face
}

/** 差這麼多秒以內是一根頭髮；差這麼多以上是大勝 */
const HAIR = 0.3
const CRUSH = 5
/** 最後幾段才超車算是終點前逆轉；最後一段是最後一門到終點 */
const LATE = 4
/** 領先換過幾次算是你追我趕 */
const SEESAW = 3

const SULKS: Sulk[] = ['dive', 'flat', 'sit']
const GRUMBLES: [string, Face][] = [['給我記住！', 'mad'], ['再來一場！', 'mad'], ['怎麼會這樣！', 'shock'], ['剛剛不算！', 'mad'], ['雪跑進去了…', 'shock']]

/** 領先換人是在第幾段（從 0 開始），由前到後。一樣快的地方不算。 */
function turns(winner: readonly number[], loser: readonly number[]) {
  const list: number[] = []
  let ahead = 0
  for (let i = 0; i < Math.min(winner.length, loser.length); i++) {
    const lead = Math.sign(Math.round(loser[i] * 100) - Math.round(winner[i] * 100))
    if (lead && ahead && lead !== ahead) list.push(i)
    ahead = lead || ahead
  }
  return list
}

/** 這一場怎麼贏的。a、b 是兩個人的成績，誰先誰後都一樣；heat 是第幾場。 */
export function storyOf(a: End, b: End, heat: number): Story {
  const [winner, loser] = a.time <= b.time ? [a, b] : [b, a], gap = Math.round((loser.time - winner.time) * 100) / 100
  const [words, face] = GRUMBLES[heat % GRUMBLES.length], tell = (first: string, second: string, why: string): Story => ({ title: [first, second], why, sulk: SULKS[heat % SULKS.length], words, face })
  if (!gap) return { ...tell('誰也', '不讓誰', '一樣快'), sulk: null }
  const skied = ({ time, missed }: End) => time - missed * MISS_PENALTY
  if (skied(loser) < skied(winner)) return tell('親手送出', '的勝利', `MISS ${loser.missed} 門`)
  if (gap <= HAIR) return tell('一根頭髮', '的距離', `只差 ${gap.toFixed(2)} 秒`)
  const changes = turns(winner.splits, loser.splits), last = changes.at(-1), left = winner.splits.length - (last ?? 0)
  if (last !== undefined && left <= LATE) return tell('終點前', '大逆轉', left === 1 ? '最後一段超車' : `最後 ${left - 1} 門超車`)
  if (changes.length >= SEESAW) return tell('你追我趕', '到終點', `超車 ${changes.length} 次`)
  if (gap >= CRUSH) return tell('早就在', '終點等了', `快了 ${gap.toFixed(2)} 秒`)
  if (last === undefined) return tell('只看得到', '背影', '從頭領先到尾')
  return tell('後來居上', '不回頭', `第 ${last + 1} 門超車`)
}

/** 自己練習滑完一趟的標題：發生了什麼最值得說的事。before 是有沒有以前的成績。 */
export function feat({ marks, missed, falls, before, isBest }: { marks: string; missed: number; falls: number; before: boolean; isBest: boolean }) {
  if (before && isBest) return '新紀錄！'
  if (falls) return `摔了 ${falls} 次還是到了`
  if (missed) return `MISS ${missed} 門`
  return marks.includes('s') ? '一門都沒漏' : '每一門都乾淨'
}
