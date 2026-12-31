import type { BoardId, Sport } from './carve'
import { dailyEvent, dayIn } from './daily'
import type { Resort, Run, Start } from './resort'
import type { ResortId } from './resorts'
import { clamp, createRandom } from './terrain'
import { say } from '../text'

/** 競速的賽道：在一條真實的滑道上插旗門。規則和畫面都用這裡算出來的位置。 */

/** 競速的項目。旗門愈密，彎愈小、速度愈慢：迴轉最密，超級大迴轉最開。 */
export type Discipline = 'sl' | 'gs' | 'sg'
/** 每種項目最拿手的雪板；測試會確認它真的最快 */
export const NATURAL: Record<Sport, Record<Discipline, BoardId>> = { ski: { sl: 'sl', gs: 'gs', sg: 'dh' }, board: { sl: 'psl', gs: 'pgs', sg: 'pgs' } }

/** 一場比賽的設定。 */
export interface RaceEvent {
  id: string
  resort: ResortId
  /** 用哪一條滑道，寫滑道的名稱 */
  run: string
  name: string
  kind: Discipline
  /** 每一門相隔幾公尺，以及轉彎那支旗離滑道中線幾公尺；愈密、愈偏，彎就愈急 */
  gap: number
  offset: number
  /** 只用滑道的一段：從頂端往下幾公尺開始、長幾公尺；沒寫就是一整條 */
  from?: number
  span?: number
  /** 有種子的話，間隔和偏移會一段緊、一段鬆，第一門在哪一邊也不一定；沒寫就每一門都一樣，從右邊開始 */
  seed?: number
}

export const EVENTS: RaceEvent[] = [
  { id: 'naeba-gs', resort: 'naeba', run: '男子大迴轉', get name() { return say.names.events['naeba-gs'] }, kind: 'gs', gap: 34, offset: 5.2 },
]
/** 依 id 找賽道，哪一天的每日賽道都找得到。 */
export function findEvent(id: string): RaceEvent | null {
  const day = dayIn(id)
  return day === null ? EVENTS.find((e) => e.id === id) ?? null : dailyEvent(day)
}
/** 漏一門加幾秒。一門都不過、直直滑下去只要 24 到 30 秒，罰得太輕就會比認真過門還划算 */
export const MISS_PENALTY = 5

export interface Spot { x: number; z: number }
/** 橫過賽道的一條線：中央的位置，以及賽道在這裡的方向。 */
export interface Line extends Spot { heading: number }
/** 一門有兩支旗，要從中間穿過去。side 是旗門在中線的哪一邊：1 右、-1 左。 */
export interface Gate extends Line {
  side: 1 | -1
  /** 靠中線的那支旗離中線幾公尺 */
  offset: number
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
/** 有種子的賽道，節奏最多變化幾成、大約每幾門從緊到鬆一次，以及每一門自己的小變化 */
const RHYTHM = 0.13
const BARS = 11
const JITTER = 0.05
/** 外側的旗子離滑道邊緣至少多遠；滑道轉彎的地方，邊緣會比直的地方窄一點 */
const MARGIN = 0.8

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

/** 照設定插好旗門，左右交替。 */
export function layTrack(resort: Resort, event: RaceEvent): Track {
  const run = resort.runs.filter((r) => r.name === event.run).sort((a, b) => b.length - a.length)[0]
  const along = (event.from ?? 0) + TOP, end = Math.min(run.length - TAIL, along + (event.span ?? Infinity)), gates: Gate[] = []
  const random = event.seed === undefined ? null : createRandom(event.seed), phase = random ? random() * Math.PI * 2 : 0
  const first = random && random() < 0.5 ? -1 : 1, jitter = () => (random ? (random() * 2 - 1) * JITTER : 0)
  for (let s = along + LEAD; s <= end - RUN_OUT;) {
    // 緊的時候又密又偏，鬆的時候相反
    const tight = random ? Math.sin(phase + (gates.length / BARS) * Math.PI * 2) * RHYTHM : 0
    const { x, z, heading } = centreOf(resort, run, s), side = gates.length % 2 ? (-first as 1 | -1) : first
    const offset = Math.min(event.offset * (1 + tight + jitter()), run.width - GATE_WIDTH - MARGIN)
    const at = (d: number) => ({ x: x + Math.cos(heading) * side * d, z: z + Math.sin(heading) * side * d })
    gates.push({ ...at(offset + GATE_WIDTH / 2), heading, side, offset, inner: at(offset), outer: at(offset + GATE_WIDTH) })
    s += event.gap * (1 - tight + jitter())
  }
  const top = resort.pointOn(run, along), finish = centreOf(resort, run, end)
  const height = (p: Spot) => resort.heightAt(p.x, p.z)
  return {
    event, resort, run, gates, finish, length: end - along,
    start: { id: event.id, name: event.name, ja: run.ja, x: top.x, z: top.z, height: Math.round(resort.base + height(top)), drop: Math.round(height(top) - height(finish)), run, along, choices: [run] },
  }
}
