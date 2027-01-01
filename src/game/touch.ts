import type { Action } from './rider'

/** 用手指玩：手指在螢幕上的位置，算成按著哪些動作。只算位置，不碰畫面。Fingers 是按鈕，Thumb 是單手滑。 */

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

  /** 回傳 false 代表按在空白的地方。 */
  down(id: number, x: number, y: number, pads: readonly Pad[]) {
    const pad = this.nearest(x, y, pads, REACH)
    this.on.set(id, null)
    this.put(id, pad)
    return !!pad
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

/** 單手滑：從中心往左右滑這麼遠就轉彎（像素） */
export const TURN = 12
/** 往上下要滑得更遠才算加速、煞車；拇指左右滑時會畫弧線，太近會誤觸 */
export const PUSH = 34
/** 手指離中心最遠這麼多，再遠中心就跟著走，所以換邊只要往回滑一點點 */
const LEAD = { side: 26, up: 46 }
/** 推得愈高，左右也要偏得愈多才算，直直往上推才不會歪掉 */
const SLANT = 0.2
/** 手指每移動這麼遠，才看一次是往旁邊還是往上下；一次只動一兩個像素時看不準 */
const STRIDE = 8
/** 碰到螢幕後這麼快就離開，而且沒有滑動，就是點一下（毫秒） */
export const TAP = 250
/** 按暫停鍵可以慢一點，但停在上面更久就當成只是把手指放著（毫秒） */
export const PRESS = 700
/** 點一下算按住跳躍多久（毫秒），大約是跳得最高的按法 */
export const HOP = 240

const pull = (centre: number, at: number, lead: number) => Math.min(at + lead, Math.max(at - lead, centre))
/** 往哪一邊：0 是中間。已經在某一邊時，要退回一半才算離開，手抖才不會一直換。 */
const side = (offset: number, need: number, now: number) => (Math.abs(offset) > need ? Math.sign(offset) : offset * now > need / 2 ? now : 0)

/**
 * 直拿手機的單手玩法：手指按在哪裡，哪裡就是中心。往左右滑是轉彎，往上下滑是加速和煞車，點一下是跳。
 * 拇指繞著手掌的一角轉，往旁邊滑時指尖會跟著上下跑，所以斜著滑只算轉彎，要比 45 度陡才算上下。
 * 已經有一根手指按著時，另一根手指碰到螢幕就跳，按多久算多久。
 * 時間由外面傳進來（毫秒），tick 要一直呼叫，點一下的跳才會放開。
 */
/** 手指按在哪裡：平常的地方、暫停鍵上、分享的路牌上、停住時放上來準備繼續滑，或有視窗開著時的空白處。只有平常的地方點一下會跳。 */
export type Spot = 'open' | 'pause' | 'map' | 'share' | 'aside'
/** 點一下就有用的地方 */
type Target = 'pause' | 'map' | 'share' | 'aside'
const isTarget = (on: Spot): on is Target => on === 'pause' || on === 'map' || on === 'share' || on === 'aside'

export class Thumb {
  /** 正在控制方向的手指：中心和手指的位置；沒有就是 null */
  spot: { cx: number; cy: number; x: number; y: number } | null = null
  /** 控制方向的手指在哪裡，每次重新按下 id 都不同；空中轉幾度看這個 */
  get slide() { return this.lead && this.spot ? { x: this.spot.x, id: this.lead.since } : null }
  /** 手指正按著哪個點一下就有用的地方，還沒滑開；那裡要看起來按下去了 */
  get held(): Target | null { return this.other?.on ?? (this.lead && !this.lead.slid && isTarget(this.lead.on) ? this.lead.on : null) }
  private lead: { id: number; x: number; y: number; since: number; slid: boolean; on: Spot } | null = null
  private steer = 0
  private push = 0
  /** 上次看方向時，手指在哪裡 */
  private from = { x: 0, y: 0 }
  private readonly others = new Set<number>()
  /** 轉彎時，另一根手指按著暫停鍵、路牌，或視窗旁邊的空白處 */
  private other: { id: number; on: Target } | null = null
  private hopEnd = 0
  private jumping = false
  private readonly press: (action: Action) => void
  private readonly lift: (action: Action) => void
  /** 在飯店裡走路，上下和左右一樣近就算 */
  private readonly even: boolean

  constructor(press: (action: Action) => void, lift: (action: Action) => void, even = false) {
    this.press = press
    this.lift = lift
    this.even = even
  }

  down(id: number, x: number, y: number, now: number, on: Spot = 'open') {
    if (this.lead) {
      if (isTarget(on)) {
        this.other = { id, on }
        return
      }
      this.others.add(id)
      this.jump()
      return
    }
    this.lead = { id, x, y, since: now, slid: false, on }
    this.spot = { cx: x, cy: y, x, y }
    this.from = { x, y }
  }
  move(id: number, x: number, y: number) {
    const { lead, spot } = this
    if (!lead || !spot || lead.id !== id) return
    if (Math.hypot(x - lead.x, y - lead.y) > TURN) lead.slid = true
    if (!this.even) this.ignoreSwing(spot, x, y)
    Object.assign(spot, { x, y, cx: pull(spot.cx, x, LEAD.side), cy: pull(spot.cy, y, LEAD.up) })
    const dx = x - spot.cx, dy = y - spot.cy
    this.aim(side(dx, this.even ? TURN : TURN + Math.abs(dy) * SLANT, this.steer), side(dy, this.even ? TURN : PUSH, this.push))
  }
  /** 回傳點了暫停鍵（pause）、小地圖（map）、路牌（share）還是視窗旁邊的空白處（aside），其他都是 null。從那裡開始滑的不算，照樣是轉彎。 */
  up(id: number, now: number): Target | null {
    if (this.other?.id === id) {
      const { on } = this.other
      this.other = null
      return on
    }
    if (this.others.delete(id)) this.tick(now)
    if (this.lead?.id !== id) return null
    const { since, slid, on } = this.lead
    this.drop()
    if (isTarget(on)) return !slid && now - since < PRESS ? on : null
    if (slid || now - since > TAP) return null
    this.hopEnd = now + HOP
    this.jump()
    return null
  }
  /** 手機把這次觸控收走了，例如往上滑回主畫面，不算點一下。 */
  cancel(id: number, now: number) {
    if (this.other?.id === id) this.other = null
    if (this.others.delete(id)) this.tick(now)
    if (this.lead?.id === id) this.drop()
  }
  tick(now: number) {
    if (!this.jumping || this.others.size || now < this.hopEnd) return
    this.jumping = false
    this.lift('jump')
  }
  /** 要收起來了，全部放開。 */
  clear() {
    this.others.clear()
    this.other = null
    this.drop()
    this.tick(Infinity)
  }

  /** 往旁邊滑時順便帶到的上下，讓中心跟著走，就不會算成加速或煞車。往中心退回來的都算，才放得開。 */
  private ignoreSwing(spot: { cy: number }, x: number, y: number) {
    const { from } = this, mx = Math.abs(x - from.x), my = y - from.y, before = from.y - spot.cy
    if (Math.hypot(mx, my) < STRIDE) return
    const back = before * my < 0 ? Math.min(Math.abs(my), Math.abs(before)) : 0, out = Math.abs(my) - back
    if (out > 0) spot.cy += Math.sign(my) * Math.min(out, (mx * out) / Math.abs(my))
    this.from = { x, y }
  }
  private drop() {
    this.lead = this.spot = null
    this.aim(0, 0)
  }
  private jump() {
    if (this.jumping) return
    this.jumping = true
    this.press('jump')
  }
  private aim(steer: number, push: number) {
    const turn = (n: number): Action => (n < 0 ? 'left' : 'right'), pace = (n: number): Action => (n < 0 ? 'up' : 'down')
    const before = [this.steer, this.push]
    this.steer = steer
    this.push = push
    for (const [was, is, name] of [[before[0], steer, turn], [before[1], push, pace]] as const) {
      if (was === is) continue
      if (was) this.lift(name(was))
      if (is) this.press(name(is))
    }
  }
}
