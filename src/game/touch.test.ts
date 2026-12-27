import { beforeEach, describe, expect, it } from 'vitest'
import type { Action } from './rider'
import { Fingers, REACH, type Pad } from './touch'

/** 和直拿手機時的排法一樣：左手 ← →，右手由上到下是 ↑、跳、↓ */
const pad = (action: Action, hand: Pad['hand'], left: number, top: number, width: number, height: number): Pad => ({ action, hand, left, top, right: left + width, bottom: top + height })
const PADS = [
  pad('left', 'left', 12, 540, 90, 108), pad('right', 'left', 108, 540, 90, 108),
  pad('up', 'right', 284, 430, 92, 58), pad('jump', 'right', 284, 494, 92, 92), pad('down', 'right', 284, 592, 92, 58),
]
const middle = (action: Action) => {
  const p = PADS.find((x) => x.action === action)!
  return [(p.left + p.right) / 2, (p.top + p.bottom) / 2] as const
}

describe('手指按著哪個按鈕', () => {
  let held: Set<Action>, log: string[], fingers: Fingers
  beforeEach(() => {
    held = new Set()
    log = []
    fingers = new Fingers((a) => { held.add(a); log.push(`按${a}`) }, (a) => { held.delete(a); log.push(`放${a}`) })
  })
  const down = (id: number, x: number, y: number) => fingers.down(id, x, y, PADS)
  const move = (id: number, x: number, y: number) => fingers.move(id, x, y, PADS)
  /** 從一個地方慢慢滑到另一個地方 */
  const slide = (id: number, [x0, y0]: readonly [number, number], [x1, y1]: readonly [number, number]) => {
    for (let i = 1; i <= 30; i++) move(id, x0 + ((x1 - x0) * i) / 30, y0 + ((y1 - y0) * i) / 30)
  }

  it('按下去就算，離開螢幕就放開', () => {
    for (const { action } of PADS) {
      down(1, ...middle(action))
      expect([...held]).toEqual([action])
      fingers.up(1)
      expect(held.size).toBe(0)
    }
  })

  it('沒對準也算最近的那個，太遠就不算', () => {
    down(1, 12, 540 - REACH + 1)
    expect([...held]).toEqual(['left'])
    fingers.up(1)
    down(1, 12, 540 - REACH - 1)
    down(2, 195, 300)
    expect(held.size).toBe(0)
  })

  it('不用離開螢幕，滑過去就換成另一個按鈕', () => {
    down(1, ...middle('left'))
    slide(1, middle('left'), middle('right'))
    expect([...held]).toEqual(['right'])
    slide(1, middle('right'), middle('left'))
    expect(log).toEqual(['按left', '放left', '按right', '放right', '按left'])
  })

  it('跳起來以後往上滑，就換成 ↑，前空翻不用換手指', () => {
    down(1, ...middle('jump'))
    slide(1, middle('jump'), middle('up'))
    expect(log).toEqual(['按jump', '放jump', '按up'])
  })

  it('手指停在兩個按鈕中間，不會一直換來換去', () => {
    down(1, ...middle('left'))
    for (let i = 0; i < 40; i++) move(1, i % 2 ? 103 : 107, 600)
    expect(log).toEqual(['按left'])
  })

  it('按著的時候手指滑出去，還是算按著，不會換到另一隻手的按鈕', () => {
    down(1, ...middle('right'))
    slide(1, middle('right'), [150, 200])
    slide(1, [150, 200], middle('jump'))
    expect([...held]).toEqual(['right'])
  })

  it('落在空地上的手指，滑進按鈕才算', () => {
    down(1, 200, 300)
    move(1, 330, 420)
    expect(held.size).toBe(0)
    move(1, 330, 440)
    expect([...held]).toEqual(['up'])
  })

  it('兩隻手可以一起按', () => {
    down(1, ...middle('left'))
    down(2, ...middle('jump'))
    expect([...held].sort()).toEqual(['jump', 'left'])
    fingers.up(1)
    expect([...held]).toEqual(['jump'])
  })

  it('兩根手指按著同一個，全部離開才放開', () => {
    down(1, ...middle('up'))
    down(2, ...middle('up'))
    fingers.up(1)
    expect(log).toEqual(['按up'])
    fingers.up(2)
    expect(log).toEqual(['按up', '放up'])
  })

  it('按鈕收起來時全部放開，之後同一根手指再動也不算', () => {
    down(1, ...middle('left'))
    down(2, ...middle('down'))
    fingers.clear()
    expect(held.size).toBe(0)
    move(1, ...middle('right'))
    fingers.up(1)
    expect(held.size).toBe(0)
  })
})
