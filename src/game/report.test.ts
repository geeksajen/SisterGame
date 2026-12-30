import { describe, expect, it } from 'vitest'
import type { End } from './duel'
import { feat, storyOf } from './report'

const GATES = 20
/** 贏的人每一段 3 秒；另一個人每一段比他慢幾秒，沒寫的照最後一個。 */
const duel = (...behind: number[]) => {
  const at = (i: number) => behind[Math.min(i, behind.length - 1)], length = GATES + 1
  const end = (splits: number[], missed = 0): End => ({ time: splits.at(-1)!, missed, splits, marks: 'c'.repeat(GATES) })
  return [end(Array.from({ length }, (_, i) => 3 * (i + 1))), end(Array.from({ length }, (_, i) => 3 * (i + 1) + at(i)))] as const
}
const title = ([a, b]: readonly [End, End], heat = 1) => storyOf(a, b, heat).title.join('')
/** 前面 n 段照 before，之後照 after */
const until = (n: number, before: number, after: number) => duel(...Array<number>(n).fill(before), after)

describe('戰報', () => {
  it('兩支手機的標題、姿勢和話都一樣', () => {
    for (let heat = 1; heat < 8; heat++) for (const [a, b] of [duel(0.08), until(18, -0.5, 1), duel(9), duel(0)]) expect(storyOf(a, b, heat)).toEqual(storyOf(b, a, heat))
  })
  it('照著比賽的過程下標題', () => {
    expect(title(duel(0.08))).toBe('一根頭髮的距離')
    expect(storyOf(...until(17, -0.5, 1), 1)).toMatchObject({ title: ['終點前', '大逆轉'], why: '最後 3 門超車' })
    expect(storyOf(...until(20, -0.5, 1), 1).why).toBe('最後一段超車')
    expect(storyOf(...until(8, -0.5, 1), 1)).toMatchObject({ title: ['後來居上', '不回頭'], why: '第 9 門超車' })
    expect(title(duel(1))).toBe('只看得到背影')
    expect(title(duel(8))).toBe('早就在終點等了')
    expect(storyOf(...duel(1, -1, 1, -1, 1), 1).why).toBe('超車 4 次')
  })
  it('本來比較快，因為 MISS 才輸', () => {
    const [a, b] = until(12, -1, 4)
    expect(storyOf(a, { ...b, missed: 1 }, 1)).toMatchObject({ title: ['親手送出', '的勝利'], why: 'MISS 1 門' })
    // 沒有 MISS 也會輸的不算
    expect(storyOf(a, { ...duel(8)[1], missed: 1 }, 1).title[0]).not.toBe('親手送出')
  })
  it('平手沒有人出糗，輸的人每一場的糗樣不一樣', () => {
    expect(storyOf(...duel(0), 1)).toMatchObject({ sulk: null, why: '一樣快' })
    expect(new Set([1, 2, 3].map((heat) => storyOf(...duel(1), heat).sulk)).size).toBe(3)
  })
})

describe('自己練習的標題', () => {
  const run = { marks: 'ccsc', missed: 0, falls: 0, before: false, isBest: true }
  it('先說新紀錄，再說摔倒、漏門，最後才是滑得多乾淨', () => {
    expect(feat({ ...run, before: true, falls: 1 })).toBe('新紀錄！')
    expect(feat({ ...run, falls: 2, missed: 1 })).toBe('摔了 2 次還是到了')
    expect(feat({ ...run, marks: 'cmsc', missed: 1 })).toBe('MISS 1 門')
    expect(feat(run)).toBe('一門都沒漏')
    expect(feat({ ...run, marks: 'cccc' })).toBe('每一門都乾淨')
  })
  it('第一次滑沒有舊成績可以比，不叫新紀錄', () => expect(feat({ ...run, before: false })).not.toBe('新紀錄！'))
})
