import type { Resort, Run, Start } from './resort'
import type { ResortId } from './resorts'
import { clamp } from './terrain'

/** 競速的賽道：在一條真實的滑道上插旗門。規則和畫面都用這裡算出來的位置。 */

/** 一場比賽的設定。 */
export interface RaceEvent {
  id: string
  resort: ResortId
  /** 用哪一條滑道，寫滑道的名稱 */
  run: string
  name: string
  /** 每一門相隔幾公尺，以及轉彎那支旗離滑道中線幾公尺；愈密、愈偏，彎就愈急 */
  gap: number
  offset: number
}

export const EVENTS: RaceEvent[] = [
  { id: 'naeba-gs', resort: 'naeba', run: '男子大迴轉', name: '男子大迴轉', gap: 34, offset: 5.2 },
]
export const findEvent = (id: string) => EVENTS.find((e) => e.id === id) ?? null
/** 漏一門加幾秒。一門都不過、直直滑下去只要 24 到 30 秒，罰得太輕就會比認真過門還划算 */
export const MISS_PENALTY = 5

export interface Spot { x: number; z: number }
/** 橫過賽道的一條線：中央的位置，以及賽道在這裡的方向。 */
export interface Line extends Spot { heading: number }
/** 一門有兩支旗，要從中間穿過去。side 是旗門在中線的哪一邊：1 右、-1 左。 */
export interface Gate extends Line {
  side: 1 | -1
  /** 靠中線的那支，貼著它轉最快；outer 是外側那支 */
  inner: Spot
  outer: Spot
}
export interface Track {
  event: RaceEvent
  resort: Resort
  run: Run
  /** 出發的地方，寫成雪場起點的樣子，自由滑的規則才能直接用 */
  start: Start
  gates: Gate[]
  finish: Line
  length: number
}

/** 起點離滑道頂端、終點離滑道盡頭各多遠 */
const TOP = 10
const TAIL = 18
/** 出發後多遠才有第一門；最後一門到終點至少留這麼多 */
const LEAD = 24
const RUN_OUT = 22
/** 兩支旗之間多寬 */
export const GATE_WIDTH = 6.4
/** 身體蹭到旗子還是算過門 */
const BRUSH = 0.35
/** 滑道的折線每段都有小折角，前後平均這麼遠，旗門才不會歪 */
const SMOOTH = 12

/** 在 line 這條橫線的前方多遠（負值是還沒到），以及偏離中央多少（右邊為正）。 */
export function relative({ x, z, heading }: Line, at: Spot) {
  const dx = at.x - x, dz = at.z - z, sin = Math.sin(heading), cos = Math.cos(heading)
  return { beyond: dx * sin - dz * cos, aside: dx * cos + dz * sin }
}
/** 在旗門這條線上偏離中央這麼多，算不算從兩支旗中間過。 */
export const through = (aside: number) => Math.abs(aside) <= GATE_WIDTH / 2 + BRUSH

/** 滑道中線上的一點，方向取前後的平均。 */
export function centreOf(resort: Resort, run: Run, along: number): Line {
  let x = 0, z = 0, n = 0
  for (let d = -SMOOTH; d <= SMOOTH; d += 3, n++) {
    const p = resort.pointOn(run, clamp(along + d, 0, run.length))
    x += p.x
    z += p.z
  }
  const a = resort.pointOn(run, along - SMOOTH), b = resort.pointOn(run, along + SMOOTH)
  return { x: x / n, z: z / n, heading: Math.atan2(b.x - a.x, -(b.z - a.z)) }
}

/** 照設定插好旗門：左右交替，第一門在右邊。 */
export function layTrack(resort: Resort, event: RaceEvent): Track {
  const run = resort.runs.filter((r) => r.name === event.run).sort((a, b) => b.length - a.length)[0]
  const end = run.length - TAIL, gates: Gate[] = []
  for (let s = TOP + LEAD; s <= end - RUN_OUT; s += event.gap) {
    const { x, z, heading } = centreOf(resort, run, s), side = gates.length % 2 ? -1 : 1
    const at = (d: number) => ({ x: x + Math.cos(heading) * side * d, z: z + Math.sin(heading) * side * d })
    gates.push({ ...at(event.offset + GATE_WIDTH / 2), heading, side, inner: at(event.offset), outer: at(event.offset + GATE_WIDTH) })
  }
  const top = resort.pointOn(run, TOP), finish = centreOf(resort, run, end)
  const height = (p: Spot) => resort.heightAt(p.x, p.z)
  return {
    event, resort, run, gates, finish, length: end - TOP,
    start: { id: event.id, name: event.name, ja: run.ja, x: top.x, z: top.z, height: Math.round(resort.base + height(top)), drop: Math.round(height(top) - height(finish)), run, along: TOP, choices: [run] },
  }
}
