import { LEAP, STILL, type Trace } from './ghost'
import { clamp, damp, lerp } from './terrain'

/** 對手某一刻在哪裡：t 是出發後幾秒，lift 是離雪面多高。 */
export interface Spot { t: number; x: number; z: number; lift: number }

/** 播放的位置比最新收到的晚幾秒。每 0.2 秒收到一次，晚一點播才接得順 */
const CUSHION = 0.25
/** 差這麼多秒就直接跳過去，不慢慢追 */
const JUMP = 1.5
/** 留幾筆就夠算出方向和速度 */
const KEEP = 12

/** 正在比賽的對手：一邊收到位置一邊播，樣子和重播的影子（Ghost）一樣。 */
export class Live {
  readonly now: Trace
  private readonly spots: Spot[]
  /** 播到對手出發後第幾秒，以及上次 seek 的時間 */
  private head = 0
  private clock = 0

  constructor({ x, z, heading }: { x: number; z: number; heading: number }) {
    this.now = { x, z, lift: 0, heading, speed: 0, bite: 0, still: true }
    this.spots = [{ t: 0, x, z, lift: 0 }]
  }

  /** 收到一個新的位置；比較舊的不要。 */
  add(spot: Spot) {
    if (spot.t <= this.spots.at(-1)!.t) return
    this.spots.push(spot)
    if (this.spots.length > KEEP) this.spots.shift()
  }

  /** 第 i 筆和下一筆接不起來：中間被帶回滑道了。 */
  private torn(i: number) {
    const a = this.spots[i], b = this.spots[i + 1]
    return !a || !b || Math.hypot(b.x - a.x, b.z - a.z) > LEAP * (b.t - a.t)
  }
  private pace(i: number) {
    const a = this.spots[this.torn(i - 1) ? i : i - 1], b = this.spots[this.torn(i) ? i : i + 1], gap = b.t - a.t
    return gap ? { x: (b.x - a.x) / gap, z: (b.z - a.z) / gap } : { x: 0, z: 0 }
  }

  /** 播到自己的第 t 秒。網路忽快忽慢時，用稍微快一點或慢一點的速度追上，看起來才不會一頓一頓。 */
  seek(t: number) {
    const { now, spots } = this, dt = Math.max(0, t - this.clock), latest = spots.at(-1)!.t
    this.clock = t
    const goal = latest - CUSHION, behind = goal - this.head
    if (behind > JUMP) this.head = goal
    else this.head += dt * clamp(1 + behind, 0.7, 1.3)
    this.head = clamp(this.head, spots[0].t, latest)

    if (spots.length < 2) return now
    const found = spots.findIndex((s) => s.t > this.head), i = (found < 0 ? spots.length : found) - 1
    const a = spots[Math.min(i, spots.length - 2)], b = spots[Math.min(i, spots.length - 2) + 1], k = spots.indexOf(a)
    const gap = b.t - a.t, f = clamp((this.head - a.t) / gap, 0, 1), g = 1 - f
    now.still = false
    if (this.torn(k)) {
      const { x, z } = f < 1 ? a : b
      Object.assign(now, { x, z, lift: 0, speed: 0, bite: 0 })
      return now
    }
    // 兩筆之間照各自的速度平滑接起來，和 Ghost 一樣
    const v = this.pace(k), w = this.pace(k + 1)
    const blend = (p: number, q: number, vp: number, vq: number) => g * g * (1 + 2 * f) * p + f * f * (3 - 2 * f) * q + f * g * gap * (g * vp - f * vq)
    const slope = (p: number, q: number, vp: number, vq: number) => (6 * f * g * (q - p)) / gap + g * (1 - 3 * f) * vp + f * (3 * f - 2) * vq
    now.x = blend(a.x, b.x, v.x, w.x)
    now.z = blend(a.z, b.z, v.z, w.z)
    now.lift = lerp(a.lift, b.lift, f)
    const dx = slope(a.x, b.x, v.x, w.x), dz = slope(a.z, b.z, v.z, w.z), speed = Math.hypot(dx, dz)
    now.speed = damp(now.speed, speed, 12, dt)
    now.bite = speed < STILL ? 0 : ((w.z - v.z) * dx - (w.x - v.x) * dz) / gap / speed
    if (speed > STILL) now.heading = Math.atan2(dx, -dz)
    return now
  }
}
