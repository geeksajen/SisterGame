import { beforeEach, describe, expect, it } from 'vitest'
import type { Action } from './rider'
import { PRESS, Fingers, HOP, PUSH, REACH, TAP, Thumb, TURN, type Pad } from './touch'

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

describe('單手滑', () => {
  let held: Set<Action>, log: string[], thumb: Thumb
  const make = (even = false) => {
    held = new Set()
    log = []
    thumb = new Thumb((a) => { held.add(a); log.push(`按${a}`) }, (a) => { held.delete(a); log.push(`放${a}`) }, even)
  }
  beforeEach(() => make())
  /** 從現在的位置慢慢滑 dx、dy */
  const slide = (dx: number, dy: number) => {
    const { x, y } = thumb.spot!
    for (let i = 1; i <= 40; i++) thumb.move(1, x + (dx * i) / 40, y + (dy * i) / 40)
  }

  it('有視窗開著時，點空白處是收起來，不會跳；從空白處開始滑照樣轉彎，不會收起來', () => {
    thumb.down(1, 200, 300, 0, 'aside')
    expect(thumb.up(1, 100)).toBe('aside')
    expect(log).toEqual([])
    thumb.down(1, 200, 300, 1000, 'aside')
    slide(TURN + 4, 0)
    expect([...held]).toEqual(['right'])
    // 轉彎時，另一根手指點空白處也收起來
    thumb.down(2, 90, 300, 1200, 'aside')
    expect(thumb.up(2, 1300)).toBe('aside')
    expect([...held]).toEqual(['right'])
    expect(thumb.up(1, 1400)).toBeNull()
    expect(held.size).toBe(0)
  })

  it('點暫停鍵是暫停，不會跳；從暫停鍵開始滑照樣轉彎，不會暫停', () => {
    thumb.down(1, 40, 660, 0, 'pause')
    expect(thumb.up(1, 400)).toBe('pause')
    expect(log).toEqual([])
    thumb.down(1, 40, 660, 1000, 'pause')
    slide(TURN + 4, 0)
    expect([...held]).toEqual(['right'])
    expect(thumb.up(1, 1100)).toBeNull()
    expect(held.size).toBe(0)
    // 只是把手指放著，不是要按
    thumb.down(1, 40, 660, 2000, 'pause')
    expect(thumb.up(1, 2000 + PRESS)).toBeNull()
    // 轉彎時，用另一根手指按
    thumb.down(1, 200, 400, 4000)
    thumb.down(2, 40, 660, 4100, 'pause')
    expect(log).not.toContain('按jump')
    expect(thumb.up(2, 4200)).toBe('pause')
  })

  it('停住時拇指放上來繼續滑，放開不會跳，按著就能轉彎', () => {
    thumb.down(1, 200, 400, 0, 'start')
    expect(thumb.up(1, 100)).toBeNull()
    expect(log).toEqual([])
    thumb.down(1, 200, 400, 1000, 'start')
    slide(-TURN - 4, 0)
    expect([...held]).toEqual(['left'])
  })

  it('按在哪裡都一樣，往左右滑就轉彎，離開就放開', () => {
    for (const [x, y] of [[40, 600], [350, 200]]) {
      thumb.down(1, x, y, 0)
      expect(held.size).toBe(0)
      slide(-TURN - 4, 0)
      expect([...held]).toEqual(['left'])
      thumb.up(1, 900)
      expect(held.size).toBe(0)
    }
    expect(log).not.toContain('按jump')
  })

  it('滑得再遠，換邊也只要往回滑一點點', () => {
    thumb.down(1, 200, 600, 0)
    slide(-150, 0)
    slide(40, 0)
    expect([...held]).toEqual(['right'])
  })

  it('往上是加速、往下是煞車，要滑得比轉彎遠', () => {
    thumb.down(1, 200, 600, 0)
    slide(0, -PUSH + 4)
    expect(held.size).toBe(0)
    slide(0, -10)
    expect([...held]).toEqual(['up'])
    slide(0, 100)
    expect([...held]).toEqual(['down'])
  })

  it('拇指左右滑畫出弧線，不會誤觸加速和煞車', () => {
    thumb.down(1, 200, 600, 0)
    for (let i = 0; i < 400; i++) {
      const a = Math.sin(i / 20) * 0.55
      // 拇指根部在下方，指尖離它 110 像素
      thumb.move(1, 200 + Math.sin(a) * 110, 600 + (1 - Math.cos(a)) * 110)
    }
    expect(new Set(log)).toEqual(new Set(['按left', '放left', '按right', '放right']))
  })

  it('拇指根部在手掌的一角，往旁邊滑會斜斜地上下跑，還是只算轉彎', () => {
    // 左手和右手的根部在左下角、右下角；一次動多少像素都一樣
    for (const root of [0, 400]) for (const reach of [30, 45, 60]) for (const steps of [60, 14]) {
      make()
      thumb.down(1, 200, 600, 0)
      for (let i = 1; i <= steps * 10; i++) {
        const x = 200 + Math.sin((i / steps) * Math.PI * 2) * reach
        thumb.move(1, x, 800 - Math.sqrt(200 ** 2 * 2 - (x - root) ** 2))
      }
      expect(new Set(log), `${root} ${reach} ${steps}`).toEqual(new Set(['按left', '放left', '按right', '放right']))
      thumb.up(1, 9000)
    }
  })

  it('轉彎時直直往下拉照樣煞車，方向不會斷；斜斜退回來就放開', () => {
    thumb.down(1, 200, 600, 0)
    slide(40, 30)
    expect([...held]).toEqual(['right'])
    slide(4, PUSH + 6)
    expect([...held].sort()).toEqual(['down', 'right'])
    slide(-40, -40)
    expect([...held]).toEqual(['left'])
  })

  it('慢慢往下拉，手指左右抖也煞得到', () => {
    thumb.down(1, 200, 600, 0)
    for (let i = 1; i <= PUSH + 12; i++) thumb.move(1, 200 + (i % 2), 600 + i)
    expect([...held]).toEqual(['down'])
  })

  it('大致往上推不會歪掉，推上去以後再往旁邊滑，就是邊轉彎邊加速', () => {
    thumb.down(1, 200, 600, 0)
    slide(10, -60)
    expect([...held]).toEqual(['up'])
    slide(40, 0)
    expect([...held].sort()).toEqual(['right', 'up'])
  })

  it('在飯店裡走路，斜著滑就是斜著走', () => {
    make(true)
    thumb.down(1, 200, 600, 0)
    slide(40, -40)
    expect([...held].sort()).toEqual(['right', 'up'])
  })

  it('手指在界線上抖，不會一直換', () => {
    thumb.down(1, 200, 600, 0)
    for (let i = 0; i < 40; i++) thumb.move(1, 200 + TURN + (i % 2 ? 2 : -2), 600)
    expect(log).toEqual(['按right'])
  })

  it('點一下就跳，過一下自己放開', () => {
    thumb.down(1, 200, 600, 1000)
    thumb.move(1, 203, 602)
    thumb.up(1, 1080)
    expect([...held]).toEqual(['jump'])
    thumb.tick(1080 + HOP - 1)
    expect([...held]).toEqual(['jump'])
    thumb.tick(1080 + HOP)
    expect(held.size).toBe(0)
  })

  it('按太久、滑過，或被手機收走，都不算點一下', () => {
    thumb.down(1, 200, 600, 0)
    thumb.up(1, TAP + 1)
    thumb.down(1, 200, 600, 1000)
    slide(TURN + 2, 0)
    slide(-TURN - 2, 0)
    thumb.up(1, 1100)
    thumb.down(1, 200, 600, 2000)
    thumb.cancel(1, 2050)
    expect(log).not.toContain('按jump')
    expect(held.size).toBe(0)
  })

  it('轉彎時另一根手指碰一下就跳，方向不會斷，按多久算多久', () => {
    thumb.down(1, 200, 600, 0)
    slide(-30, 0)
    thumb.down(2, 60, 300, 1000)
    thumb.tick(1900)
    expect([...held].sort()).toEqual(['jump', 'left'])
    thumb.up(2, 2000)
    expect([...held]).toEqual(['left'])
    expect(log).toEqual(['按left', '按jump', '放jump'])
  })

  it('跳起來以後馬上再按住滑，可以做特技', () => {
    thumb.down(1, 200, 600, 0)
    thumb.up(1, 80)
    thumb.down(1, 210, 600, 160)
    slide(0, -50)
    expect([...held].sort()).toEqual(['jump', 'up'])
  })

  it('點一下路牌才算分享，不會跳；從路牌上開始滑還是轉彎', () => {
    thumb.down(1, 150, 700, 0, 'share')
    expect(thumb.up(1, 90)).toBe('share')
    thumb.down(1, 150, 700, 1000, 'share')
    thumb.move(1, 150 + TURN * 3, 700)
    expect([...held]).toEqual(['right'])
    expect(thumb.up(1, 1100)).toBeNull()
    // 轉彎時用另一隻手點也行
    thumb.down(1, 200, 600, 2000)
    thumb.down(2, 150, 700, 2100, 'share')
    expect(thumb.up(2, 2200)).toBe('share')
    expect(log).not.toContain('按jump')
  })

  it('在飯店裡走路，上下和左右一樣近就算', () => {
    make(true)
    thumb.down(1, 200, 600, 0)
    slide(0, TURN + 2)
    expect([...held]).toEqual(['down'])
  })

  it('收起來時全部放開，之後同一根手指再動也不算', () => {
    thumb.down(1, 200, 600, 0)
    slide(-30, -60)
    thumb.down(2, 60, 300, 100)
    thumb.clear()
    expect(held.size).toBe(0)
    thumb.move(1, 300, 600)
    thumb.up(1, 200)
    expect(held.size).toBe(0)
  })
})
