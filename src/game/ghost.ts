import type { BitReader, BitWriter } from './bits'
import { clamp, lerp } from './terrain'

/**
 * 影子：記下一趟滑行的路線，之後重播出來跟著一起滑。
 * 只記位置；朝向、快慢和身體傾斜，重播時再從路線的彎度算出來。
 */

/** 每隔幾秒記一點 */
export const GAP = 0.2
/** 一趟最多留幾點。滑得久就留得疏一點，挑戰連結才不會太長；疏到每秒不到一點就不留了 */
const MOST = 500
const SPARSEST = 5
/** 位置記到幾分之一公尺 */
const GRAIN = 10
/** 一秒移動超過這麼多公尺，是被帶回滑道，不是滑過去的 */
export const LEAP = 75
/** 滑完以後每秒減多少速度，慢慢停下來 */
const STOP = 11
/** 慢到這個速度，方向就不準了，維持原本的朝向 */
export const STILL = 1

/** 一趟滑行的路線。三個陣列一樣長，每一點相隔 gap 秒；lift 是離雪面多高。 */
export interface Route { gap: number; x: number[]; z: number[]; lift: number[] }

/** 邊滑邊記。 */
export class Recorder {
  private readonly x: number[] = []
  private readonly z: number[] = []
  private readonly lift: number[] = []
  /** 上一步的時間與位置 */
  private was = [0, 0, 0, 0]

  /** 每一步呼叫一次；time 是出發後幾秒，剛好落在兩步中間的點用內插。 */
  add(time: number, x: number, z: number, lift: number) {
    const [before, ax, az, up] = this.was
    for (let t = this.x.length * GAP; t <= time; t = this.x.length * GAP) {
      const part = time > before ? clamp((t - before) / (time - before), 0, 1) : 1
      this.x.push(lerp(ax, x, part))
      this.z.push(lerp(az, z, part))
      this.lift.push(lerp(up, lift, part))
    }
    this.was = [time, x, z, lift]
  }

  /** 記了幾點 */
  get count() { return this.x.length }

  /** 到目前為止的路線；太長就隔幾點留一點，還是太長則是 null。 */
  get route(): Route | null { return this.thin(0, this.x.length) }
  /** 第 from 點到第 to 點的路線。頭尾都貼著雪面，朋友才不會停在空中。 */
  slice(from: number, to: number): Route | null {
    const route = this.thin(from, to + 1)
    if (route) route.lift[0] = route.lift[route.lift.length - 1] = 0
    return route
  }
  private thin(from: number, end: number): Route | null {
    const long = end - from, every = Math.ceil(long / MOST)
    if (long < 2 || every > SPARSEST) return null
    const some = (list: number[]) => list.slice(from, end).filter((_, i) => i % every === 0)
    return { gap: GAP * every, x: some(this.x), z: some(this.z), lift: some(this.lift) }
  }
}

/** 影子在某一刻的樣子。 */
export interface Trace {
  x: number
  z: number
  lift: number
  heading: number
  speed: number
  /** 往彎內的加速度，往右為正；身體要倒多少看它 */
  bite: number
  /** 滑完停下來了 */
  still: boolean
}

/** 重播一條路線。 */
export class Ghost {
  /** 最後一次 seek 的結果 */
  readonly now: Trace = { x: 0, z: 0, lift: 0, heading: 0, speed: 0, bite: 0, still: false }
  private readonly route: Route
  /** 每一點的速度 */
  private readonly vx: number[]
  private readonly vz: number[]

  constructor(route: Route) {
    this.route = route
    const pace = (list: number[]) => list.map((_, i) => {
      const a = this.torn(i - 1) ? i : i - 1, b = this.torn(i) ? i : i + 1
      return a === b ? 0 : (list[b] - list[a]) / ((b - a) * route.gap)
    })
    this.vx = pace(route.x)
    this.vz = pace(route.z)
    this.now.heading = Math.atan2(this.vx[0], -this.vz[0])
    this.seek(0)
  }

  /** 第 i 點和下一點接不起來：中間被帶回滑道，或是已經到頭了。 */
  private torn(i: number) {
    const { x, z, gap } = this.route
    return i < 0 || i >= x.length - 1 || Math.hypot(x[i + 1] - x[i], z[i + 1] - z[i]) > LEAP * gap
  }

  /** 移到出發後第 t 秒；滑完以後會自己慢慢停下來。 */
  seek(t: number) {
    const { now, route: { gap, x, z, lift }, vx, vz } = this, last = x.length - 1
    const u = clamp(t / gap, 0, last), i = Math.min(Math.floor(u), last - 1), f = u - i
    const over = Math.max(0, t - last * gap)
    if (over) {
      const speed = Math.hypot(vx[last], vz[last]), rest = Math.min(over, speed / STOP), part = speed ? rest - (STOP * rest * rest) / 2 / speed : 0
      now.x = x[last] + vx[last] * part
      now.z = z[last] + vz[last] * part
      now.speed = Math.max(0, speed - STOP * rest)
      now.lift = lift[last] * Math.max(0, 1 - over * 4)
      now.bite = 0
      now.still = now.speed < 0.01
      return now
    }
    now.still = false
    if (this.torn(i) && f < 1) {
      Object.assign(now, { x: x[i], z: z[i], lift: 0, speed: 0, bite: 0 })
      return now
    }
    // 兩點之間照各自的速度平滑接起來
    const g = 1 - f, blend = (p: number[], v: number[]) => g * g * (1 + 2 * f) * p[i] + f * f * (3 - 2 * f) * p[i + 1] + f * g * gap * (g * v[i] - f * v[i + 1])
    const slope = (p: number[], v: number[]) => (6 * f * g * (p[i + 1] - p[i])) / gap + g * (1 - 3 * f) * v[i] + f * (3 * f - 2) * v[i + 1]
    now.x = blend(x, vx)
    now.z = blend(z, vz)
    now.lift = lerp(lift[i], lift[i + 1], f)
    const dx = slope(x, vx), dz = slope(z, vz)
    now.speed = Math.hypot(dx, dz)
    now.bite = now.speed < STILL ? 0 : ((vz[i + 1] - vz[i]) * dx - (vx[i + 1] - vx[i]) * dz) / gap / now.speed
    if (now.speed > STILL) now.heading = Math.atan2(dx, -dz)
    return now
  }
}

/** 一列數字換成「比照剛才的走勢，差多少」：滑得愈順，數字愈小。 */
function wobble(list: readonly number[]) {
  let before = 0, step = 0
  return list.map((v) => {
    const change = v - before - step
    before = v
    step += change
    return change
  })
}
function unwobble(changes: readonly number[]) {
  let before = 0, step = 0
  return changes.map((change) => {
    step += change
    return before += step
  })
}

/** 點數、起點座標各用幾個位元 */
const COUNT = 10
const PLACE = 18

export function writeRoute(to: BitWriter, { gap, x, z, lift }: Route) {
  const coarse = (list: readonly number[]) => list.map((v) => Math.round(v * GRAIN))
  to.raw(Math.round(gap / GAP), 3)
  to.raw(x.length, COUNT)
  for (const list of [coarse(x), coarse(z)]) {
    to.raw(list[0] + 2 ** (PLACE - 1), PLACE)
    to.series(wobble(list.map((v) => v - list[0])).slice(1))
  }
  // 大部分時間都貼著雪面，所以只寫每一跳：離上一跳多遠、跳了幾點、每一點多高
  const heights = coarse(lift), hops: number[][] = []
  heights.forEach((h, i) => {
    if (h <= 0) return
    if (i && heights[i - 1] > 0) hops.at(-1)!.push(h)
    else hops.push([i, h])
  })
  to.raw(hops.length, COUNT)
  let end = 0
  to.series(hops.flatMap(([from, ...all]) => {
    const rest = from - end
    end = from + all.length
    return [rest, all.length]
  }))
  to.series(hops.flatMap(([, ...all]) => wobble(all)))
}

/** 讀不出合理的路線時丟出 RangeError。 */
export function readRoute(from: BitReader): Route {
  const every = from.raw(3), count = from.raw(COUNT)
  if (!every || every > SPARSEST || count < 2) throw new RangeError('路線不合理')
  const line = () => {
    const first = from.raw(PLACE) - 2 ** (PLACE - 1)
    return unwobble([0, ...from.series(count - 1)]).map((v) => (v + first) / GRAIN)
  }
  const x = line(), z = line(), lift = new Array<number>(count).fill(0)
  const hops = from.series(from.raw(COUNT) * 2), total = hops.reduce((sum, n) => sum + n, 0)
  if (hops.some((n) => n < 0) || total > count) throw new RangeError('路線不合理')
  const heights = from.series(hops.reduce((sum, n, i) => sum + (i % 2 ? n : 0), 0))
  let at = 0, used = 0
  for (let i = 0; i < hops.length; i += 2) {
    at += hops[i]
    for (const h of unwobble(heights.slice(used, used += hops[i + 1]))) lift[at++] = h / GRAIN
  }
  return { gap: every * GAP, x, z, lift }
}
