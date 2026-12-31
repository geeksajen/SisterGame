import { describe, expect, it } from 'vitest'
import { Climb, creep, DOWNLOAD, wordOf } from './climbing'

describe('等雪山的進度', () => {
  it('下載很久也不會走過頭，剩下的留給準備雪山', () => {
    const climb = new Climb()
    climb.download(600)
    expect(climb.shown).toBeLessThanOrEqual(DOWNLOAD)
    expect(creep(1, 3)).toBeLessThan(creep(2, 3))
  })
  it('接手時從原本的地方繼續，不會跳回去，準備好就是到站', () => {
    const climb = new Climb()
    climb.download(2)
    const before = climb.shown
    climb.prepare(0)
    expect(climb.shown).toBe(before)
    let last = before
    for (let p = 0.1; p < 1; p += 0.1) {
      climb.prepare(p)
      expect(climb.shown).toBeGreaterThan(last)
      last = climb.shown
    }
    climb.prepare(0.2)
    expect(climb.shown).toBe(last)
    climb.prepare(1)
    expect(climb.shown).toBe(1)
  })
  it('沒有下載遊戲時，走多少就是準備了多少', () => {
    const climb = new Climb()
    climb.prepare(0)
    climb.prepare(0.05)
    climb.prepare(0.4)
    expect(climb.shown).toBeCloseTo(0.4)
  })
  it('說得出現在在做什麼', () => {
    expect([null, 0, 0.6, 0.9].map(wordOf)).toEqual(['正在下載遊戲', '正在鋪雪', '正在種樹', '快到了'])
  })
})
