import { Ghost, LEAP, type Route, type Trace } from './ghost'
import type { Entry, Resort, Run, Start } from './resort'
import { clamp, damp, lerp } from './terrain'

/**
 * 一起滑：朋友照錄好的路線滑，但是會等玩家，也會跟上來，不比快慢。
 * 差得不多時照朋友自己的速度滑；愈離愈遠，才愈跟著玩家的速度。
 */

/** 最喜歡在玩家前面幾公尺：看得到，也不會擋住 */
export const AHEAD = 7
/** 和 AHEAD 差幾公尺以內照自己的速度；再多差幾公尺就完全配合玩家 */
const EASY = 3
const TIED = 9
/** 每差一公尺，每秒快或慢幾公尺 */
const PULL = 0.35
/** 最多用幾倍的速度播；朋友當時停著或很慢的地方可以跳得更快，不然會在同一個地方站很久 */
const HASTE = 4
const SKIP = 12
const SLOW = 1.5
/** 離路線這麼遠就是去滑別的地方了，朋友照自己的速度滑到底；回到這麼近才又一起滑 */
const LOST = 45
const FOUND = 25
/** 平常在路線上往前、往後找多遠（公尺）；之字形的路線才不會認錯段 */
const FORWARD = 90
const BACK = 40
/** 滑在玩家旁邊幾公尺：在正前方會被玩家自己的背影擋住，所以愈前面要偏愈多。離得比 NEARBY 遠就慢慢回到原本的路線上 */
const ASIDE = 2.6
const WIDER = 0.28
const WIDEST = 6.5
const NEARBY = 24
/** 小甯帶路時要黏得緊一點，差一點點就配合玩家 */
const GUIDE = { ahead: 9, easy: 1, tied: 3, swap: 5, aside: 2.2, wider: 0.1 }
const FRIEND = { ahead: AHEAD, easy: EASY, tied: TIED, swap: 1, aside: ASIDE, wider: WIDER }
/** 在半路結束的，快到最後一點時每秒減多少速度；剩不到 HOME 公尺就是到了 */
const BRAKE = 7
const HOME = 1.5
/** 剩這麼多公尺就先滑到更前面去，玩家過來時才看得到他停在那裡揮手 */
const LAST = 140
const EARLY = 40
/** 速度不到這麼快，就是停下來等 */
const RESTING = 0.6

export interface Mate { x: number; z: number; heading: number; speed: number }

export class Company {
  /** 朋友現在的樣子，位置已經包含讓開的距離 */
  readonly now: Trace
  /** 在玩家前面幾公尺，照路線算；負的是在後面 */
  lead: number
  /** 玩家去滑別的地方了 */
  apart = false
  /** 停下來等，會轉過來看玩家 */
  waiting = false
  private readonly ghost: Ghost
  private readonly route: Route
  /** 從頭到每一點滑了幾公尺 */
  private readonly reach: number[] = [0]
  private clock = 0
  private rate = 1
  private aside = 0
  private begun = false
  /** 在玩家的哪一邊：1 右、-1 左 */
  private side = 1
  /** 玩家在路線上的第幾公尺 */
  private along = 0
  /** 路線在半路就結束：要停在最後一點，不能照原本的速度衝過頭，不然會進到樹裡 */
  private readonly halts: boolean
  /** 怎麼陪著玩家；swap 是玩家靠過來多少公尺才換到另一邊 */
  private readonly grip: typeof GUIDE

  /** guides 是小甯在帶路，會一直待在玩家左前方幾公尺 */
  constructor(route: Route, halts = false, guides = false) {
    this.route = route
    this.grip = guides ? GUIDE : FRIEND
    this.lead = this.grip.ahead
    if (guides) this.side = -1
    this.halts = halts
    this.ghost = new Ghost(route)
    for (let i = 1; i < route.x.length; i++) {
      const step = Math.hypot(route.x[i] - route.x[i - 1], route.z[i] - route.z[i - 1])
      // 被帶回滑道的那一下不是滑過去的
      this.reach.push(this.reach[i - 1] + (step > LEAP * route.gap ? 0 : step))
    }
    // 一開始就站在玩家前面一點，才看得到
    const at = this.reach.findIndex((r) => r >= this.grip.ahead)
    this.clock = Math.max(0, at) * route.gap
    this.now = { ...this.ghost.seek(this.clock) }
  }

  /** 帶到終點了 */
  get done() { return this.ghost.now.still || (this.halts && this.left < HOME) }
  /** 只帶到半路，停在那裡揮手，讓朋友自己滑下去 */
  get waving() { return this.halts && this.done }
  /** 離路線的最後一點還有幾公尺 */
  private get left() { return this.reach[this.reach.length - 1] - this.far }
  private get far() {
    const u = clamp(this.clock / this.route.gap, 0, this.reach.length - 1), i = Math.min(Math.floor(u), this.reach.length - 2)
    return lerp(this.reach[i], this.reach[i + 1], u - i)
  }

  /** 玩家在路線上的哪裡：from 到 to 公尺之間最近的地方。 */
  private nearest({ x, z }: Mate, from: number, to: number) {
    const { route, reach } = this
    let best = { gap: Infinity, along: this.along }
    for (let i = 1; i < reach.length; i++) {
      if (reach[i] < from) continue
      if (reach[i - 1] > to) break
      const ax = route.x[i - 1], az = route.z[i - 1], dx = route.x[i] - ax, dz = route.z[i] - az, long = dx * dx + dz * dz
      const t = reach[i] === reach[i - 1] || !long ? 0 : clamp(((x - ax) * dx + (z - az) * dz) / long, 0, 1)
      const gap = Math.hypot(x - ax - dx * t, z - az - dz * t)
      if (gap < best.gap) best = { gap, along: lerp(reach[i - 1], reach[i], t) }
    }
    return best
  }

  /** 前進 dt 秒。free 是那個位置站不站得下，讓開時才不會進到樹裡。 */
  update(dt: number, me: Mate, free: (x: number, z: number) => boolean = () => true) {
    const { now, ghost } = this
    let here = this.apart ? null : this.nearest(me, this.along - BACK, this.along + FORWARD)
    if (!here || here.gap > LOST) here = this.nearest(me, 0, Infinity)
    this.apart = here.gap > (this.apart ? FOUND : LOST)
    if (!this.apart) this.along = here.along
    const own = ghost.now.speed
    this.lead = this.far - this.along
    let rate = 1
    if (!this.apart) {
      const off = this.lead - this.grip.ahead - (this.halts ? EARLY * clamp(1.5 - (1.5 * this.left) / LAST, 0, 1) : 0), wish = Math.max(0, me.speed - off * PULL), part = clamp((Math.abs(off) - this.grip.easy) / this.grip.tied, 0, 1)
      rate = lerp(1, clamp(wish / Math.max(own, 0.5), 0, own < SLOW ? SKIP : HASTE), part)
    }
    this.rate = damp(this.rate, rate, 4, dt)
    // 飛在空中時不能停住
    if (ghost.now.lift > 0.25) this.rate = Math.max(this.rate, 0.85)
    if (this.halts) this.rate = Math.min(this.rate, this.left < HOME ? 0 : Math.sqrt(2 * BRAKE * this.left) / Math.max(own, 0.5))
    if (this.rate < 0.02) this.rate = 0
    this.clock += dt * this.rate

    const { x, z, heading, speed, bite, lift, still } = ghost.seek(this.clock), cos = Math.cos(heading), sin = Math.sin(heading)
    // 留在玩家旁邊；玩家靠過來就往外讓，穿到另一邊去了才換邊
    const along = (me.x - x) * sin - (me.z - z) * cos, across = (me.x - x) * cos + (me.z - z) * sin
    if (across * this.side > this.grip.swap) this.side = -this.side
    const close = clamp(1.5 - Math.abs(along) / NEARBY, 0, 1) * clamp(1 - (Math.abs(across) - WIDEST) / 4, 0, 1)
    const wide = this.side * Math.min(WIDEST, this.grip.aside + Math.max(0, -along) * this.grip.wider) * close
    // 站不下就靠近一點，再不行就留在路線上
    const want = lift > 0.25 ? this.aside : [wide, wide / 2, 0].find((w) => !w || free(x + cos * w, z + sin * w)) ?? 0
    // 一開始就站在旁邊，不是從玩家背後冒出來
    this.aside = this.begun ? damp(this.aside, want, 2.5, dt) : want
    this.begun = true
    now.x = x + cos * this.aside
    now.z = z + sin * this.aside
    now.heading = heading
    now.lift = lift
    now.speed = speed * this.rate
    now.bite = bite * this.rate * this.rate
    now.still = still
    this.waiting = lift < 0.25 && now.speed < RESTING
    return now
  }
}

/** 朋友這一趟是從哪裡出發的，打開連結的人要站在同一個地方。start 是朋友那一趟的起點；已經沒有那條雪道了是 null。 */
export function entryOf(route: Route, start: Start, place: Resort): Entry | null {
  const x = route.x[0], z = route.z[0]
  /** 前面這一段離中線平均多遠，看得出是哪一條 */
  const few = Math.min(route.x.length, Math.ceil(12 / route.gap)), off = (gapAt: (x: number, z: number) => number) => {
    let sum = 0
    for (let i = 0; i < few; i++) sum += gapAt(route.x[i], route.z[i])
    return sum / few
  }
  const fromRun = (run: Run) => off((px, pz) => {
    const grove = place.groveAt(px, pz)
    if (grove?.grove === run) return 0
    const n = place.near(px, pz).find((it) => it.run === run)
    return n ? Math.max(0, n.gap - n.width) + n.gap / 100 : LOST
  })
  // 從車站出發的，和從半路開始的，都看誰比較像；差不多時當作從車站
  const from: { entry: Entry; off: number }[] = place.waysFrom(start).filter((way) => {
    const p = place.pointOn(way.run, way.along)
    return Math.hypot(p.x - x, p.z - z) < LOST
  }).map((way) => ({ entry: { start, way, midway: false }, off: fromRun(way.run) - 1 }))
  const grove = place.groveAt(x, z), onto: { run: Run; along: number }[] = place.near(x, z).filter((n) => n.gap < n.width + 5)
  if (grove) onto.push({ run: grove.grove, along: grove.along })
  for (const { run, along } of onto) {
    // standAt 會往前站 8 公尺
    const at = Math.max(0, along - 8)
    from.push({ entry: { start, way: { run, along: at, heading: place.pointOn(run, at).heading }, midway: true }, off: fromRun(run) })
  }
  return from.length ? from.reduce((a, b) => (b.off < a.off ? b : a)).entry : null
}
