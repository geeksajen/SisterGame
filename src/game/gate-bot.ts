import { findBoard, glide, gripAt, tightest, type Board, type BoardId, type Glide } from './carve'
import { SKID } from './carve-ride'
import { Flow, LIVELY, RACE, SNAPPY } from './flow'
import { GateRide } from './gate-ride'
import { centreOf, GATE_WIDTH, type Track } from './gates'
import type { Input, JumpMode, SimEvent } from './skater'
import { clamp } from './terrain'

/**
 * 只給測試用：會按按鍵過旗門的假人。
 * 只能按左右、上、下，和真人一樣；每次先在腦中試滑幾種按法，再挑最好的那一種。
 */

export interface Style {
  /** 多久做一次決定、往前想幾秒 */
  react: number
  horizon: number
  /** 過彎的速度抓極限的幾成 */
  margin: number
  /** 跟著走線跟得多緊 */
  track: number
  /** 不會短按，只會按到底再放；也不會用低姿 */
  plain: boolean
}
/** 新手：反應慢，直直衝向下一門，按了就按到底 */
export const NOVICE: Style = { react: 0.32, horizon: 1, margin: 0.75, track: 0.06, plain: true }
/** 滑過幾趟的人：會短按、會蹲低 */
export const REGULAR: Style = { react: 0.18, horizon: 1.1, margin: 0.9, track: 0.12, plain: false }

export const DT = 1 / 60
export const idle: Input = { steer: 0, up: false, down: false, jump: false }

/** 走線上每隔 STEP 公尺一點。aside 是離滑道中線多遠，half 是滑道還剩多寬。 */
export interface Path { x: number[]; z: number[]; heading: number[]; curve: number[]; at: number[]; slope: number[]; aside: number[]; half: number }
/** 滑道中線上的點，以及每一門在第幾點。 */
export interface Lane { x: number[]; z: number[]; cos: number[]; sin: number[]; gates: number[]; half: number }
export const STEP = 2
/** 在腦中試滑時，每一步幾秒 */
const THINK = 1 / 18

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

export function laneOf({ resort, run, start, length, gates }: Track): Lane {
  const points = Array.from({ length: Math.floor(length / STEP) + 1 }, (_, i) => centreOf(resort, run, start.along + i * STEP))
  const nearest = (x: number, z: number) => points.reduce((best, p, i) => (Math.hypot(p.x - x, p.z - z) < Math.hypot(points[best].x - x, points[best].z - z) ? i : best), 0)
  return {
    x: points.map((p) => p.x), z: points.map((p) => p.z), cos: points.map((p) => Math.cos(p.heading)), sin: points.map((p) => Math.sin(p.heading)),
    gates: gates.map((g) => { const wide = g.side * (g.offset + GATE_WIDTH / 2); return nearest(g.x - Math.cos(g.heading) * wide, g.z - Math.sin(g.heading) * wide) }), half: run.width - 1.2,
  }
}

/** 把每一點離中線多遠換成真正的走線。 */
export function pathOf(track: Track, lane: Lane, aside: number[]): Path {
  const { resort } = track, last = aside.length - 1
  const x = aside.map((o, i) => lane.x[i] + lane.cos[i] * o), z = aside.map((o, i) => lane.z[i] + lane.sin[i] * o)
  const at = [0]
  for (let i = 1; i <= last; i++) at.push(at[i - 1] + Math.hypot(x[i] - x[i - 1], z[i] - z[i - 1]))
  const span = (i: number, d: number) => [Math.max(0, i - d), Math.min(last, i + d)]
  const heading = x.map((_, i) => { const [a, b] = span(i, 1); return Math.atan2(x[b] - x[a], -(z[b] - z[a])) })
  const height = x.map((v, i) => resort.heightAt(v, z[i]))
  return {
    x, z, at, heading, aside, half: lane.half,
    curve: x.map((_, i) => { const [a, b] = span(i, 1); return wrap(heading[b] - heading[a]) / Math.max(0.1, at[b] - at[a]) }),
    slope: x.map((_, i) => { const [a, b] = span(i, 2); return (height[a] - height[b]) / Math.max(0.1, at[b] - at[a]) }),
  }
}

/** 從每一門離內側旗子 cut 公尺的地方過，中間照 ease 的樣子連起來。 */
const link = (cut: number, ease: (t: number) => number) => (track: Track, lane: Lane) => {
  const aside = new Array<number>(lane.x.length).fill(0)
  let from = 0, before = 0
  for (const [n, to] of lane.gates.entries()) {
    const { side, offset } = track.gates[n], target = side * (offset + cut)
    for (let i = from; i <= to; i++) aside[i] = before + (target - before) * ease((i - from) / Math.max(1, to - from))
    from = to
    before = target
  }
  return pathOf(track, lane, aside)
}
/** 不會挑線的人：旗門之間直直連過去。 */
export const straight = link(1.5, (t) => t)
/** 會挑線的人：用圓滑的弧線連過去，貼著內側的旗子過。 */
export const curved = link(1, (t) => (1 - Math.cos(Math.PI * t)) / 2)

/** 每一點最快能多快：先看彎有多急，再往回推煞車要多遠。toe 是單板的前刃在哪一邊，往另一邊轉要慢一點。 */
function limits(path: Path, b: Board, margin: number, toe: number) {
  const fast = path.curve.map((bend, i) => {
    const near = path.curve.slice(Math.max(0, i - 2), i + 3)
    const curve = Math.max(1e-4, near.reduce((sum, k) => sum + Math.abs(k), 0) / near.length)
    const share = 0.96 * (curve > tightest(b) ? 0.55 : 1) * (bend * toe < 0 ? b.heel : 1)
    let v = 60
    while (v > 4 && v * v * curve > gripAt(b, v) * share) v -= 0.5
    return v * margin
  })
  for (let i = fast.length - 2; i >= 0; i--) fast[i] = Math.min(fast[i], Math.sqrt(fast[i + 1] ** 2 + 2 * Math.max(1.2, 7.5 - 11 * path.slope[i]) * (path.at[i + 1] - path.at[i])))
  return fast
}

/** 按法：先按 first 到 t1 秒，換成 then 到 t2 秒，再放開。 */
type Keys = [first: number, then: number, t1: number, t2: number]
const SIMPLE: Keys[] = [[0, 0, 9, 9], [1, 1, 9, 9], [-1, -1, 9, 9], [1, 0, 0.4, 9], [-1, 0, 0.4, 9], [0, 1, 0.4, 9], [0, -1, 0.4, 9]]
const SKILLED: Keys[] = SIMPLE.slice(0, 3)
for (const t of [0.11, 0.25, 0.5]) {
  SKILLED.push([1, 0, t, 9], [-1, 0, t, 9])
  for (const long of [0.35, 0.75]) SKILLED.push([1, -1, t, t + long], [-1, 1, t, t + long], [0, 1, t, t + long], [0, -1, t, t + long])
}

const copy = (s: Glide): Glide => ({ x: s.x, z: s.z, speed: s.speed, heading: s.heading, slip: s.slip, edge: s.edge, tuck: s.tuck, load: 0, bite: 0, scrub: 0, sweep: s.sweep, facing: s.facing, toe: s.toe })

/** 滑完一趟，回傳最後的狀態和路上發生的事。 */
export function race(track: Track, board: BoardId, style: Style, { jumpMode = 'instant' as JumpMode, limit = 150, path = null as Path | null, lane = laneOf(track), watch = null as ((r: GateRide, input: Input) => void) | null } = {}) {
  const ride = new GateRide(track, board, jumpMode), events: SimEvent[] = []
  const line = path ?? straight(track, lane), b = findBoard(board), fast = limits(line, b, style.margin, ride.toe)
  const lively = { ...b, quick: b.quick * SNAPPY }
  const step = (input: Input) => {
    ride.update(DT, input)
    events.push(...ride.events)
    ride.events = []
    watch?.(ride, input)
  }
  ride.go()
  while (ride.countdown > 0) step(idle)

  const count = line.x.length, steps = Math.round(style.horizon / THINK)
  /** 越過中線上第 i 點了沒，以及離中線多遠 */
  const beyond = (s: Glide, i: number) => (s.x - lane.x[i]) * lane.sin[i] - (s.z - lane.z[i]) * lane.cos[i] > 0
  const aside = (s: Glide, i: number) => (s.x - lane.x[i]) * lane.cos[i] + (s.z - lane.z[i]) * lane.sin[i]

  /** 在腦中照這個按法滑一段，回傳有多糟；已經比 low 糟就不用想完。 */
  const imagine = ([first, then, until, end]: Keys, up: boolean, brake: boolean, here: number, low: number) => {
    // 換邊會往前彈、下一刃壓得比較快，想的時候也要算進去
    const t = copy(ride), flow = Object.assign(new Flow(), ride.flow), greed = style.plain ? 0.05 : 0.12, slope = track.resort.slopeAt(ride.x, ride.z)
    let j = here, q = ride.next, bad = 0, out = 0
    const most = steps * THINK * 45 * greed + 84 * greed
    for (let m = 0; m < steps; m++) {
      const at = m * THINK, steer = at < until ? first : at < end ? then : 0
      const down = brake && at < 0.3, { heading } = t
      glide(t, flow.snap > 0 ? lively : b, THINK, { steer, up, down }, 0, { ...slope, deep: clamp(out / 7, 0, 1) })
      t.speed += flow.step(THINK, steer, t.heading - heading, Math.abs(t.slip) > SKID, t.speed > LIVELY && !down, RACE).push * clamp((38 - t.speed) / 14, 0, 1)
      while (j < count - 2 && beyond(t, j + 1)) j++
      const o = aside(t, j), off = Math.abs(o - line.aside[j])
      out = Math.abs(o) - lane.half
      if (out > 0) bad += (0.4 + out) * 1.7
      if (off > 0.4) bad += Math.min(9, (off - 0.4) ** 2) * style.track
      // 橫著走或往回繞很糟：漏了就漏了，要繼續往下
      if (Math.sin(t.heading) * lane.sin[j] + Math.cos(t.heading) * lane.cos[j] < 0.2) bad += 12
      for (; q < lane.gates.length && j >= lane.gates[q]; q++) {
        const { side, offset } = track.gates[q], reach = aside(t, lane.gates[q]) * side
        const over = Math.max(offset + 0.12 - reach, reach - offset - GATE_WIDTH + 0.4)
        if (over > 0) bad += 90 + Math.min(3, over) * 30
      }
      if (bad - most > low) return Infinity
    }
    const turned = 1 - Math.cos(t.heading - line.heading[j]), rush = Math.max(0, t.speed - fast[j])
    return bad + turned * Math.max(5, t.speed) * 1.8 + Math.max(0, 5 - t.speed) * 2 + rush * rush * 0.45 - (line.at[j] - line.at[here]) * greed - t.speed * greed * 1.4
  }

  let i = 0, clock = 0, since = 0, best: Keys = SIMPLE[0], up = false, down = false
  while (!ride.finished && ride.time < limit) {
    while (i < count - 2 && beyond(ride, i + 1)) i++
    clock -= DT
    since += DT
    if (clock <= 0) {
      clock = style.react
      since = 0
      let low = Infinity, soon = Infinity
      for (let q = i; q < count && line.at[q] < line.at[i] + ride.speed * 1.4; q++) soon = Math.min(soon, fast[q])
      const mayBrake = ride.speed > 7 && (ride.speed > soon * 0.88 || down), mayTuck = !style.plain && Math.abs(ride.edge) < 0.8
      for (const keys of style.plain ? SIMPLE : SKILLED) {
        for (const [tuck, brake] of [[false, false], [true, false], [false, true]]) {
          if ((tuck && !mayTuck) || (brake && !mayBrake)) continue
          const bad = imagine(keys, tuck, brake, i, low)
          if (bad >= low) continue
          low = bad
          best = keys
          up = tuck
          down = brake
        }
      }
    }
    step({ steer: since < best[2] ? best[0] : since < best[3] ? best[1] : 0, up, down, jump: false })
  }
  return { ride, events }
}
