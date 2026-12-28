import { clamp } from './terrain'

/**
 * 饅頭道的雪包：一排一排左右交錯，兩排雪包之間的空隙連起來就是一條條左彎右拐的路。
 * 每片雪包沿著一條直線鋪，這裡的 s 是往下滑了多遠，u 是離這條直線往右多遠（公尺）。
 */

/** 設定檔寫的：在 run 的 from 到 to 之間（公尺）；flat 是哪一邊留一條平的，1 是往下看的右邊 */
export interface MogulData { run: number; from: number; to: number; flat: 1 | -1 }

export interface MogulField {
  /** 上緣中間的位置 */
  x: number
  z: number
  heading: number
  sin: number
  cos: number
  length: number
  /** 雪包鋪到哪裡（u 的範圍） */
  left: number
  right: number
  flat: 1 | -1
  minX: number
  maxX: number
  minZ: number
  maxZ: number
}
/** 在雪包區裡的位置。 */
export interface MogulSpot { field: MogulField; s: number; u: number }

/** 前後兩排差幾公尺；比賽的雪包間隔約 3.5 公尺，遊戲裡滑得比較快，放大一點才跟得上節奏 */
export const ROW = 5
/** 相鄰兩條路差幾公尺；同一排的兩顆雪包隔兩倍 */
export const LANE = 2.2
/** 雪包從溝底到頂多高 */
export const MOGUL = 0.9
/** 順著路滑時，左右各偏多少 */
export const WEAVE = 0.7
/** 雪包前後、左右的胖瘦 */
const LONG = 1.15
const WIDE = 0.95
/** 頭尾和兩側慢慢變平 */
const RAMP = 7
const FADE = 1.6
/** 平的那條至少這麼寬，另一邊離滑道邊緣留多少 */
const STRIP = 5.5
const MARGIN = 1

/** 沿著滑道鋪一片雪包；at 是滑道上某個長度的位置。 */
export function layMoguls({ from, to, flat }: MogulData, half: number, at: (along: number) => { x: number; z: number }): MogulField {
  const a = at(from), b = at(to), heading = Math.atan2(b.x - a.x, -(b.z - a.z)), sin = Math.sin(heading), cos = Math.cos(heading)
  const length = Math.hypot(b.x - a.x, b.z - a.z)
  // 滑道有一點彎，找出它偏離直線的範圍；直線往旁邊挪到中間，雪包才不會鋪出去
  const offs = Array.from({ length: 41 }, (_, i) => { const p = at(from + ((to - from) * i) / 40); return (p.x - a.x) * cos + (p.z - a.z) * sin })
  const low = Math.min(...offs), high = Math.max(...offs), shift = (low + high) / 2, room = half - (high - low) / 2
  const x = a.x + cos * shift, z = a.z + sin * shift
  const near = room - MARGIN, far = room - STRIP, [left, right] = flat > 0 ? [-near, far] : [-far, near]
  const corners = [0, length].flatMap((s) => [left, right].map((u) => ({ x: x + sin * s + cos * u, z: z - cos * s + sin * u })))
  return {
    x, z, heading, sin, cos, length, left, right, flat,
    minX: Math.min(...corners.map((c) => c.x)), maxX: Math.max(...corners.map((c) => c.x)), minZ: Math.min(...corners.map((c) => c.z)), maxZ: Math.max(...corners.map((c) => c.z)),
  }
}

/** 在這片雪包的哪裡；不在裡面是 null。pad 大於 0 時連旁邊這麼寬也算。 */
export function spotOn(field: MogulField, x: number, z: number, pad = 0): MogulSpot | null {
  if (x < field.minX - pad || x > field.maxX + pad || z < field.minZ - pad || z > field.maxZ + pad) return null
  const dx = x - field.x, dz = z - field.z, s = dx * field.sin - dz * field.cos, u = dx * field.cos + dz * field.sin
  return s < -pad || s > field.length + pad || u < field.left - pad || u > field.right + pad ? null : { field, s, u }
}
/** 雪包區裡的位置換回座標。 */
export const pointOf = ({ x, z, sin, cos }: MogulField, s: number, u: number) => ({ x: x + sin * s + cos * u, z: z - cos * s + sin * u })

const smooth = (t: number) => { const c = clamp(t, 0, 1); return c * c * (3 - 2 * c) }
const even = (n: number) => (n & 1) === 0

/** 雪包比原本的雪面高多少；最低是 0。 */
export function mogulAt({ field: { length, left, right }, s, u }: MogulSpot) {
  const rise = smooth(s / RAMP) * smooth((length - s) / RAMP) * smooth((u - left) / FADE) * smooth((right - u) / FADE)
  if (rise <= 0) return 0
  let height = 0
  const row = Math.floor(s / ROW - 0.5)
  for (let j = row - 1; j <= row + 2; j++) {
    const ds = (s - (j + 0.5) * ROW) / LONG, k = Math.floor(u / LANE)
    for (let c = k - 2; c <= k + 3; c++) {
      if (!even(j + c)) continue
      const du = (u - c * LANE) / WIDE
      height += Math.exp(-(ds * ds + du * du) / 2)
    }
  }
  return Math.min(1, height) * MOGUL * rise
}

/** 滑過第幾排了。 */
export const rowOf = (s: number) => Math.floor(s / ROW - 0.5)
/** 第 row 排，在 lane 這條路上，雪包在哪一邊：-1 左、1 右。順著路滑時，正好往雪包那一邊轉。 */
export const sideOf = (row: number, lane: number) => (even(row + lane) ? -1 : 1)
/** 走在 lane 這條路上時，滑到 s 要在哪裡。 */
export const weaveAt = (lane: number, s: number) => (lane + 0.5) * LANE + Math.cos((s / ROW - 0.5) * Math.PI) * (even(lane) ? 1 : -1) * WEAVE
/** 離 u 最近的路；給了 side 就只找在第 row 排時往那一邊轉的。兩邊的雪包都要是完整的。 */
export function laneNear({ left, right }: MogulField, u: number, row = 0, side = 0) {
  const first = Math.ceil((left + FADE) / LANE), last = Math.floor((right - FADE) / LANE) - 1
  let best = first
  for (let k = first, gap = Infinity; k <= last; k++) {
    const off = Math.abs((k + 0.5) * LANE - u)
    if ((side && sideOf(row, k) !== side) || off >= gap) continue
    best = k
    gap = off
  }
  return best
}
