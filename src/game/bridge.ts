import { clamp, lerp } from './terrain'

/**
 * 小橋：一條雪道從上面過，另一條從底下的隧道鑽過去，同一個地方有上下兩層雪面。
 * 上面那層（top）是整片堆起來的雪，包含橋面、兩側的斜坡和隧道口前面挖開的路；底下那層（floorAt）只有隧道裡才有。
 * 人在哪一層由滑進來的地方決定（dips），規則和畫面都從這裡問高度。
 */

/** 設定檔寫的：兩條滑道的編號 */
export interface BridgeData { over: number; under: number }
interface Path { length: number }
type PointOn<R> = (run: R, along: number) => { x: number; z: number; heading: number }
type Ground = (x: number, z: number) => number
interface Spot { x: number; z: number }

/** 隧道的半寬和拱頂的高度；橋面平的部分半寬 */
export const BORE = 4
export const TALL = 4.3
export const DECK = 7
/** 拱頂上面的雪有多厚 */
const CROWN = 0.9
/** 隧道口在交叉點前後多遠 */
const IN = 23
const OUT = 17
/** 橋面在交叉點前後多遠開始、結束，以及橋上往下斜多少 */
const RISE = [-48, -14] as const
const FALL = [14, 62] as const
const TILT = 0.035
/** 橋兩側的雪坡多陡 */
const SIDE = 0.62
/** 隧道裡的路一路往下，至少這麼斜 */
const DRAIN = 0.015
/** 隧道口前面挖開多遠、那條路平的部分半寬 */
const CUT = 30
const LANE = 3.6
/** 離交叉點多遠以外就是原本的山 */
const REACH = 72
/** 兩條路各取多密的點 */
const STEP = 2
/** 網子離橋邊多遠；跳得比網子高就過得去 */
const NET_IN = 0.3
export const NET_TALL = 1.3
/** 人離隧道的牆至少多遠，頭頂要留多高 */
const ROOM = 0.75
const HEAD = 1.9

const smooth = (t: number) => { const c = clamp(t, 0, 1); return c * c * (3 - 2 * c) }

interface Line { from: number; x: number[]; z: number[] }
interface On { s: number; u: number; gap: number }

/** 在隧道那條路的哪裡：t 是滑道上的長度，v 是中線右邊幾公尺，past 是離隧道口還有多遠，在隧道裡是負的。 */
export interface BoreSpot { t: number; v: number; past: number; gap: number }

/** 一段網子，從 a 到 b。 */
export interface Net { a: Spot; b: Spot }

export class Bridge<R extends Path = Path> {
  readonly over: R
  readonly under: R
  /** 交叉點，以及它在兩條滑道上的長度 */
  readonly x: number
  readonly z: number
  readonly s: number
  readonly t: number
  /** 兩個隧道口在下面那條滑道上的長度 */
  readonly mouths: readonly [number, number]
  /** 橋兩側的網子，以及隧道口旁邊帶路的網子 */
  readonly nets: Net[][]

  private readonly ground: Ground
  private readonly high: Line
  private readonly low: Line
  private readonly floors: number[]
  private readonly decks: number[]
  /** 橋面在這裡算多少 0..1；頭尾慢慢接回原本的雪面 */
  private readonly rises: number[]

  constructor(over: R, under: R, pointOn: PointOn<R>, ground: Ground) {
    this.over = over
    this.under = under
    this.ground = ground
    let best = { s: 0, t: 0, gap: Infinity }
    // 下面那條從上面那條岔出來，頭幾公尺離得近不算交叉
    for (let t = 40; t < Math.min(under.length, 300); t += 2) {
      const q = pointOn(under, t)
      for (let s = 0; s < over.length; s += 2) {
        const p = pointOn(over, s), gap = Math.hypot(p.x - q.x, p.z - q.z)
        if (gap < best.gap) best = { s, t, gap }
      }
    }
    this.s = best.s
    this.t = best.t
    const c = pointOn(over, best.s)
    this.x = c.x
    this.z = c.z
    this.mouths = [best.t - IN, best.t + OUT]
    const line = (run: R, at: number): Line => {
      const from = Math.max(0, at - REACH), n = Math.floor((Math.min(run.length, at + REACH) - from) / STEP), x: number[] = [], z: number[] = []
      for (let i = 0; i <= n; i++) {
        const p = pointOn(run, from + i * STEP)
        x.push(p.x)
        z.push(p.z)
      }
      return { from, x, z }
    }
    this.high = line(over, this.s)
    this.low = line(under, this.t)
    const level = ({ x, z }: Line) => x.map((v, i) => ground(v, z[i]))
    this.floors = level(this.low)
    // 從隧道口前面開始一路往下，出了隧道自然接回原本的雪面
    for (let i = 1; i < this.floors.length; i++) if (this.low.from + i * STEP > this.mouths[0] - CUT) this.floors[i] = Math.min(this.floors[i], this.floors[i - 1] - DRAIN * STEP)
    const crest = this.along(this.floors, this.low, this.t) + TALL + CROWN
    const offs = this.high.x.map((_, i) => this.high.from + i * STEP - this.s)
    this.rises = offs.map((off) => smooth((off - RISE[0]) / (RISE[1] - RISE[0])) * (1 - smooth((off - FALL[0]) / (FALL[1] - FALL[0]))))
    this.decks = level(this.high).map((y, i) => lerp(y, Math.max(y, crest - offs[i] * TILT), this.rises[i]))

    const beside = (run: R, at: number, out: number) => { const p = pointOn(run, at); return { x: p.x + Math.cos(p.heading) * out, z: p.z + Math.sin(p.heading) * out } }
    const fence = (spots: Spot[]) => spots.slice(1).map((b, i) => ({ a: spots[i], b }))
    const rail = (side: number) => Array.from({ length: 9 }, (_, i) => beside(over, this.s + lerp(-26, 24, i / 8), side * (DECK - NET_IN)))
    const [way] = this.mouths
    this.nets = [
      fence([beside(over, this.s - 40, -11), ...rail(-1)]), fence(rail(1)),
      // 沒對準的人順著網子滑進隧道口
      fence([beside(under, way - 11, 8), beside(under, way - 5, 5), beside(under, way - 0.3, BORE - 0.3)]),
      fence([beside(under, way - 8, -5.4), beside(under, way - 0.3, 0.3 - BORE)]),
    ]
  }

  /** 這附近的雪面和原本的山不一樣。 */
  covers(x: number, z: number) { return Math.abs(x - this.x) < REACH && Math.abs(z - this.z) < REACH }

  private along(values: number[], { from }: Line, s: number) {
    const k = clamp((s - from) / STEP, 0, values.length - 1.001), i = Math.floor(k)
    return lerp(values[i], values[i + 1], k - i)
  }

  private project({ from, x: xs, z: zs }: Line, x: number, z: number): On {
    let best = Infinity, s = from, u = 0
    for (let i = 1; i < xs.length; i++) {
      const ax = xs[i - 1], az = zs[i - 1], dx = xs[i] - ax, dz = zs[i] - az, size = dx * dx + dz * dz
      const t = clamp(((x - ax) * dx + (z - az) * dz) / size, 0, 1), ox = x - ax - dx * t, oz = z - az - dz * t, gap = ox * ox + oz * oz
      if (gap >= best) continue
      best = gap
      s = from + (i - 1 + t) * STEP
      u = dx * oz - dz * ox < 0 ? -1 : 1
    }
    const gap = Math.sqrt(best)
    return { s, u: u * gap, gap }
  }

  /** 在隧道那條路的哪裡。 */
  spot(x: number, z: number): BoreSpot {
    const { s, u, gap } = this.project(this.low, x, z), [a, b] = this.mouths
    return { t: s, v: u, past: Math.max(a - s, s - b), gap }
  }

  /** 隧道裡的雪面多高。 */
  floorAt(t: number) { return this.along(this.floors, this.low, t) }
  /** 隧道頂多高；旁邊比較低。 */
  roofAt(t: number, v: number) { return this.floorAt(t) + TALL * Math.sqrt(Math.max(0, 1 - (v / BORE) ** 2)) }

  /** 上面那層雪多高。正好在隧道口那條線上時，edge 決定要的是隧道那一側（in）還是外面那一側（out）；畫隧道口的牆時用。 */
  top(x: number, z: number, edge?: 'in' | 'out') {
    const g = this.ground(x, z), at = this.spot(x, z), on = this.project(this.high, x, z)
    // 頭尾左右的坡度照原本的山
    const deck = on.gap < 32 ? lerp(g, Math.max(g, this.along(this.decks, this.high, on.s) - Math.max(0, on.gap - DECK) * SIDE), Math.min(1, this.along(this.rises, this.high, on.s) * 4)) : -Infinity
    // 拱頂上面的雪；隧道口旁邊往外多堆一點，才不會是一面直直的牆
    const shell = this.floorAt(at.t) + TALL + 0.75 - Math.max(0, Math.abs(at.v) - 2.6) * 0.72 - Math.max(0, Math.abs(at.v) - 1) * 0.1 - Math.max(0, at.past) * 1.6
    const high = Math.max(g, deck, at.past < 6 ? shell : -Infinity)
    if (edge ? edge === 'in' : at.past <= 0) return high
    // 隧道口前面挖開一條路，離得愈遠兩側愈緩，最後接回原本的雪面
    const cap = this.floorAt(at.t) + Math.max(0, Math.abs(at.v) - LANE) * lerp(3, 0.85, smooth(at.past / 8)) + Math.max(0, at.past - CUT + 8) * 0.5
    return Math.min(high, cap)
  }

  /** 這一層的雪面多高：below 是人在底下那層。 */
  heightAt(x: number, z: number, below: boolean) {
    if (below) {
      const at = this.spot(x, z)
      if (at.past <= 0 && Math.abs(at.v) < BORE + 3) return this.floorAt(at.t)
    }
    return this.top(x, z)
  }

  /**
   * 從 a 滑到 b 以後是不是在底下那層。走到隧道口前面就算，才看得到前面是路不是牆；
   * 從橋上或旁邊的雪坡過來的都不算。
   */
  dips(was: boolean, b: Spot, y: number) {
    const at = this.spot(b.x, b.z)
    if (at.past <= 0) return was
    return at.past < 9 && Math.abs(at.v) < BORE + 0.5 + at.past * 0.4 && y < this.floorAt(at.t) + TALL * 0.8
  }

  /** 在隧道裡：不會穿過牆，也跳不到頂上面。回傳要站在哪裡、最高多高；heading 有值是撞到牆，順著它滑。 */
  keep(x: number, z: number, heading: number) {
    const at = this.spot(x, z)
    if (at.past > 0) return null
    const over = Math.abs(at.v) - (BORE - ROOM), side = Math.sign(at.v), i = clamp(Math.round((at.t - this.low.from) / STEP), 1, this.low.x.length - 2)
    const dx = this.low.x[i + 1] - this.low.x[i - 1], dz = this.low.z[i + 1] - this.low.z[i - 1], way = Math.atan2(dx, -dz)
    const ceiling = this.roofAt(at.t, Math.min(Math.abs(at.v), BORE - ROOM)) - HEAD
    if (over <= 0) return { x, z, ceiling, heading: null }
    return { x: x - Math.cos(way) * side * over, z: z - Math.sin(way) * side * over, ceiling, heading: along(heading, way, -side) }
  }

  /** 從 a 滑到 b 時有沒有碰到網子；碰到就順著網子滑。 */
  brush(a: Spot, b: Spot, heading: number) {
    if (a.x === b.x && a.z === b.z) return null
    for (const net of this.nets) for (const { a: p, b: q } of net) {
      const nx = q.z - p.z, nz = p.x - q.x, long = Math.hypot(nx, nz), from = ((a.x - p.x) * nx + (a.z - p.z) * nz) / long, to = ((b.x - p.x) * nx + (b.z - p.z) * nz) / long
      if (from > 0 === to > 0) continue
      const t = from / (from - to), x = lerp(a.x, b.x, t), z = lerp(a.z, b.z, t), k = ((x - p.x) * (q.x - p.x) + (z - p.z) * (q.z - p.z)) / long ** 2
      if (k < 0 || k > 1) continue
      const side = from > 0 ? 1 : -1, back = to - side * 0.12, way = Math.atan2(q.x - p.x, p.z - q.z)
      // 網子的右邊是 (-nx, -nz)
      return { x: b.x - (nx / long) * back, z: b.z - (nz / long) * back, heading: along(heading, way, -side) }
    }
    return null
  }
}

/** 順著 way（或它的反方向）滑，稍微往 side 那邊（1 是 way 的右邊）離開一點。 */
function along(heading: number, way: number, side: number) {
  const forward = Math.cos(heading - way) >= 0
  return forward ? way + side * 0.06 : way + Math.PI - side * 0.06
}
