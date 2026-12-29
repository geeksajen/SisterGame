import { describe, expect, it } from 'vitest'
import { banterOf, lastOvertake } from './banter'

const GATES = 20
/** 每一門領先對方幾秒，換成兩個人過每一門的時間。 */
const race = (...leads: number[]) => ({ mine: leads.map((_, i) => 3 * (i + 1)), theirs: leads.map((lead, i) => 3 * (i + 1) + lead) })
const seen = (...leads: number[]) => {
  const { mine, theirs } = race(...leads)
  return lastOvertake(mine, theirs, GATES)
}

describe('超車', () => {
  it('領先換人才算，一開始誰先領先不算', () => {
    expect(seen()).toBeNull()
    expect(seen(0.3, 0.5, 0.4)).toBeNull()
    expect(seen(-0.3, -0.1, 0.2)).toEqual({ gate: 2, mine: true, gift: false })
    expect(seen(0.3, 0.1, -0.2)).toEqual({ gate: 2, mine: false, gift: false })
  })
  it('兩支手機算出同一次超車，說的話也對得起來', () => {
    const { mine, theirs } = race(-0.3, -0.2, 0.2, 0.3, 0.2, -0.4)
    for (let n = 1; n <= mine.length; n++) {
      const a = lastOvertake(mine.slice(0, n), theirs, GATES), b = lastOvertake(theirs, mine.slice(0, n), GATES)
      expect(a?.gate).toBe(b?.gate)
      if (!a || !b) continue
      expect(a.mine).toBe(!b.mine)
      expect(banterOf(a, 2).me).toEqual(banterOf(b, 2).friend)
      expect(banterOf(a, 2).friend).toEqual(banterOf(b, 2).me)
    }
  })
  it('對方還沒過的門不算', () => {
    expect(lastOvertake([3, 6, 9], [2.8, 5.8], GATES)).toBeNull()
  })
  it('黏在一起時不會一直喊；隔幾門還是領先才喊', () => {
    expect(seen(-0.3, 0.03, -0.02, 0.04)).toBeNull()
    expect(seen(-0.3, 0.2, -0.2, 0.2)!.gate).toBe(1)
    expect(seen(-0.3, 0.2, -0.2, -0.2, -0.3)).toMatchObject({ gate: 4, mine: false })
  })
  it('對方漏門或摔倒才超過去的，說的話不一樣', () => {
    const gift = seen(-0.3, -0.4, 4.6)!
    expect(gift).toEqual({ gate: 2, mine: true, gift: true })
    expect(banterOf(gift, 1).me.words).not.toBe(banterOf({ ...gift, gift: false }, 1).me.words)
  })
  it('終點不算超車，由結果說', () => {
    const { mine, theirs } = race(-0.3, -0.2, 0.5)
    expect(lastOvertake(mine, theirs, 2)).toBeNull()
  })
})
