import { describe, expect, it } from 'vitest'
import { GlideIn, PARTS } from './glide-in'

const DT = 1 / 60
/** 推進 seconds 秒，回傳遊戲走了幾秒 */
const wait = (g: GlideIn, seconds: number) => {
  let gone = 0
  for (let i = 0; i < seconds / DT; i++) gone += g.update(DT)
  return gone
}

describe('從分享的連結滑進來', () => {
  it('一開始慢慢滑，畫面上什麼都沒有；放著不管也會變快，東西一樣一樣出現', () => {
    const g = new GlideIn()
    expect(wait(g, 1)).toBeLessThan(0.3)
    expect(g.state).toEqual({ shown: 0, hint: false })
    let last = 0
    for (let i = 0; i < 90; i++) {
      wait(g, 0.1)
      expect(g.state.shown - last).toBeLessThanOrEqual(1)
      expect(g.state.shown).toBeGreaterThanOrEqual(last)
      last = g.state.shown
    }
    expect(last).toBe(PARTS)
    expect(wait(g, 1)).toBeCloseTo(1, 1)
  })
  it('一直沒碰才提示，碰了就收起來；沒碰過就不算結束', () => {
    const g = new GlideIn()
    wait(g, 20)
    expect(g.state.hint).toBe(true)
    expect(g.done).toBe(false)
    g.touch()
    expect(g.state.hint).toBe(false)
    wait(g, 0.1)
    expect(g.done).toBe(true)
  })
  it('一碰就恢復正常的速度，從頭到尾都不提示', () => {
    const g = new GlideIn()
    wait(g, 1)
    g.touch()
    wait(g, 1.5)
    expect(g.state.shown).toBeGreaterThan(0)
    expect(wait(g, 1)).toBeGreaterThan(0.95)
    wait(g, 3)
    expect(g.state).toEqual({ shown: PARTS, hint: false })
    expect(g.done).toBe(true)
  })
  it('用滑鼠點沒有用，馬上提示按鍵', () => {
    const g = new GlideIn()
    wait(g, 1)
    g.touch(false)
    expect(g.state.hint).toBe(true)
    g.touch()
    expect(g.state.hint).toBe(false)
  })
})
