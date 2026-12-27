import type { Action } from './rider'

/** 用手指玩：每根手指算按著哪個按鈕。只算位置，不碰畫面。 */

/** 螢幕上的一個按鈕：哪隻手按，以及它在畫面上的範圍（像素）。 */
export interface Pad { action: Action; hand: 'left' | 'right'; left: number; top: number; right: number; bottom: number }

/** 手指落在按鈕外面這麼近，還是算按到（像素） */
export const REACH = 40
/** 已經按著一個按鈕時，要往隔壁多過去這麼多才換；手指停在兩個按鈕中間才不會一直跳 */
const STICK = 8

/** 手指離按鈕的邊緣多遠，在裡面是 0。 */
const away = (p: Pad, x: number, y: number) => Math.hypot(Math.max(p.left - x, 0, x - p.right), Math.max(p.top - y, 0, y - p.bottom))

/**
 * 玩的人看著雪山，不看按鈕，所以按歪一點也算：
 * 手指落在附近就算最近的那個；之後滑到同一隻手的哪個按鈕，就換成那個，滑出去也還是最近的那個，直到離開螢幕。
 */
export class Fingers {
  private readonly on = new Map<number, Pad | null>()
  private readonly press: (action: Action) => void
  private readonly lift: (action: Action) => void

  constructor(press: (action: Action) => void, lift: (action: Action) => void) {
    this.press = press
    this.lift = lift
  }

  down(id: number, x: number, y: number, pads: readonly Pad[]) {
    this.on.set(id, null)
    this.put(id, this.nearest(x, y, pads, REACH))
  }
  move(id: number, x: number, y: number, pads: readonly Pad[]) {
    const now = this.on.get(id)
    if (now === undefined) return
    // 落在空地上的手指，要真的滑進按鈕才算
    this.put(id, now ? this.nearest(x, y, pads.filter((p) => p.hand === now.hand), Infinity, now.action) : this.nearest(x, y, pads, 0))
  }
  up(id: number) {
    this.put(id, null)
    this.on.delete(id)
  }
  /** 按鈕要收起來了，全部放開。 */
  clear() { for (const id of [...this.on.keys()]) this.up(id) }

  private nearest(x: number, y: number, pads: readonly Pad[], within: number, now?: Action) {
    let best: Pad | null = null, least = Infinity
    for (const p of pads) {
      const gap = away(p, x, y), cost = gap - (p.action === now ? STICK : 0)
      if (gap > within || cost >= least) continue
      best = p
      least = cost
    }
    return best
  }
  private put(id: number, pad: Pad | null) {
    const before = this.on.get(id)?.action, held = pad && this.holding(pad.action)
    this.on.set(id, pad)
    if (before === pad?.action) return
    // 兩根手指按著同一個時，全部離開才算放開
    if (before && !this.holding(before)) this.lift(before)
    if (pad && !held) this.press(pad.action)
  }
  private holding(action: Action) { return [...this.on.values()].some((p) => p?.action === action) }
}
