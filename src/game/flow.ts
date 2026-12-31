import { clamp } from './terrain'

/**
 * 轉彎的節奏和落地的好壞，每種玩法共用（Skater 裡用）。
 * 節奏：一個彎壓夠了、還沒拖太久就換邊，雪板會把人往前彈出去；連得愈多彈得愈多，太早、太晚或打滑就沒有。
 */
export interface FlowTuning {
  /** 壓多久以後換邊才有、最好、開始變差、完全沒有（秒） */
  from: number; best: number; late: number; over: number
  /** 一個漂亮的彎快多少（公尺／秒）；連續時每一彎多幾成，最多算幾彎 */
  kick: number; build: number; most: number
}
export interface LandingTuning {
  /** 板頭偏多少以內算對準、偏多少算歪了（弧度） */
  straight: number; crooked: number
  /** 雪面多陡就接得順、多平就很重 */
  steep: number; flat: number
  /** 漂亮落地最多快多少（公尺／秒）；重重落地剩幾成速度、頓多久（秒） */
  gain: number; keep: number; stall: number
}

/** 放鬆、雪崩山路和競速。競速推得輕，每塊雪板才會各有擅長。雪崩山路本來就快很多、速度也收得快，所以要推得重一點 */
export const EASY: FlowTuning = { from: 0.3, best: 0.5, late: 1.05, over: 1.6, kick: 0.75, build: 0.12, most: 5 }
export const ROAD: FlowTuning = { ...EASY, kick: 1.6 }
export const RACE: FlowTuning = { from: 0.35, best: 0.6, late: 1.4, over: 2.1, kick: 0.45, build: 0.12, most: 5 }
export const LANDING: LandingTuning = { straight: 0.3, crooked: 0.75, steep: 0.13, flat: 0.03, gain: 3.2, keep: 0.8, stall: 0.45 }

/** 比這慢就沒有節奏可言（公尺／秒） */
export const LIVELY = 7
/** 競速剛彈出去時，刃壓得快幾倍 */
export const SNAPPY = 1.3
/** 換邊時中間最多可以放開多久（秒） */
const GAP = 0.3
/** 打滑超過這麼久（秒），這個彎就不算乾淨 */
const DIRTY = 0.22
/** 至少轉過這麼多才算一個彎（弧度） */
const SWUNG = 0.14
/** 這麼久沒有下一拍就重新算（秒），在空中不算 */
const LINGER = 2.4
/** 往前彈的力道分散在多久 */
const SPREAD = 7

/** 連續幾次升一級 */
const TIERS = [2, 3, 5, 7, 10]
/** 連續次數是第幾級 0..5，沒有連起來是 0 */
export const tier = (streak: number) => TIERS.filter((from) => streak >= from).length

export class Flow {
  /** 正在往哪邊轉、壓了多久、轉了多少、打滑多久、放開多久 */
  way = 0
  held = 0
  private swung = 0
  private dirty = 0
  private idle = 0
  /** 連續幾個漂亮的彎 */
  streak = 0
  /** 上一拍之後在雪面上過了多久（秒） */
  private quiet = 0
  /** 上一拍是不是落地 */
  landed = false
  /** 還沒推出去的速度 */
  private store = 0
  /** 剛彈出去多久內，下一邊壓得比較快（秒） */
  snap = 0

  /** 推進一步，回傳這一步加多少速度；換邊換得漂亮時 hit 是這個彎多好 0..1。 */
  step(dt: number, steer: number, turned: number, skidding: boolean, live: boolean, t: FlowTuning): { push: number; hit: number } {
    this.snap = Math.max(0, this.snap - dt)
    if (!live) {
      this.rest()
      this.streak = 0
      return { push: this.release(dt), hit: 0 }
    }
    if (this.streak && (this.quiet += dt) > LINGER) this.streak = 0
    const want = Math.abs(steer) > 0.25 ? Math.sign(steer) : 0
    let hit = 0
    if (want && want !== this.way) {
      const q = this.way ? this.quality(t) : 0
      if (this.way && q > 0.25) {
        this.streak++
        this.quiet = 0
        this.landed = false
        this.store += t.kick * q * (1 + t.build * Math.min(this.streak - 1, t.most))
        this.snap = 0.3
        hit = q
      } else if (this.way) this.streak = 0
      this.rest()
      this.way = want
    }
    if (want) {
      this.held += dt
      this.idle = 0
      this.swung += turned * want
      if (skidding) this.dirty += dt
    } else if (this.way && (this.idle += dt) > GAP) {
      this.rest()
    }
    return { push: this.release(dt), hit }
  }
  /**
   * 漂亮落地也算一拍，回傳往前衝要乘幾倍。
   * 連著兩次都是落地時，要做動作才算，才不會原地一直跳就愈來愈快。
   */
  land(trick: boolean, t: FlowTuning) {
    if (!this.landed || trick) this.streak++
    this.landed = true
    this.quiet = 0
    this.rest()
    return 1 + t.build * Math.min(this.streak - 1, t.most)
  }
  /** 小小一跳：不算一拍，但也不打斷 */
  touch() { this.rest() }
  private release(dt: number) {
    const push = this.store * (1 - Math.exp(-SPREAD * dt))
    this.store -= push
    return push
  }
  private rest() { this.way = this.held = this.swung = this.dirty = this.idle = 0 }

  /** 現在換邊的話有多好 0..1 */
  quality({ from, best, late, over }: FlowTuning) {
    if (this.swung < SWUNG || this.dirty > DIRTY) return 0
    return Math.min(clamp((this.held - from) / (best - from), 0, 1), clamp((over - this.held) / (over - late), 0, 1))
  }
  /** 摔倒或重重落地：重新開始 */
  drop() {
    this.rest()
    this.streak = this.store = 0
  }
}

export type Verdict = 'sweet' | 'plain' | 'crooked' | 'flat'
/** 飛不到這麼久的不評（秒） */
const BRIEF = 0.4
/** 落地好不好。slant 板頭偏多少，grade 是腳下往下多陡，air 飛了多久，trick 有沒有做動作。 */
export function judge(slant: number, grade: number, air: number, trick: boolean, t = LANDING): { verdict: Verdict; push: number; heavy: number } {
  const off = Math.abs(slant)
  if (air < BRIEF) return { verdict: 'plain', push: 0, heavy: 0 }
  const askew = clamp((off - t.straight) / (t.crooked - t.straight), 0, 1), level = clamp((t.steep - grade) / (t.steep - t.flat), 0, 1)
  // 飛得愈久，落在平地愈重
  const heavy = Math.max(askew, level * clamp(air / 1.1, 0.35, 1))
  if (heavy >= 0.7) return { verdict: askew >= level ? 'crooked' : 'flat', push: 0, heavy }
  if (heavy > 0.3) return { verdict: 'plain', push: 0, heavy: 0 }
  // 原地一直跳不會愈來愈快：短短一跳只有一點點
  const big = clamp((air - 0.8) / 0.8, 0, 1) * 0.7 + (trick ? 0.3 : 0)
  return { verdict: 'sweet', push: t.gain * (0.15 + 0.85 * big) * (1 - heavy), heavy: 0 }
}
