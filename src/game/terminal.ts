import type { Lift, Point, Resort } from './resort'
import { lerp } from './terrain'

/**
 * 纜車兩頭的車站：車廂繞著大轉輪轉半圈，再從另一側回去。
 * 車站要讓開雪道，所以沿著纜繩的方向往前或往後挪，柱子才不會立在雪道上。
 */

/** 上山和下山的纜繩離中線多遠，也就是轉輪的半徑 */
export const ROPE_SIDE = 1.9
/** 車廂繞過轉輪走多遠 */
export const TURN = Math.PI * ROPE_SIDE
/** 車站裡的纜繩離雪面多高；夠低，站起來雪板就碰得到雪 */
export const LOW = { chair: 3.9, gondola: 4.35 }
/** 纜椅車站的兩根柱子：一根在轉輪中間，一根在車廂轉彎的外側（公尺，往站外為正） */
export const COLUMNS = [0, 5]
/** 纜車站房：從轉輪往站外、往纜繩那頭，以及兩側各多寬 */
export const HALL = { out: 5, back: 9, half: 6 }
/** 離轉輪這麼遠就下車 */
export const GET_OFF = 1
/** 比這個小的建築就是車站本身，換成看得到轉輪的 */
export const SHED = 300
/** 車站最多往站外、往纜繩那頭挪多遠 */
const REACH_OUT = 34, REACH_BACK = 22

export interface Terminal {
  kind: Lift['kind']
  /** 轉輪的中心；y 是纜繩的高度 */
  x: number
  y: number
  z: number
  /** 朝站外，也就是上來的車廂前進的方向 */
  heading: number
  /** 面向站外時，下車的那一側：右邊是 1，左邊是 -1 */
  side: 1 | -1
  /** 操作員的小屋，rot 是轉幾弧度；旁邊都是雪道就沒有 */
  hut: { x: number; z: number; rot: number } | null
}

/** 從車站的轉輪往站外 out、往下車那側 aside 公尺的位置。 */
export function around(t: Pick<Terminal, 'x' | 'z' | 'heading' | 'side'>, out: number, aside: number): Point {
  const sin = Math.sin(t.heading), cos = Math.cos(t.heading), right = aside * t.side
  return [t.x + sin * out + cos * right, t.z - cos * out + sin * right]
}

/** 車站會擋路的地方：柱子、站房的牆和小屋。 */
export function solidsOf(t: Terminal) {
  const at = (out: number, aside: number, radius: number, height: number) => {
    const [x, z] = around(t, out, aside)
    return { x, z, radius, height }
  }
  const { out, back, half } = HALL
  const solids = t.kind === 'chair' ? COLUMNS.map((c) => at(c, 0, 0.6, 9)) : [
    ...[-5, -2.5, 0, 2.5, 5].map((v) => at(out, v, 1.3, 7)), ...[-7.5, -5, -2.5, 0, 2.5].map((v) => at(v, -half, 1.3, 7)),
    at(out, half, 0.4, 7), at(-back, half, 0.4, 7),
  ]
  if (t.hut) solids.push({ x: t.hut.x, z: t.hut.z, radius: 1.7, height: 4 })
  return solids
}

/** 車站要往站外挪多遠才不會擋到雪道；end 是地圖上纜繩的盡頭。山上的站不能比起點低，不然下車要往上爬。 */
export function setBack(resort: Resort, kind: Lift['kind'], end: { x: number; z: number; heading: number }, top: boolean, crowded: (x: number, z: number) => boolean) {
  const { out, back, half } = HALL
  const feet = kind === 'chair' ? COLUMNS.map((c) => [c, 0]) : [-back, -4, 0, out].flatMap((o) => [-half, 0, half].map((a) => [o, a]))
  const level = resort.heightAt(end.x, end.z)
  let best = { far: 0, cost: Infinity }
  for (let far = -REACH_BACK; far <= REACH_OUT; far++) {
    let cost = Math.abs(far)
    for (const [o, a] of feet) {
      const [x, z] = around({ ...end, side: 1 }, far + o, a), room = resort.offRun(x, z)
      if (room < 1.2) cost += 60 + (1.2 - room) * 8
      if (resort.buildingAt(x, z, 0.5) || resort.outside(x, z) > -12) cost += 200
    }
    const [x, z] = around({ ...end, side: 1 }, far, 0), rise = resort.heightAt(x, z) - level
    if (top) cost += Math.max(0, -rise - 0.4) * 9 + Math.max(0, rise - 4) * 2
    if (crowded(x, z)) cost += 12
    if (cost < best.cost) best = { far, cost }
  }
  return best.far
}

/** 一條可以照著滑的路：reach 是到每個點的長度。 */
export interface Trail { points: Point[]; reach: number[]; length: number }

/** 從一個方向順順地轉到另一個方向的路，繞開 blocked 說不能走的地方（數字愈大愈不能走）。一開始可以往 side 那一邊偏一點。 */
export function bend(from: { x: number; z: number; heading: number }, to: { x: number; z: number; heading: number }, side: number, blocked: (x: number, z: number) => number): Trail {
  const far = Math.hypot(to.x - from.x, to.z - from.z)
  let best: { cost: number; points: Point[] } | null = null
  for (const [turn, a] of [0, 0.35, 0.7].flatMap((t) => [2, 4, 7, 10, 14, 19].map((v) => [t * side, v]))) {
    for (const b of [2, 4, 7, 11, 16]) {
      if (a + b > far * 2.2 + 8) continue
      const p1: Point = [from.x + Math.sin(from.heading + turn) * a, from.z - Math.cos(from.heading + turn) * a]
      const p2: Point = [to.x - Math.sin(to.heading) * b, to.z + Math.cos(to.heading) * b]
      const points: Point[] = [], steps = Math.max(28, Math.ceil(far / 1.2))
      for (let i = 0; i <= steps; i++) {
        const t = i / steps, u = 1 - t
        points.push([0, 1].map((k) => u ** 3 * [from.x, from.z][k] + 3 * u * u * t * p1[k] + 3 * u * t * t * p2[k] + t ** 3 * [to.x, to.z][k]) as Point)
      }
      let cost = Math.abs(turn) * 2
      for (let i = 1; i < points.length; i++) {
        const [x, z] = points[i], [px, pz] = points[i - 1], step = Math.hypot(x - px, z - pz)
        cost += step + blocked(x, z)
        if (i < 2) continue
        const [qx, qz] = points[i - 2], cross = (px - qx) * (z - pz) - (pz - qz) * (x - px), dot = (px - qx) * (x - px) + (pz - qz) * (z - pz)
        // 轉彎半徑不到四公尺的，看起來會像原地打轉
        cost += Math.max(0, Math.abs(Math.atan2(cross, dot)) / Math.max(0.05, step) - 0.25) * 12
      }
      if (!best || cost < best.cost) best = { cost, points }
    }
  }
  const { points } = best!, reach = [0]
  for (let i = 1; i < points.length; i++) reach.push(reach[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]))
  return { points, reach, length: reach.at(-1)! }
}

/** 路上某個長度的位置和方向。 */
export function onTrail({ points, reach, length }: Trail, along: number) {
  const s = Math.min(length, Math.max(0, along))
  let i = 1
  while (i < reach.length - 1 && reach[i] < s) i++
  const [a, b] = [points[i - 1], points[i]], t = (s - reach[i - 1]) / Math.max(0.001, reach[i] - reach[i - 1])
  return { x: lerp(a[0], b[0], t), z: lerp(a[1], b[1], t), heading: Math.atan2(b[0] - a[0], -(b[1] - a[1])) }
}
