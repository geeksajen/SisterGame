/**
 * 對戰時的超車：比兩個人過每一門的時間，看誰超過誰，以及角色這時說什麼。
 * 只用兩邊都有的時間算，所以兩支手機看到的是同一次超車、同一句話，不用另外傳。
 */

/** 角色的表情，畫在 ui/faces.tsx */
export type Face = 'laugh' | 'tongue' | 'shock' | 'mad'
export interface Line { face: Face; words: string }
/** gate 是在第幾門（從 0 開始）；mine 是自己超過對方；gift 是被超過的人一下子慢了很多：漏門、摔倒或煞車。 */
export interface Overtake { gate: number; mine: boolean; gift: boolean }
/** 超車時兩個人各說一句。 */
export interface Banter extends Overtake { me: Line; friend: Line }

/** 差不到這麼多（百分之一秒）不算誰領先，兩個人黏在一起時才不會一直喊 */
const CLEAR = 5
/** 剛喊過，隔幾門才再喊 */
const REST = 3
/** 一門之間慢這麼多（百分之一秒）就是出了狀況；漏一門會加 5 秒 */
const GIFT = 400

/** 超過去的人說的 */
const TEASES: Line[] = [
  { face: 'laugh', words: '掰掰囉！' }, { face: 'tongue', words: '借過借過！' }, { face: 'laugh', words: '雪好吃嗎？' },
  { face: 'tongue', words: '來追我呀！' }, { face: 'laugh', words: '我先走囉！' }, { face: 'tongue', words: '跟得上嗎？' },
]
/** 對方出了狀況才超過去時說的。不知道是漏門還是摔倒，所以兩種都要說得通 */
const THANKS: Line[] = [{ face: 'laugh', words: '謝謝你讓我！' }, { face: 'tongue', words: '還好嗎？先走囉！' }]
/** 被超過的人說的 */
const REPLIES: Line[] = [
  { face: 'shock', words: '等等我！' }, { face: 'mad', words: '別跑！' }, { face: 'shock', words: '什麼？！' },
  { face: 'mad', words: '給我記住！' }, { face: 'mad', words: '馬上追回來！' },
]

/** 最近一次超車，gates 是一共幾門（終點不算）；沒有的話是 null。 */
export function lastOvertake(mine: readonly number[], theirs: readonly number[], gates: number): Overtake | null {
  let ahead = 0, before = 0, last: Overtake | null = null
  for (let gate = 0; gate < Math.min(mine.length, theirs.length, gates); gate++) {
    const gap = Math.round(theirs[gate] * 100) - Math.round(mine[gate] * 100), lead = Math.abs(gap) < CLEAR ? 0 : Math.sign(gap)
    if (lead && lead !== ahead) {
      // 一開始誰先領先不算超車；剛喊過就等一下，過幾門還是領先再喊
      if (!ahead) ahead = lead
      else if (!last || gate - last.gate >= REST) {
        ahead = lead
        last = { gate, mine: lead > 0, gift: Math.abs(gap - before) >= GIFT }
      }
    }
    before = gap
  }
  return last
}

/** 這次超車兩個人各說什麼。heat 是第幾場，每場才不會都一樣。 */
export function banterOf(overtake: Overtake, heat: number): Banter {
  const pick = (lines: Line[], n: number) => lines[n % lines.length], seed = heat * 5 + overtake.gate
  const tease = pick(overtake.gift ? THANKS : TEASES, seed), reply = pick(REPLIES, seed)
  return { ...overtake, me: overtake.mine ? tease : reply, friend: overtake.mine ? reply : tease }
}
