import { clamp, hash2, lerp } from './terrain'

/**
 * 真實滑雪場的地形、滑道、纜車與樹林。規則與畫面都從這裡取高度。
 * 座標單位是公尺：x 向東、z 向南，原點在範圍中心；y 是高於資料最低點的高度。
 * 資料檔由 tools/build-resort.mjs 產生。
 */

export type Point = [number, number]
export type Level = 'easy' | 'intermediate' | 'advanced'

interface RunData {
  name: string
  ja: string
  level: Level
  /** 半寬 */
  width: number
  /** 每個點的半寬；整條一樣寬的沒有。用 Resort.widthAt 讀 */
  widths?: number[]
  path: Point[]
}
/** 樹林區：不整地，樹比較疏，可以穿過去；find 是林間空地上的小發現 */
interface GroveData extends RunData { find: { name: string; x: number; z: number } }
/** 整片壓過的大雪坡：path 是邊界，trees 是中間留著的樹叢，都頭尾相接 */
interface SlopeData { path: Point[]; trees?: Point[][] }
interface Grid { cell: number; cols: number; rows: number; heights: string; forest: string }
export interface ResortData extends Grid {
  id: string
  name: string
  /** y = 0 的海拔 */
  base: number
  /** 遊玩範圍外的低解析度遠景 */
  far: Grid
  runs: RunData[]
  slopes?: SlopeData[]
  groves?: GroveData[]
  /** both 代表山上也能搭下來 */
  lifts: { name: string; kind: 'gondola' | 'chair'; both?: boolean; path: Point[] }[]
  starts: { id: string; name: string; ja: string; x: number; z: number; run: number; index: number; choices: number[]; height: number }[]
  /** 每個山腳（或只能搭纜椅離開的谷底）各一條終點線 */
  finishes: Point[][]
  buildings: { height: number; path: Point[] }[]
  /** 可以走進去的飯店，大門在牆上的位置與朝外的方向 */
  hotel?: { name: string; x: number; z: number; heading: number }
}

export interface Run extends RunData {
  id: number
  /** 路線全長 */
  length: number
  /** 從起點到每個點的長度 */
  reach: number[]
  /** 最晚要在這個長度以前岔出去，之後是死路；一路通到山下的等於全長 */
  through: number
}
/** 開放穿樹的樹林區。形狀和滑道一樣是一條有寬度的路線，但不算滑道：雪沒有壓過，樹之間要自己找路。 */
export interface Grove extends Run { find: GroveData['find'] }
export interface Slope extends Required<SlopeData> { edges: Float64Array; clumps: Float64Array; minX: number; maxX: number; minZ: number; maxZ: number }
export interface Start {
  id: string
  name: string
  ja: string
  x: number
  z: number
  /** 海拔與到山腳的落差 */
  height: number
  drop: number
  run: Run
  /** 出發點在 run 上的長度位置 */
  along: number
  /** 從這裡可以直接滑的滑道 */
  choices: Run[]
}
/** 從一個起點可以選的一條雪道：站在 along 的位置，朝 heading 滑出去。 */
export interface Way { run: Run; along: number; heading: number }
export interface Support { x: number; y: number; z: number; tower: boolean }
export interface Lift {
  name: string
  kind: 'gondola' | 'chair'
  supports: Support[]
  /** 從山下到每根柱子的纜繩長度 */
  reach: number[]
  length: number
  /** 雙向都能搭的纜椅，下山方向另外算一條；這裡是原本上山的那條 */
  reverse?: Lift
}
/** 搭車處：滑進來就能坐上 lift，到山上後從 start 接著滑。 */
export interface Dock {
  lift: Lift
  start: Start
  x: number
  z: number
  /** 朝山上的方向 */
  heading: number
  /** 車廂從纜繩的這個長度位置開始載客；車站蓋在建築裡的，要出了建築才算 */
  from: number
  /** 這裡是路的盡頭（山腳或死路），沒有要去別的地方就會停下來等 */
  last: boolean
}
/** 飯店的大門。x、z 是門前停下來的地方，door 是門在牆上的位置，heading 朝外。 */
export interface Hotel { name: string; x: number; z: number; heading: number; door: { x: number; z: number } }
export interface Building { height: number; path: Point[]; minX: number; maxX: number; minZ: number; maxZ: number }
export interface Tree { x: number; z: number; scale: number; rot: number; key: number }
export interface Post { x: number; z: number; radius: number; height: number }
export interface Station { x: number; z: number; rot: number; scale: number; color: number }

/** 沿著滑道往前會遇到的事：岔出去的滑道、滑道盡頭接到的下一條，或終點（run 為 null）。 */
export interface Junction {
  /** 在原本滑道上的長度位置 */
  at: number
  /** 往左、直走或往右 */
  side: -1 | 0 | 1
  run: Run | null
  /** 直走接上時，從 run 的哪裡開始 */
  along: number
}
/** 前方的路：每隔一段的雪面高度，以及路上會遇到的事。 */
export interface Outlook {
  /** 每 AHEAD_STEP 公尺一個高度，第一個是腳下 */
  heights: number[]
  junctions: { far: number; side: -1 | 0 | 1; run: Run | null; x: number; z: number }[]
}

/** 某個位置相對於一條滑道的關係。 */
export interface Nearby { run: Run; gap: number; along: number; left: number; width: number }

/** 離線段 a–b 不到 reach 公尺的地方不長樹；柱子和搭車處的 a、b 是同一點 */
interface Keepout { a: Point; b: Point; reach: number }

/** 樹木格點的間距 */
export const TREE_CELL = 6.6
/** 樹林最密的地方，每一格有樹的機率 */
const DENSE = 0.93
/** 樹林區每一格除了固定的樹，另外多長一棵的機率 */
const SPRIG = 0.12
/** 樹林區中間這麼寬（中線到兩側）不長樹，順著走一定過得去 */
export const GROVE_LANE = 3.4
/** 小發現四周多遠不長樹 */
const FIND_ROOM = 9
const HASH_CELL = 40
/** 查詢附近滑道時的最大範圍 */
export const REACH = 48
const TOWER_GAP = 90
/** 兩條纜繩各離中線多遠 */
export const ROPE_SIDE = 1.9
/** 纜車底下兩側這麼寬的範圍不長樹 */
const LIFT_SWATH = 6
/** 起點離雪道的入口不到這麼遠，就站到入口 */
const ENTRY = 45
/** 前方的路每隔幾公尺取一個高度 */
export const AHEAD_STEP = 10
/** 在飯店大門前多遠停下來 */
const PORCH = 5
/** 搭車處之間至少隔這麼遠，才分得出要搭哪一條 */
const DOCK_GAP = 28

const bytes = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0))
/** 解出以公寸為單位的高度。 */
function readHeights(g: Grid) {
  const view = new DataView(bytes(g.heights).buffer)
  return Float32Array.from({ length: g.cols * g.rows }, (_, i) => view.getUint16(i * 2, true) / 10)
}
function readBits(g: Grid) {
  const data = bytes(g.forest)
  return Uint8Array.from({ length: g.cols * g.rows }, (_, i) => (data[i >> 3] >> (i & 7)) & 1)
}
/** 點到線段的距離，以及最近點在線段上的比例。 */
function toSegment(x: number, z: number, a: Point, b: Point) {
  const dx = b[0] - a[0], dz = b[1] - a[1], size = dx * dx + dz * dz
  const t = size ? clamp(((x - a[0]) * dx + (z - a[1]) * dz) / size, 0, 1) : 0
  return { gap: Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t), t }
}

/** 把幾圈頭尾相接的邊界排成一條條線段，每條四個數字；整座山要查幾十萬次，用陣列才夠快。 */
const edgesOf = (rings: Point[][]) => Float64Array.from(rings.flatMap((ring) => ring.flatMap((b, i) => [...ring.at(i - 1)!, ...b])))
/** 離邊界多遠；在裡面（中間挖空的不算）是負值。 */
function toEdge(x: number, z: number, edges: Float64Array) {
  let near = Infinity, within = false
  for (let i = 0; i < edges.length; i += 4) {
    const ax = edges[i], az = edges[i + 1], dx = edges[i + 2] - ax, dz = edges[i + 3] - az, px = x - ax, pz = z - az
    const t = Math.min(1, Math.max(0, (px * dx + pz * dz) / (dx * dx + dz * dz))), ox = px - dx * t, oz = pz - dz * t
    near = Math.min(near, ox * ox + oz * oz)
    if (pz < 0 !== pz < dz && px < (pz / dz) * dx) within = !within
  }
  return within ? -Math.sqrt(near) : Math.sqrt(near)
}

/** 滑道第 i 段上某個比例位置的半寬。 */
const widthIn = ({ width, widths }: Run, i: number, t: number) => (widths ? lerp(widths[i - 1], widths[i], t) : width)

/** 纜繩上某個長度位置。上山的車廂在右側，下山的在左側。 */
export function onLift({ supports, reach, length }: Lift, along: number, side = ROPE_SIDE) {
  const s = clamp(along, 0, length)
  let n = 1
  while (n < reach.length - 1 && reach[n] < s) n++
  const a = supports[n - 1], b = supports[n]
  const t = (s - reach[n - 1]) / Math.max(0.01, reach[n] - reach[n - 1])
  const heading = Math.atan2(b.x - a.x, -(b.z - a.z))
  return {
    x: lerp(a.x, b.x, t) + Math.cos(heading) * side, y: lerp(a.y, b.y, t), z: lerp(a.z, b.z, t) + Math.sin(heading) * side,
    heading, grade: (b.y - a.y) / Math.max(0.01, Math.hypot(b.x - a.x, b.z - a.z)),
  }
}

/** 量出纜繩長度，組成一條纜車。 */
function strung(name: string, kind: Lift['kind'], supports: Support[]): Lift {
  const reach = [0]
  for (let i = 1; i < supports.length; i++) {
    const a = supports[i - 1], b = supports[i]
    reach.push(reach[i - 1] + Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z))
  }
  return { name, kind, supports, reach, length: reach.at(-1)! }
}

export class Resort {
  readonly id: string
  readonly name: string
  readonly base: number
  readonly halfX: number
  readonly halfZ: number
  readonly runs: Run[]
  readonly slopes: Slope[]
  readonly groves: Grove[]
  readonly lifts: Lift[]
  readonly starts: Start[]
  readonly stations: Station[]
  readonly docks: Dock[]
  readonly finishes: Point[][]
  readonly buildings: Building[]
  readonly hotel: Hotel | null
  readonly far: { cell: number; cols: number; rows: number; heights: Float32Array; forest: Uint8Array }

  private readonly cell: number
  private readonly cols: number
  private readonly rows: number
  private readonly heights: Float32Array
  private readonly forest: Uint8Array
  private readonly posts: Post[]
  /** 每一格附近的滑道線段，查詢時只要看一格 */
  private readonly hash = new Map<number, [Run, number][]>()
  /** 每一格附近不長樹的範圍。整座雪場有幾十萬棵樹要判斷，不能每棵都和所有柱子比一次 */
  private readonly keepouts = new Map<number, Keepout[]>()
  private readonly junctions = new Map<Run, Junction[]>()
  /** 每條滑道最後會滑到哪一條終點線；通不到山下的沒有 */
  private readonly goals = new Map<Run, Point[]>()

  constructor(data: ResortData) {
    this.id = data.id
    this.name = data.name
    this.base = data.base
    this.cell = data.cell
    this.cols = data.cols
    this.rows = data.rows
    this.halfX = ((data.cols - 1) * data.cell) / 2
    this.halfZ = ((data.rows - 1) * data.cell) / 2
    this.heights = readHeights(data)
    this.forest = readBits(data)
    this.far = { cell: data.far.cell, cols: data.far.cols, rows: data.far.rows, heights: readHeights(data.far), forest: readBits(data.far) }

    const measured = <T extends RunData>(r: T, id: number) => {
      const reach = [0]
      for (let i = 1; i < r.path.length; i++) reach.push(reach[i - 1] + Math.hypot(r.path[i][0] - r.path[i - 1][0], r.path[i][1] - r.path[i - 1][1]))
      return { ...r, id, reach, length: reach.at(-1)!, through: 0 }
    }
    this.runs = data.runs.map(measured)
    this.slopes = (data.slopes ?? []).map(({ path, trees = [] }) => {
      const xs = path.map((p) => p[0]), zs = path.map((p) => p[1])
      return { path, trees, edges: edgesOf([path, ...trees]), clumps: edgesOf(trees), minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) }
    })
    this.groves = (data.groves ?? []).map((g, i) => {
      const grove = measured(g, data.runs.length + i)
      return { ...grove, through: grove.length }
    })
    for (const run of this.runs) this.index(run)

    this.finishes = data.finishes

    this.findThrough()
    for (const run of [...this.runs, ...this.groves]) this.junctions.set(run, this.findJunctions(run))
    for (const run of [...this.runs, ...this.groves]) this.findGoal(run)

    this.buildings = data.buildings.map((b) => {
      const xs = b.path.map((p) => p[0]), zs = b.path.map((p) => p[1])
      return { ...b, minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) }
    })
    const { hotel } = data
    this.hotel = hotel ? {
      name: hotel.name, heading: hotel.heading, door: { x: hotel.x, z: hotel.z },
      x: hotel.x + Math.sin(hotel.heading) * PORCH, z: hotel.z - Math.cos(hotel.heading) * PORCH,
    } : null
    this.lifts = data.lifts.map(({ name, kind, path }) => {
      return strung(name, kind, this.supports(path, kind === 'gondola' ? 15 : 10))
    })
    this.stations = this.lifts.flatMap((l, i) => this.station(l.supports.at(-1)!, i))
    this.posts = [
      ...this.lifts.flatMap((l) => l.supports.filter((s) => s.tower).map((s) => ({ x: s.x, z: s.z, radius: 0.6, height: 9 }))),
      ...this.stations.map((s) => ({ x: s.x, z: s.z, radius: 2.5 * s.scale, height: 5 * s.scale })),
      ...this.groves.map(({ find }) => ({ x: find.x, z: find.z, radius: 0.9, height: 2.5 })),
    ]

    this.starts = data.starts.map((s) => {
      const run = this.runs[s.run]
      const foot = Math.min(...(this.goals.get(run) ?? this.finishes.flat()).map(([x, z]) => this.heightAt(x, z)))
      return {
        id: s.id, name: s.name, ja: s.ja, x: s.x, z: s.z, height: s.height, run, along: run.reach[s.index],
        drop: Math.round(this.heightAt(s.x, s.z) - foot), choices: s.choices.map((i) => this.runs[i]),
      }
    })

    // 並排的兩條纜椅只留一個搭車處；山上沒有滑道可滑的纜車不載客
    this.docks = []
    this.lifts.forEach((lift, i) => {
      const startAt = ({ x, z }: Support, reach: number) => this.starts.find((s) => Math.hypot(s.x - x, s.z - z) < reach)
      const [bottom, top] = [lift.supports[0], lift.supports.at(-1)!]
      if (!data.lifts[i].both) {
        const start = startAt(top, 5)
        if (start && !this.docks.some((d) => d.start === start)) this.docks.push(this.dock(lift, start))
        return
      }
      // 雙向的纜椅兩頭都能上車；山上那頭可以和旁邊的纜椅共用起點
      const up = startAt(top, 60), down = startAt(bottom, 5)
      if (up) this.docks.push(this.dock(lift, up))
      if (down) this.docks.push(this.dock({ ...strung(lift.name, lift.kind, [...lift.supports].reverse()), reverse: lift }, down))
    })

    for (const line of this.finishes) for (let i = 1; i < line.length; i++) this.keepOut(line[i - 1], line[i], 40)
    for (const p of this.posts) this.keepOut([p.x, p.z], [p.x, p.z], p.radius + 3)
    for (const d of this.docks) this.keepOut([d.x, d.z], [d.x, d.z], 16)
    for (const { find } of this.groves) this.keepOut([find.x, find.z], [find.x, find.z], FIND_ROOM)
    if (this.hotel) this.keepOut([this.hotel.x, this.hotel.z], [this.hotel.x, this.hotel.z], 16)
    for (const { supports: s } of this.lifts) this.keepOut([s[0].x, s[0].z], [s.at(-1)!.x, s.at(-1)!.z], LIFT_SWATH)
  }

  /** 把不長樹的範圍記到它碰得到的每一格。 */
  private keepOut(a: Point, b: Point, reach: number) {
    const cell = (v: number) => Math.floor(v / HASH_CELL), wide = reach + HASH_CELL * Math.SQRT1_2 + 0.01
    for (let cx = cell(Math.min(a[0], b[0]) - reach); cx <= cell(Math.max(a[0], b[0]) + reach); cx++) {
      for (let cz = cell(Math.min(a[1], b[1]) - reach); cz <= cell(Math.max(a[1], b[1]) + reach); cz++) {
        if (toSegment((cx + 0.5) * HASH_CELL, (cz + 0.5) * HASH_CELL, a, b).gap > wide) continue
        const key = cx * 4096 + cz, list = this.keepouts.get(key)
        if (list) list.push({ a, b, reach })
        else this.keepouts.set(key, [{ a, b, reach }])
      }
    }
  }

  // ---- 地形 ----
  /** 雪面高度。以三次 B-spline 平滑內插，坡度連續，滑起來不會一格一格。 */
  heightAt(x: number, z: number) {
    const { cols, rows, heights } = this
    const u = clamp((x + this.halfX) / this.cell, 0, cols - 1.001), v = clamp((z + this.halfZ) / this.cell, 0, rows - 1.001)
    const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j
    const a0 = (1 - a) ** 3 / 6, a1 = (4 - 6 * a * a + 3 * a ** 3) / 6, a3 = a ** 3 / 6, a2 = 1 - a0 - a1 - a3
    const b0 = (1 - b) ** 3 / 6, b1 = (4 - 6 * b * b + 3 * b ** 3) / 6, b3 = b ** 3 / 6, b2 = 1 - b0 - b1 - b3
    const i0 = Math.max(0, i - 1), i2 = Math.min(cols - 1, i + 1), i3 = Math.min(cols - 1, i + 2)
    const row = (r: number) => {
      const o = clamp(r, 0, rows - 1) * cols
      return heights[o + i0] * a0 + heights[o + i] * a1 + heights[o + i2] * a2 + heights[o + i3] * a3
    }
    return row(j - 1) * b0 + row(j) * b1 + row(j + 1) * b2 + row(j + 2) * b3
  }

  /** 沿著 heading 方向往前走一公尺會下降多少；負值代表上坡。 */
  gradeAlong(x: number, z: number, heading: number, span = 3) {
    const dx = Math.sin(heading) * span, dz = -Math.cos(heading) * span
    return (this.heightAt(x - dx, z - dz) - this.heightAt(x + dx, z + dz)) / (span * 2)
  }

  /** 雪面往東、往南，每公尺升高多少。 */
  slopeAt(x: number, z: number, span = 2.5) {
    return {
      east: (this.heightAt(x + span, z) - this.heightAt(x - span, z)) / (span * 2),
      south: (this.heightAt(x, z + span) - this.heightAt(x, z - span)) / (span * 2),
    }
  }

  /** 最陡的下坡方向與坡度。 */
  fallLine(x: number, z: number, span = 5) {
    const dx = this.heightAt(x - span, z) - this.heightAt(x + span, z)
    const dz = this.heightAt(x, z - span) - this.heightAt(x, z + span)
    return { heading: Math.atan2(dx, -dz), grade: Math.hypot(dx, dz) / (span * 2) }
  }

  /** 超出遊玩範圍的距離，負值代表還在裡面。 */
  outside(x: number, z: number) { return Math.max(Math.abs(x) - this.halfX, Math.abs(z) - this.halfZ) }

  // ---- 滑道 ----
  private index(run: Run) {
    for (let i = 1; i < run.path.length; i++) {
      const [a, b] = [run.path[i - 1], run.path[i]]
      const cell = (v: number) => Math.floor(v / HASH_CELL)
      for (let cx = cell(Math.min(a[0], b[0]) - REACH); cx <= cell(Math.max(a[0], b[0]) + REACH); cx++) {
        for (let cz = cell(Math.min(a[1], b[1]) - REACH); cz <= cell(Math.max(a[1], b[1]) + REACH); cz++) {
          const key = cx * 4096 + cz
          const list = this.hash.get(key)
          if (list) list.push([run, i])
          else this.hash.set(key, [[run, i]])
        }
      }
    }
  }
  private segments(x: number, z: number) {
    return this.hash.get(Math.floor(x / HASH_CELL) * 4096 + Math.floor(z / HASH_CELL)) ?? []
  }

  /** 附近的每一條滑道，各取最近的位置。 */
  near(x: number, z: number): Nearby[] {
    const found = new Map<Run, Nearby>()
    for (const [run, i] of this.segments(x, z)) {
      const { gap, t } = toSegment(x, z, run.path[i - 1], run.path[i])
      if (gap > REACH || gap >= (found.get(run)?.gap ?? Infinity)) continue
      const along = lerp(run.reach[i - 1], run.reach[i], t)
      found.set(run, { run, gap, along, left: run.length - along, width: widthIn(run, i, t) })
    }
    return [...found.values()]
  }

  /** 從山腳往回推，標出每條滑道滑到哪裡之前都還通得到山下。 */
  private findThrough() {
    const exits = (x: number, z: number, own: Run, reach: number) =>
      this.near(x, z).some((n) => n.run !== own && n.gap < reach && n.run.through - n.along > 40)
    for (let changed = true; changed;) {
      changed = false
      for (const run of this.runs) {
        for (let s = run.length; s > run.through; s -= 10) {
          const p = this.pointOn(run, s)
          const end = s === run.length
          if (!(end && this.toFinish(p.x, p.z).gap < 60) && !exits(p.x, p.z, run, end ? REACH : 12)) continue
          run.through = s
          changed = true
          break
        }
      }
    }
  }

  /** 一條滑道沿路會遇到的岔路，最後一項是盡頭（死路則沒有）。 */
  private findJunctions(run: Run): Junction[] {
    let end: Junction | null = null
    for (let s = 0; s <= run.length && !end; s += 4) {
      const p = this.pointOn(run, s)
      if (this.toFinish(p.x, p.z).gap < 4) end = { at: s, side: 0, run: null, along: 0 }
    }
    if (!end && run.through > 0) {
      const p = this.pointOn(run, run.through)
      const all = this.near(p.x, p.z).filter((n) => n.run !== run && n.run.through - n.along > 40).sort((a, b) => a.gap - b.gap)
      // 盡頭同時接到好幾條時，接方向最順的，和放開方向鍵會滑進去的那條一致
      const turn = (n: Nearby) => -Math.cos(this.pointOn(n.run, n.along + 12).heading - p.heading)
      const next = all.filter((n) => n.gap < all[0].gap + 0.5).sort((a, b) => turn(a) - turn(b))[0]
      if (next) end = { at: run.through, side: 0, run: next.run, along: next.along }
    }
    const forks: Junction[] = []
    for (const other of [...this.runs, ...this.groves]) {
      if (other === run || !other.name) continue
      const [x, z] = other.path[0]
      const here = this.near(x, z).find((n) => n.run === run)
      if (!here || here.gap > 30 || here.along < 1 || here.along > (end?.at ?? run.length) - 25) continue
      // 岔開 60 公尺後在原本滑道的哪一邊
      const a = this.pointOn(other, 60), b = this.pointOn(run, here.along + 60)
      const right = Math.cos(b.heading) * (a.x - b.x) + Math.sin(b.heading) * (a.z - b.z)
      forks.push({ at: here.along, side: right < 0 ? -1 : 1, run: other, along: 0 })
    }
    forks.sort((a, b) => a.at - b.at)
    return end ? [...forks, end] : forks
  }

  /** 滑道的盡頭：接到下一條，或到了終點（run 為 null）；死路則是 null。 */
  ending(run: Run) { return this.junctions.get(run)!.find((j) => j.side === 0) ?? null }

  /** 一路接著滑下去會到哪一條終點線。 */
  private findGoal(run: Run) {
    let at = run
    for (let legs = 0; legs < 20; legs++) {
      const end = this.ending(at)
      if (!end) return
      if (end.run) {
        at = end.run
        continue
      }
      const { x, z } = this.pointOn(at, end.at)
      const gap = (line: Point[]) => Math.min(...line.slice(1).map((b, i) => toSegment(x, z, line[i], b).gap))
      this.goals.set(run, this.finishes.reduce((a, b) => (gap(b) < gap(a) ? b : a)))
      return
    }
  }

  /** 從滑道上某個位置往前看 reach 公尺，滑道接到下一條時跟著接過去，到終點為止。 */
  outlook(run: Run, along: number, reach: number): Outlook {
    const heights: number[] = [], junctions: Outlook['junctions'] = []
    let from = along, before = 0
    for (let legs = 0; legs < 8 && before < reach; legs++) {
      const list = this.junctions.get(run)!
      const end = list.find((j) => j.side === 0 && j.at > from)
      const leg = Math.min(reach - before, (end?.at ?? run.length) - from)
      while (heights.length * AHEAD_STEP <= before + leg) {
        const p = this.pointOn(run, from + heights.length * AHEAD_STEP - before)
        heights.push(this.heightAt(p.x, p.z))
      }
      const meet = ({ at, side, run: other }: Junction) => {
        const { x, z } = this.pointOn(run, at)
        junctions.push({ far: before + at - from, side, run: other, x, z })
      }
      for (const j of list) if (j.side && j.at > from && j.at - from <= leg) meet(j)
      if (!end || end.at - from > leg) break
      // 沒有名稱的是接駁的短路，路牌上不用寫
      if (!end.run || end.run.name) meet(end)
      before += leg
      if (!end.run) break
      run = end.run
      from = end.along
    }
    return { heights, junctions }
  }

  /** 離整理過的雪面（滑道和大雪坡）邊緣多遠；0 以下代表就在上面，附近沒有時是 Infinity。 */
  clearance(x: number, z: number) { return Math.min(this.offRun(x, z), this.offSlope(x, z)) }

  /** 離大雪坡的邊緣多遠，負值在裡面；中間的樹叢不算在裡面。 */
  private offSlope(x: number, z: number) {
    let best = Infinity
    for (const s of this.slopes) {
      if (x < s.minX - REACH || x > s.maxX + REACH || z < s.minZ - REACH || z > s.maxZ + REACH) continue
      const gap = toEdge(x, z, s.edges)
      if (gap < REACH) best = Math.min(best, gap)
    }
    return best
  }

  /** 在大雪坡中間的樹叢裡。 */
  private inClump(x: number, z: number) {
    return this.slopes.some((s) => s.trees.length > 0 && x > s.minX && x < s.maxX && z > s.minZ && z < s.maxZ && toEdge(x, z, s.clumps) < 0)
  }

  /** 離滑道邊緣多遠，不管大雪坡；0 以下代表在滑道上，附近沒有滑道時是 Infinity。 */
  offRun(x: number, z: number) {
    let best = Infinity
    for (const [run, i] of this.segments(x, z)) {
      const { gap, t } = toSegment(x, z, run.path[i - 1], run.path[i])
      best = Math.min(best, gap - widthIn(run, i, t))
    }
    return best
  }

  /** 在哪個樹林區裡：離中線多遠、滑了多長。整理過的滑道上不算，要另外看 clearance。 */
  groveAt(x: number, z: number) {
    for (const grove of this.groves) {
      let best = { gap: Infinity, along: 0, width: 0 }
      for (let i = 1; i < grove.path.length; i++) {
        const [a, b] = [grove.path[i - 1], grove.path[i]]
        const { gap, t } = toSegment(x, z, a, b)
        if (gap < best.gap) best = { gap, along: lerp(grove.reach[i - 1], grove.reach[i], t), width: widthIn(grove, i, t) }
        // 還很遠，不用逐段看
        else if (i === 1 && gap > grove.length + REACH * 2) break
      }
      if (best.gap < best.width) return { grove, ...best }
    }
    return null
  }

  /** 滑道上某個長度位置在哪一段（從 1 算起），以及在那一段的比例。 */
  private segmentAt(run: Run, along: number) {
    const s = clamp(along, 0, run.length)
    // 第一個長度不小於 s 的點，用二分搜尋；每一幀要查上百次
    let i = 1, last = run.path.length - 1
    while (i < last) {
      const mid = (i + last) >> 1
      if (run.reach[mid] < s) i = mid + 1
      else last = mid
    }
    return { i, t: (s - run.reach[i - 1]) / Math.max(0.001, run.reach[i] - run.reach[i - 1]) }
  }

  /** 滑道在某個長度位置的半寬。 */
  widthAt(run: Run, along: number) {
    if (!run.widths) return run.width
    const { i, t } = this.segmentAt(run, along)
    return widthIn(run, i, t)
  }

  /** 滑道上某個長度位置的座標與前進方向。 */
  pointOn(run: Run, along: number) {
    const { i, t } = this.segmentAt(run, along), a = run.path[i - 1], b = run.path[i]
    return { x: lerp(a[0], b[0], t), z: lerp(a[1], b[1], t), heading: Math.atan2(b[0] - a[0], -(b[1] - a[1])) }
  }

  /** 到終點線最近的點。指定 run 時，只看那條滑道會滑到的終點線。 */
  toFinish(x: number, z: number, run: Run | null = null) {
    const goal = run && this.goals.get(run)
    let best = { gap: Infinity, x: 0, z: 0 }
    for (const line of goal ? [goal] : this.finishes) {
      for (let i = 1; i < line.length; i++) {
        const a = line[i - 1], b = line[i]
        const { gap, t } = toSegment(x, z, a, b)
        if (gap < best.gap) best = { gap, x: lerp(a[0], b[0], t), z: lerp(a[1], b[1], t) }
      }
    }
    return best
  }

  /**
   * 站在起點時可以選哪幾條雪道，由左到右。每條都站在它自己的入口，
   * 不用先滑下去才發現別條的入口在上面。
   */
  waysFrom(start: Start): Way[] {
    const { x, z } = start
    const ways = start.choices.filter((r) => r.name).map((run): Way => {
      const here = this.near(x, z).find((n) => n.run === run)?.along ?? 0
      // 入口就在附近的，從入口開始滑
      const along = here < ENTRY ? 0 : here
      const a = this.pointOn(run, along), b = this.pointOn(run, along + 45)
      return { run, along, heading: Math.atan2(b.x - a.x, -(b.z - a.z)) }
    })
    const middle = Math.atan2(ways.reduce((sum, w) => sum + Math.sin(w.heading), 0), ways.reduce((sum, w) => sum + Math.cos(w.heading), 0))
    const aside = (w: Way) => Math.atan2(Math.sin(w.heading - middle), Math.cos(w.heading - middle))
    return ways.sort((a, b) => aside(a) - aside(b))
  }

  // ---- 搭車處 ----
  /** 最近的搭車處；clear 為 true 時，先找直直滑過去不會撞到房子的。 */
  nearestDock(x: number, z: number, clear = false) {
    let best = { dock: this.docks[0], gap: Infinity, cost: Infinity }
    for (const dock of this.docks) {
      const gap = Math.hypot(dock.x - x, dock.z - z)
      const cost = gap + (clear && gap < 400 && !this.sees(x, z, dock.x, dock.z) ? 400 : 0)
      if (cost < best.cost) best = { dock, gap, cost }
    }
    return best
  }

  /** 兩點之間沒有房子或柱子。 */
  private sees(ax: number, az: number, bx: number, bz: number) {
    const count = Math.ceil(Math.hypot(bx - ax, bz - az) / 3)
    for (let i = 0; i <= count; i++) {
      const x = lerp(ax, bx, i / count), z = lerp(az, bz, i / count)
      if (this.buildingAt(x, z) || this.postAt(x, z, 1)) return false
    }
    return true
  }

  /** 在纜車的山下端附近，找最近一塊空地當搭車處。山腳的要在終點線外側，才會先抵達再搭車。 */
  private dock(lift: Lift, start: Start): Dock {
    const bottom = lift.supports[0]
    const foot = this.toFinish(bottom.x, bottom.z).gap < 150
    const fits = (x: number, z: number) => {
      if (this.docks.some((d) => Math.hypot(d.x - x, d.z - z) < DOCK_GAP) || this.postAt(x, z, 5)) return false
      for (let a = 0; a < 8; a++) if (this.buildingAt(x + Math.sin(a * Math.PI / 4) * 7, z + Math.cos(a * Math.PI / 4) * 7)) return false
      if (this.buildingAt(x, z)) return false
      if (!foot) return true
      const line = this.toFinish(x, z)
      const beyond = (x - line.x) * (start.x - line.x) + (z - line.z) * (start.z - line.z) < 0
      return beyond && line.gap > 12 && this.sees(line.x, line.z, x, z)
    }
    let spot = { x: bottom.x, z: bottom.z }
    // 站在纜繩旁邊，車廂才不會從頭上穿過去
    search: for (let r = 6; r <= 90; r += 4) {
      for (let k = 0; k < 20; k++) {
        const x = bottom.x + Math.sin((k / 20) * Math.PI * 2) * r, z = bottom.z + Math.cos((k / 20) * Math.PI * 2) * r
        if (!fits(x, z)) continue
        spot = { x, z }
        break search
      }
    }
    let from = 0
    for (let s = 0; s < 80; s += 2) {
      const car = onLift(lift, s)
      if (this.buildingAt(car.x, car.z)) from = s + 8
    }
    return {
      lift, start, from, ...spot, heading: Math.atan2(start.x - spot.x, -(start.z - spot.z)),
      last: foot || !this.near(spot.x, spot.z).some((n) => n.run.through - n.along > 30),
    }
  }

  // ---- 樹木、纜車與建築 ----
  /** 樹林密度 0..1。 */
  forestAt(x: number, z: number) {
    const { cols, rows, forest } = this
    const u = clamp((x + this.halfX) / this.cell, 0, cols - 1.001), v = clamp((z + this.halfZ) / this.cell, 0, rows - 1.001)
    const i = Math.floor(u), j = Math.floor(v), o = j * cols + i
    return lerp(lerp(forest[o], forest[o + 1], u - i), lerp(forest[o + cols], forest[o + cols + 1], u - i), v - j)
  }

  /** 樹木格點上的樹；同一格永遠得到同一棵，碰撞與畫面才會一致。 */
  treeAt(i: number, j: number): Tree | null {
    const x = (i + 0.14 + 0.72 * hash2(i, j)) * TREE_CELL, z = (j + 0.14 + 0.72 * hash2(i + 7919, j)) * TREE_CELL
    const luck = hash2(i, j + 6151)
    if (this.outside(x, z) > -2) return null
    const glade = this.groveAt(x, z)
    if (glade) {
      // 樹林區每隔一格交錯種一棵，中間穿得過去；再隨意多長幾棵，才不會太整齊
      const spaced = j % 2 === 0 && (i + j / 2) % 2 === 0
      if (glade.gap < GROVE_LANE || (!spaced && luck > SPRIG)) return null
    // 樹林裡幾乎每格都有，開闊處偶爾才有一棵
    } else if (luck > (this.inClump(x, z) ? DENSE : lerp(0.016, DENSE, clamp((this.forestAt(x, z) - 0.35) / 0.3, 0, 1)))) return null
    for (const k of this.keepouts.get(Math.floor(x / HASH_CELL) * 4096 + Math.floor(z / HASH_CELL)) ?? []) if (toSegment(x, z, k.a, k.b).gap < k.reach) return null
    if (this.clearance(x, z) < 2 || this.buildingAt(x, z, 4)) return null
    const size = hash2(i + 104729, j)
    return { x, z, scale: 1 + size * size * 1.1, rot: size * 40, key: i * 8192 + j }
  }

  /** 柱子、纜車站這類不會倒的東西。 */
  postAt(x: number, z: number, margin: number) {
    return this.posts.find((p) => Math.hypot(p.x - x, p.z - z) < p.radius + margin) ?? null
  }

  buildingAt(x: number, z: number, margin = 0): Building | null {
    for (const b of this.buildings) {
      if (x < b.minX - margin || x > b.maxX + margin || z < b.minZ - margin || z > b.maxZ + margin) continue
      if (margin > 0) return b
      let within = false
      for (let i = 0, j = b.path.length - 1; i < b.path.length; j = i++) {
        const [ax, az] = b.path[i], [bx, bz] = b.path[j]
        if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) within = !within
      }
      if (within) return b
    }
    return null
  }

  /** 纜車每隔一段立一根柱子；會擋在滑道中間的就不立，只讓纜繩經過。 */
  private supports(path: Point[], tall: number): Support[] {
    const out: Support[] = []
    for (let i = 1; i < path.length; i++) {
      const [a, b] = [path[i - 1], path[i]]
      const count = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / TOWER_GAP))
      for (let n = i === 1 ? 0 : 1; n <= count; n++) {
        const x = lerp(a[0], b[0], n / count), z = lerp(a[1], b[1], n / count)
        const end = (i === 1 && n === 0) || (i === path.length - 1 && n === count)
        out.push({ x, y: this.heightAt(x, z) + (end ? 5.5 : tall), z, tower: this.offRun(x, z) > 1 })
      }
    }
    // 兩根柱子中間的山坡如果隆起，車廂會碰到雪面，就在那裡多立一根
    const room = tall * 0.55
    for (let i = 1; i < out.length && out.length < 90; i++) {
      const a = out[i - 1], b = out[i], span = Math.hypot(b.x - a.x, b.z - a.z)
      let worst = { over: Infinity, t: 0 }
      for (let t = 0; t <= 1; t += 4 / span) {
        // 靠近兩端的車站時，纜繩本來就會降下來
        const near = Math.min(i === 1 ? t * span : Infinity, i === out.length - 1 ? (1 - t) * span : Infinity)
        const over = lerp(a.y, b.y, t) - this.heightAt(lerp(a.x, b.x, t), lerp(a.z, b.z, t)) - Math.min(room, 5 + near * 0.1)
        if (over < worst.over) worst = { over, t }
      }
      if (worst.over >= 0 || span < 16) continue
      const t = clamp(worst.t, 6 / span, 1 - 6 / span), x = lerp(a.x, b.x, t), z = lerp(a.z, b.z, t)
      const near = Math.min(...[out[0], out.at(-1)!].map((e) => Math.hypot(e.x - x, e.z - z)))
      out.splice(i, 0, { x, y: this.heightAt(x, z) + Math.min(tall, room + near * 0.12), z, tower: this.offRun(x, z) > 1 })
      i--
    }
    return out
  }

  /** 在纜車終點附近，找不擋滑道又平坦的地方蓋一間小站房；四周都是滑道就不蓋。 */
  private station(top: Support, i: number): Station[] {
    let best = { x: 0, z: 0, score: -Infinity }
    for (let n = 0; n < 48; n++) {
      const a = (n / 12) * Math.PI * 2, d = 12 + Math.floor(n / 12) * 5
      const x = top.x + Math.sin(a) * d, z = top.z + Math.cos(a) * d
      const room = this.offRun(x, z)
      if (room < 4) continue
      const score = Math.min(room, 12) - d / 3 - Math.abs(this.heightAt(x, z) - this.heightAt(top.x, top.z)) * 1.5
      if (score > best.score) best = { x, z, score }
    }
    if (best.score === -Infinity) return []
    return [{ x: best.x, z: best.z, rot: Math.atan2(top.x - best.x, top.z - best.z), scale: 1.15, color: i % 4 }]
  }
}
