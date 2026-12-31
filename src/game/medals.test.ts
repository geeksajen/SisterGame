import { describe, expect, it } from 'vitest'
import { award, deedsOf, gained, latest, levelOf, MEDALS, outdo, PRIZES, prized, progress, REWARD } from './medals'
import { merge } from './progress'
import { STARTS } from './resorts/starts'
import { SHRINE } from './resorts/finds'
import { balance, parseSave, type SaveData } from './save'
import { GRAVITY, Skater, type Input } from './skater'
import { medalArt } from '../ui/medal-art'

const save = (patch: Partial<SaveData> = {}): SaveData => ({ ...parseSave(null), ...patch })
/** 照引擎的作法把新拿到的存起來 */
const take = (s: SaveData, now = 1) => {
  const { medals } = award(s, now), purses = prized(s.purses, medals)
  return { ...s, medals, purses, coins: balance(purses) }
}
const wonBy = (patch: Partial<SaveData>) => award(save(patch), 1).won.map(({ id, level }) => `${id}${level}`)
const all = (resort: keyof typeof STARTS) => Object.fromEntries(STARTS[resort].map(([id]) => [id, 60]))
const race = (missed: number) => ({ time: 60, missed, splits: [1, 60], marks: 'c' })

describe('徽章', () => {
  it('什麼都還沒做就沒有；每一枚都拿得到', () => {
    expect(wonBy({})).toEqual([])
    const done = save({
      times: { ...all('naeba'), ...all('nekoma'), ...all('rusutsu'), ...all('kiroro') }, finds: [SHRINE.id], races: { 'naeba-gs+gs': race(0) }, streak: { day: 9, count: 30 },
      deeds: { streak: 10, spin: 1, hare: 1, fox: 1, serow: 1, soak: 1, duel: 1 },
    })
    const after = take(done)
    for (const m of MEDALS) expect(levelOf(after, m), m.id).toBe(m.steps.length)
    expect(gained(after)).toBe(MEDALS.reduce((n, m) => n + m.steps.length, 0))
    expect(award(after, 2).won).toEqual([])
  })
  it('以前的成績就補得到，有人潮的紀錄也算', () => {
    expect(wonBy({ times: { [`${STARTS.naeba[0][0]}+people`]: 80 } })).toEqual(['first1'])
    expect(wonBy({ times: Object.fromEntries(Object.values(STARTS).map(([[id]]) => [id, 80])) })).toEqual(['first1', 'tour1'])
    expect(wonBy({ times: all('kiroro') })).toEqual(['first1', 'whole1'])
    expect(wonBy({ races: { 'naeba-gs+gs': race(1) } })).toEqual([])
    expect(wonBy({ races: { 'naeba-gs+gs': race(0) } })).toEqual(['clean1'])
    expect(wonBy({ streak: { day: 9, count: 8 } })).toEqual(['daily2'])
  })
  it('三種動物要遇齊；連續次數剛好到才有', () => {
    expect(wonBy({ deeds: { hare: 1, fox: 1 } })).toEqual([])
    expect(wonBy({ deeds: { hare: 1, fox: 1, serow: 1 } })).toEqual(['animals1'])
    expect(wonBy({ deeds: { streak: 4 } })).toEqual([])
    expect(wonBy({ deeds: { streak: 5 } })).toEqual(['flow1'])
    expect(wonBy({ deeds: { streak: 10 } })).toEqual(['flow1', 'king1'])
  })
  it('一次跳兩級，兩級的金幣都給；天數斷了，徽章還在', () => {
    const { won } = award(save({ streak: { day: 9, count: 7 } }), 1)
    expect(won).toEqual([{ id: 'daily', level: 2, coins: REWARD.white + REWARD.silver }])
    const kept = { ...take(save({ streak: { day: 9, count: 7 } })), streak: { day: 20, count: 1 } }
    expect(kept.coins).toBe(70)
    expect(take(kept).medals.daily[0]).toBe(2)
    expect(progress(kept, MEDALS.find((m) => m.id === 'daily')!)).toEqual({ done: 1, total: 30 })
  })
  it('整座滑遍顯示差最少的那一座', () => {
    const whole = MEDALS.find((m) => m.id === 'whole')!, near = save({ times: { ...all('kiroro'), [STARTS.naeba[0][0]]: 60 } })
    expect(progress(save({ times: Object.fromEntries(STARTS.naeba.slice(0, 5).map(([id]) => [id, 60])) }), whole)).toEqual({ resort: 'naeba', done: 5, total: 11 })
    expect(progress(take(near), whole)).toMatchObject({ resort: 'naeba', done: 1 })
  })
  it('最近拿到的排前面', () => {
    const first = take(save({ deeds: { run: 1 } }), 5), then = take({ ...first, deeds: { run: 1, soak: 1 } }, 9)
    expect(latest(then).map((m) => m.id)).toEqual(['soak', 'first'])
  })
  it('比記著的好才要存', () => {
    expect(outdo({ streak: 5 }, { streak: 4, spin: 0 })).toBeNull()
    expect(outdo({ streak: 5 }, { streak: 6, spin: 1 })).toEqual({ streak: 6, spin: 1 })
    expect(deedsOf({ flow: { streak: 40 }, whirls: 3 })).toEqual({ streak: 10, spin: 1 })
  })
  it('兩台合併：徽章都留著，同一枚的金幣只算一次，先合哪邊、合幾次都一樣', () => {
    const a = take(save({ purse: 'a', purses: { a: [100, 30] }, deeds: { spin: 1, hare: 1, fox: 1 } }), 5), b = take(save({ purse: 'b', purses: { b: [10, 0] }, deeds: { spin: 1, soak: 1, serow: 1 } }), 3)
    expect([a.coins, b.coins]).toEqual([90, 50])
    const both = merge(a, b, 9000), back = merge(b, a, 9000)
    expect(both).toMatchObject({ coins: 120, medals: { spin: [1, 3], soak: [1, 3] }, deeds: { spin: 1, soak: 1, hare: 1, fox: 1, serow: 1 } })
    for (const key of ['coins', 'medals', 'deeds', 'purses'] as const) expect(back[key]).toEqual(both[key])
    expect(merge(both, a, 9000)).toMatchObject({ coins: 120, medals: both.medals })
    // 兩台各遇到幾種動物，合起來才齊
    expect(award(both, 9).won.map((w) => w.id)).toEqual(['animals'])
    expect(take(both, 9).coins).toBe(140)
  })
  it('新版才有的徽章看不懂，已經給的金幣也不會扣', () => {
    const s = save({ medals: { future: [1, 2] }, purses: { [PRIZES]: [500, 0] }, deeds: { spin: 1 } })
    expect(take(s)).toMatchObject({ coins: 500, medals: { future: [1, 2], spin: [1, 1] } })
  })
  it('每一枚、每一級都畫得出來', () => {
    for (const m of MEDALS) for (let level = 0; level <= m.steps.length; level++) expect(medalArt(m.id, level, 'x'), m.id).not.toMatch(/undefined|NaN/)
  })
})

/** 只會往上跳、轉、落地的人 */
class Hopper extends Skater {
  protected get airLeft() { return (this.vy + Math.sqrt(this.vy ** 2 + 2 * GRAVITY * Math.max(0, this.y))) / GRAVITY }
  protected step(dt: number, input: Input) {
    this.readControls(dt, input)
    if (this.airborne) {
      this.fly(dt, input)
      if (this.y <= 0) {
        this.y = 0
        this.touchDown()
      }
    } else this.tryJump(dt, input, 8)
    this.jumpHeld = input.jump
  }
}
describe('轉一圈', () => {
  /** 跳起來按住右鍵幾秒 */
  const hop = (stance: 'regular' | null, seconds: number) => {
    const s = new Hopper('instant'), input = (jump: boolean, steer: number): Input => ({ steer, up: false, down: false, jump, slide: null })
    s.stance = stance
    s.update(0.02, input(true, 0))
    for (let t = 0; s.airborne && t < 4; t += 0.02) s.update(0.02, input(t < 0.3, t > 0.05 && t < 0.05 + seconds ? 1 : 0))
    return s.whirls
  }
  it('轉滿一圈並站穩才算，只轉半圈不算', () => {
    expect([hop('regular', 1.3), hop(null, 1.3)]).toEqual([1, 1])
    expect([hop('regular', 0.85), hop('regular', 0), hop(null, 0.4)]).toEqual([0, 0, 0])
  })
})
