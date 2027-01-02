import { Bridge, type BridgeData } from './bridge'
import { driftHeight, wildness } from './drift'
import { layMoguls, mogulAt, spotOn, type MogulData, type MogulField } from './moguls'
import { onProp, reachOf, riseOf, setProp, type ParkData, type Prop } from './park'
import { powderDepth, type PowderData, type PowderSpot } from './powder'
import { reliefHeight, type ReliefData } from './relief'
import { loosen, readPlain, toBytes } from './resorts/tight'
import { around, bend, GET_OFF, LOW, ROPE_SIDE, setBack, SHED, solidsOf, TURN, type Terminal, type Trail } from './terminal'
import { clamp, hash2, lerp } from './terrain'
import { placeName } from '../text'
import { opening } from '../text/opening'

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
  /** 以前用過的日文名稱，舊的分享連結靠它認 */
  was?: string
  /** 官網雪道表上的難度，一條一個 */
  level: Level
  /** 官方地圖分段上色的，從幾公尺開始是什麼難度；整條一樣的沒有。用 Resort.levelAt 讀 */
  stages?: [from: number, level: Level][]
  /** 半寬 */
  width: number
  /** 每個點的半寬；整條一樣寬的沒有。用 Resort.widthAt 讀 */
  widths?: number[]
  path: Point[]
}
/** 樹林區：不整地，樹比較疏，可以穿過去；find 是林間空地上的小發現，不一定有 */
interface GroveData extends RunData { find?: { name: string; x: number; z: number }; relief?: ReliefData }
/** 整片壓過的大雪坡：path 是邊界，trees 是中間留著的樹叢，都頭尾相接 */
/** trees 是中間留著的樹叢，lone 是單獨站在雪坡上的樹 */
/** flow 是太平的雪坡才有的幾條線：光看地形會停在中間，所以放開方向鍵時順著最近的一條滑 */
interface SlopeData { path: Point[]; trees?: Point[][]; lone?: Point[]; flow?: Point[][] }
interface Grid { cell: number; cols: number; rows: number; heights: string; forest: string; /** 打包網頁版時換成比較小的寫法 */ tight?: true }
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
  /** 鋪了雪包的路段（饅頭道） */
  moguls?: MogulData[]
  /** 沒有壓過、鋪著鬆雪的路段 */
  powder?: PowderData[]
  /** 擺了跳台、箱子和鐵桿的路段 */
  parks?: ParkData[]
  /** 一條從上面過、一條從底下鑽過去的小橋 */
  bridges?: BridgeData[]
  /** 晚上開燈的雪道，寫的是 runs 的編號 */
  lights?: number[]
  /** seats 是 4 代表四人座，沒寫就是雙人；hood 是有沒有擋風的罩子。both 代表山上也能搭下來；share 代表到站後從旁邊那條纜車的起點出發；side 是指定從哪一側下車，沒寫就自己算；pass 代表搭車處在半路上，雖然離終點線近，不搭的人還要繼續往下滑 */
  lifts: { name: string; kind: 'gondola' | 'chair'; seats?: number; hood?: boolean; both?: boolean; share?: boolean; side?: 1 | -1; pass?: boolean; path: Point[] }[]
  /** 到站後接著轉乘另一條，寫的是 lifts 的編號；back 代表第一條反過來坐 */
  transfers?: { first: number; back?: boolean; second: number }[]
  starts: { id: string; name: string; ja: string; x: number; z: number; run: number; index: number; choices: number[]; height: number }[]
  /** 每個山腳（或只能搭纜椅離開的谷底）各一條終點線 */
  finishes: Point[][]
  buildings: { height: number; path: Point[] }[]
  /** 可以走進去的飯店，大門在牆上的位置與朝外的方向 */
  hotel?: { name: string; x: number; z: number; heading: number }
  /** 山腰的小木屋餐廳，只能從外面看 */
  cafe?: CafeData
}

export interface Run extends RunData {
  id: number
  /** 雪場檔裡的中文名，賽道用它找雪道；name 是畫面上的，會換成玩家的語言 */
  key: string
  /** 路線全長 */
  length: number
  /** 從起點到每個點的長度 */
  reach: number[]
  /** 最晚要在這個長度以前岔出去，之後是死路；一路通到山下的等於全長 */
  through: number
}
/** 開放穿樹的樹林區。形狀和滑道一樣是一條有寬度的路線，但不算滑道：雪沒有壓過，樹之間要自己找路。 */
export interface Grove extends Run {
  find?: GroveData['find']
  relief?: ReliefData
  /** 最寬的地方的半寬，以及整片的範圍；離得遠的不用逐段量 */
  widest: number
  minX: number
  maxX: number
  minZ: number
  maxZ: number
}
/** 離橋多近不長樹 */
const BRIDGE_ROOM = 24
const BRIDGE_VIEW = 15
/** 順著雪坡上的線滑時，至少看前面幾公尺 */
const LEAD = 30
/** 一條雪道上的 PARK；flat 是哪一邊留一條平的 */
export interface Park { run: Run; from: number; to: number; flat: 1 | -1; props: Prop[] }
/** 在 PARK 的哪裡：side 是中線右邊幾公尺，half 是滑道這裡的半寬 */
export interface ParkSpot { park: Park; along: number; side: number; half: number }
export interface Slope extends Required<Omit<SlopeData, 'flow'>> { flow: Run[]; edges: Float64Array; clumps: Float64Array; minX: number; maxX: number; minZ: number; maxZ: number }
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
/** 直接去滑一條雪道時站在哪裡。into 是從纜車站出發、路上要轉進去的樹林區或 PARK 的雪道。 */
export interface Entry { start: Start; way: Way; midway: boolean; into?: Run }
/** 從纜車站到一片樹林區的入口最近怎麼走：從哪個起點的哪條雪道，中間多遠，以及經過的路。midway 是直接站在入口前面的雪道上。 */
export interface Approach { start: Start; way: Way; far: number; path: Point[]; midway: boolean }
/** 地圖上的路線每隔幾公尺一點 */
const LEG_STEP = 30
/** 地圖上畫出來的一段路線。 */
export interface Leg { level: Level; path: Point[] }
export interface Support { x: number; y: number; z: number; tower: boolean }
export interface Lift {
  name: string
  kind: 'gondola' | 'chair'
  supports: Support[]
  /** 從山下到每根柱子的纜繩長度 */
  reach: number[]
  length: number
  /** 上來的車廂走哪一側：右邊是 1，左邊是 -1。下車後往外滑，才不會走到下山的車廂前面 */
  side: 1 | -1
  /** 起點和終點的車站；開進大房子裡，或在範圍外的是 null */
  ends: [Terminal | null, Terminal | null]
  /** 雙向都能搭的纜椅，下山方向另外算一條；這裡是原本上山的那條 */
  reverse?: Lift
  /** 一張椅子坐幾個人，以及有沒有擋風的罩子 */
  seats: number
  hood: boolean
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
  /** 到這裡下車 */
  to: number
  /** 山上的車站蓋在大房子裡時，從哪一扇門走出來；heading 朝外 */
  door: { x: number; z: number; heading: number } | null
  /** 這裡是路的盡頭（山腳或死路），沒有要去別的地方就會停下來等 */
  last: boolean
  /** 到站後直接轉乘這一條，坐完才下車；start 是最後到的地方 */
  then?: Dock
}
export const LEVEL_RANK: Record<Level, number> = { easy: 0, intermediate: 1, advanced: 2 }
/** 預設的起點，落差至少要有整座雪場最大落差的這個比例 */
const WORTHWHILE = 0.3
/** 飯店的大門。x、z 是門前停下來的地方，door 是門在牆上的位置，heading 朝外。 */
export interface Hotel { name: string; x: number; z: number; heading: number; door: { x: number; z: number } }
export interface Building { height: number; path: Point[]; minX: number; maxX: number; minZ: number; maxZ: number }
/** 滑道兩側的雪坡每 SHOULDER_STEP 公尺有多寬（從中線算起），以及站在那裡的樹和柱子；side 是在中線右邊幾公尺 */
export interface Shoulders { left: number[]; right: number[]; things: { along: number; side: number; radius: number }[] }
export const SHOULDER_STEP = 10
/** 最寬到中線外幾公尺、彎道上最多是轉彎半徑的幾成，以及每往前一公尺可以寬多少 */
const SHOULDER = 48
/** 滑道開頭這麼長一段不散開，路邊有名牌 */
const SHOULDER_FROM = 60
const SHOULDER_BEND = 0.4
const SHOULDER_TAPER = 0.35
/** 樹的編號，每一格都不同 */
const treeKey = (i: number, j: number) => i * 8192 + j
/** 單獨的樹比旁邊林子裡的大一點 */
const LONE_SCALE = 1.45
/** 放開方向鍵繞過大雪坡上的東西時，離它多遠 */
const SKIRT = 3.2
/** 半徑小於這麼多的才會和旁邊的合在一起 */
const CLUSTER = 12
/** tall 是比一般的樹瘦高幾倍，樹林區裡的才會大於 1 */
/** frosted 是葉子掉光、結著霧冰的闊葉樹，在樹林區和它外圍；其他的是松樹 */
export interface Tree { x: number; z: number; scale: number; tall: number; rot: number; key: number; frosted: boolean }
/** 十字形的小木屋：x、z 是中心，main 和 wing 是兩個方向的 [寬, 長]，main 朝南北；deck 是南邊的木平台有多深。 */
export interface CafeData { name: string; ja: string; x: number; z: number; main: [number, number]; wing: [number, number]; deck: number }
/** 雪道旁的夜間照明；燈桿上的燈朝 heading，照亮前面那片雪 */
export interface Lamp { x: number; z: number; heading: number }
/** 黃昏亮起的橘燈：y 是燈泡的高度，reach 是照多遠；pole 是另外立了燈桿的，其他的裝在纜車柱子上 */
export interface Lantern { x: number; y: number; z: number; reach: number; pole: boolean }
export interface Post { x: number; z: number; radius: number; height: number }
/** 車站旁邊的小木屋；path 是下車的人滑過去休息的路 */
export interface Station { x: number; z: number; rot: number; scale: number; color: number; lift: Lift; path: Trail }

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
  /** level 是接上去那一段的難度 */
  junctions: { far: number; side: -1 | 0 | 1; run: Run | null; level: Level; x: number; z: number }[]
}

/** 某個位置相對於一條滑道的關係。 */
export interface Nearby { run: Run; gap: number; along: number; left: number; width: number }

/** 離線段 a–b 不到 reach 公尺的地方不長樹；柱子和搭車處的 a、b 是同一點 */
interface Keepout { a: Point; b: Point; reach: number }

/** 樹木格點的間距 */
export const TREE_CELL = 6.6
/** 找附近的道具時，一格多大（公尺） */
const PROP_CELL = 16
const propKey = (x: number, z: number) => Math.floor(x / PROP_CELL) * 8192 + Math.floor(z / PROP_CELL)
/** 樹林最密的地方，每一格有樹的機率 */
const DENSE = 0.93
/** 滑過樹林區的入口這麼近（公尺），就算路上會經過 */
const DOORWAY = 40
/** 直接站在樹林區入口附近的雪道上時，離入口多遠 */
const RUN_UP = 110
/** 樹林區小路兩旁這麼遠以內，每一格有樹的機率；再遠一點疏一些 */
const GROVE_SIDE = 13
const GROVE_DENSE = [0.95, 0.75]
/** 樹林區的樹離格子中間最多偏幾成，愈小縫愈整齊 */
const GROVE_JITTER = 0.4
/** 樹林區的小路這麼寬（中間到兩側）不長樹，順著走一定過得去 */
export const GROVE_LANE = 3
/** 樹林區外面這麼遠以內也長霧冰樹，先是一整片，再慢慢換回松樹（公尺） */
const FROST_REACH = 115
const FROST_FULL = 25
/** 頭尾的地方，每幾棵有一棵是霧冰樹；往裡面走這麼多公尺以後全部都是 */
const FROST_MOUTH = 0.22
const FROST_FADE = 37
/** 小路左右彎多遠、多長彎一次（公尺），以及頭尾多長慢慢接回中線 */
const WIND = 4
const WIND_LENGTH = 95
const WIND_EASE = 30
/** 樹林區的大起伏離壓過的滑道至少這麼遠；高度是用旁邊幾格一起拉順的，再近就會動到滑道 */
const RELIEF_ROOM = 24
/** 小發現四周多遠不長樹 */
const FIND_ROOM = 9
const HASH_CELL = 40
/** 查詢附近滑道時的最大範圍 */
export const REACH = 48
const TOWER_GAP = 90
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

/** 解出以公寸為單位的高度。 */
function readHeights(g: Grid) {
  return Float32Array.from(g.tight ? loosen(g.heights, g.cols) : readPlain(g.heights), (h) => h / 10)
}
function readBits(g: Grid) {
  const data = toBytes(g.forest)
  return Uint8Array.from({ length: g.cols * g.rows }, (_, i) => (data[i >> 3] >> (i & 7)) & 1)
}
/** 點到線段的距離，以及最近點在線段上的比例。 */
function toSegment(x: number, z: number, a: Point, b: Point) {
  const dx = b[0] - a[0], dz = b[1] - a[1], size = dx * dx + dz * dz
  const t = size ? clamp(((x - a[0]) * dx + (z - a[1]) * dz) / size, 0, 1) : 0
  return { gap: Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t), t }
}

/** 小木屋會擋路的範圍。 */
const lodgeOf = ({ x, z, scale }: Station): Post => ({ x, z, radius: 2.5 * scale, height: 5 * scale })

/** 一圈邊界圍起來的面積（平方公尺）。 */
const areaOf = (path: Point[]) => Math.abs(path.reduce((sum, [x, z], i) => sum + path.at(i - 1)![0] * z - x * path.at(i - 1)![1], 0)) / 2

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

/** 樹林區的小路在中線右邊幾公尺。 */
const windOf = ({ length }: Run, s: number) => Math.sin((s / WIND_LENGTH) * Math.PI * 2) * WIND * clamp(Math.min(s, length - s) / WIND_EASE, 0, 1)

/** 滑道第 i 段上某個比例位置的半寬。 */
const widthIn = ({ width, widths }: Run, i: number, t: number) => (widths ? lerp(widths[i - 1], widths[i], t) : width)

/** 纜繩上某個長度位置。沒有指定 side 的話，是上來的車廂走的那一側。 */
export function onLift({ supports, reach, length, side: lane }: Lift, along: number, side = ROPE_SIDE * lane) {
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

/** 纜繩整整一圈有多長：上去、繞過轉輪、下來，再繞過另一頭的轉輪。 */
export const loopOf = ({ length }: Lift) => (length + TURN) * 2
/** 整圈纜繩上某個長度位置，從山下往上算起。up 是在上山的那一側。 */
export function onLoop(lift: Lift, along: number) {
  const { length, supports, side } = lift, loop = loopOf(lift), s = ((along % loop) + loop) % loop
  if (s <= length) return { ...onLift(lift, s), up: true }
  const down = length + TURN
  if (s >= down && s <= down + length) {
    const p = onLift(lift, length - (s - down), -ROPE_SIDE * side)
    return { ...p, heading: p.heading + Math.PI, up: false }
  }
  // 繞著轉輪轉半圈
  const top = s < down, { x, y, z } = top ? supports.at(-1)! : supports[0]
  const from = top ? onLift(lift, length).heading : onLift(lift, 0).heading + Math.PI, turned = (s - (top ? length : down + length)) / ROPE_SIDE
  const right = Math.cos(turned) * ROPE_SIDE * side, out = Math.sin(turned) * ROPE_SIDE
  return {
    x: x + Math.cos(from) * right + Math.sin(from) * out, y, z: z + Math.sin(from) * right - Math.cos(from) * out,
    heading: from - side * turned, grade: 0, up: false,
  }
}

/** 燈桿多高、沿著雪道隔多遠一支（公尺） */
export const LAMP_TALL = 10
/** 路燈多高；纜車柱子上的燈比柱頂高多少，以及多高的柱子就不裝（公尺） */
const STREET_TALL = 6.2, LANTERN_UP = 1.9, TOWER_MOST = 22
const LAMP_GAP = 38
/** 大雪坡上的燈離單獨的樹和柱子多遠；只立一側時，暗了這麼長就改立另一側 */
const LAMP_ROOM = 34, LAMP_DARK = 90
/** 小木屋和木平台佔掉的地方。 */
function footprint({ x, z, main: [a, long], wing: [b, wide], deck }: CafeData): Building {
  const half = a / 2, deep = b / 2, path: Point[] = ([[half, -long / 2], [half, -deep], [wide / 2, -deep], [wide / 2, deep], [half, deep], [half, long / 2 + deck]] as Point[])
  const ring = [...path, ...path.map(([u, v]): Point => [-u, v]).reverse()].map(([u, v]): Point => [x + u, z + v])
  return { height: 5, path: ring, minX: x - wide / 2, maxX: x + wide / 2, minZ: z - long / 2, maxZ: z + long / 2 + deck }
}

/** 量出纜繩長度，組成一條纜車。 */
function strung({ name, kind, seats, hood }: Pick<Lift, 'name' | 'kind' | 'seats' | 'hood'>, supports: Support[], side: Lift['side'], ends: Lift['ends']): Lift {
  const reach = [0]
  for (let i = 1; i < supports.length; i++) {
    const a = supports[i - 1], b = supports[i]
    reach.push(reach[i - 1] + Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z))
  }
  return { name, kind, seats, hood, supports, reach, length: reach.at(-1)!, side, ends }
}
/** 同一條纜車反過來坐。 */
const turned = (lift: Lift): Lift => ({ ...strung(lift, [...lift.supports].reverse(), lift.side, [lift.ends[1], lift.ends[0]]), reverse: lift })

export class Resort {
  readonly id: string
  readonly name: string
  readonly base: number
  readonly halfX: number
  readonly halfZ: number
  readonly runs: Run[]
  readonly slopes: Slope[]
  readonly groves: Grove[]
  readonly moguls: (MogulField & { run: Run })[]
  /** 鬆雪路段，以及它的範圍 */
  readonly powder: (Omit<PowderData, 'run'> & { run: Run; minX: number; maxX: number; minZ: number; maxZ: number })[]
  readonly parks: Park[]
  /** 道具擺出來了沒有；競速借用雪場時整條都是平的 */
  parkOpen = true
  /** 沒壓雪的路段現在是不是鬆雪；競速的賽道一律當成壓過的，旗門才公平 */
  powderOpen = true
  readonly bridges: Bridge<Run>[]
  /** 現在問的是橋底下那層雪面；由正在滑的人決定，見 FreeRide.below */
  below = false
  /** 每一格附近的道具 */
  private readonly propped = new Map<number, Prop[]>()
  readonly lifts: Lift[]
  readonly starts: Start[]
  readonly stations: Station[]
  readonly docks: Dock[]
  readonly finishes: Point[][]
  readonly buildings: Building[]
  readonly hotel: Hotel | null
  readonly cafe: (CafeData & { building: Building }) | null
  /** 晚上照亮雪道的燈 */
  readonly lamps: Lamp[]
  readonly lanterns: Lantern[]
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
  private readonly sides = new Map<Run, Shoulders>()
  /** 大雪坡上擋路的東西，用圓圈代表；lone 是單獨的樹 */
  private readonly bulky: { x: number; z: number; radius: number; lone: boolean }[] = []
  /** 單獨站在大雪坡上的樹，以樹木格點為鍵 */
  private readonly loners = new Map<number, Tree>()
  /** 樹林區裡每一格的樹，算過就記著：雪面高度要看附近的樹。整座山準備好以後才開始記 */
  private readonly rooted = new Map<number, Tree | null>()
  private ready = false
  private readonly junctions = new Map<Run, Junction[]>()
  /** 每條滑道最後會滑到哪一條終點線；通不到山下的沒有 */
  private readonly goals = new Map<Run, Point[]>()

  constructor(data: ResortData) {
    this.id = data.id
    this.name = opening.resorts[data.id as keyof typeof opening.resorts] ?? data.name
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
      return { ...r, key: r.name, name: placeName(r.name), id, reach, length: reach.at(-1)!, through: 0 }
    }
    this.runs = data.runs.map(measured)
    this.slopes = (data.slopes ?? []).map(({ path, trees = [], lone = [], flow = [] }) => {
      const xs = path.map((p) => p[0]), zs = path.map((p) => p[1])
      return { path, trees, lone, flow: flow.map((path) => measured({ name: '', ja: '', level: 'easy', width: 0, path }, -1)), edges: edgesOf([path, ...trees]), clumps: edgesOf(trees), minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) }
    })
    for (const { lone } of this.slopes) for (const [x, z] of lone) {
      const i = Math.floor(x / TREE_CELL), j = Math.floor(z / TREE_CELL)
      this.loners.set(treeKey(i, j), { x, z, scale: LONE_SCALE * (0.85 + 0.3 * hash2(i, j)), tall: 1, rot: hash2(j, i) * 40, key: treeKey(i, j), frosted: false })
    }
    this.groves = (data.groves ?? []).map((g, i) => {
      const grove = measured(g, data.runs.length + i), widest = Math.max(g.width, ...(g.widths ?? [])), xs = g.path.map((p) => p[0]), zs = g.path.map((p) => p[1])
      return { ...grove, find: g.find && { ...g.find, name: placeName(g.find.name) }, through: grove.length, widest, minX: Math.min(...xs) - widest, maxX: Math.max(...xs) + widest, minZ: Math.min(...zs) - widest, maxZ: Math.max(...zs) + widest }
    })
    this.moguls = (data.moguls ?? []).map((m) => {
      const run = this.runs[m.run]
      return { ...layMoguls(m, this.widthAt(run, (m.from + m.to) / 2), (along) => this.pointOn(run, along)), run }
    })
    this.powder = (data.powder ?? []).map((p) => {
      const run = this.runs[p.run], path = run.path.filter((_, i) => run.reach[i] > p.from - 20 && run.reach[i] < p.to + 20), reach = Math.max(run.width, ...(run.widths ?? []))
      const xs = path.map(([x]) => x), zs = path.map(([, z]) => z)
      return { ...p, run, minX: Math.min(...xs) - reach, maxX: Math.max(...xs) + reach, minZ: Math.min(...zs) - reach, maxZ: Math.max(...zs) + reach }
    })
    for (const run of this.runs) this.index(run)
    this.parks = (data.parks ?? []).map(({ run: i, props, ...rest }) => {
      const run = this.runs[i]
      return { ...rest, run, props: props.map(([kind, at, side]) => setProp(kind, at, side, this.pointOn(run, at))) }
    })
    for (const { props } of this.parks) for (const p of props) this.setDown(p)
    const laid: Bridge<Run>[] = []
    this.bridges = laid
    for (const { over, under } of data.bridges ?? []) laid.push(new Bridge(this.runs[over], this.runs[under], (run, s) => this.pointOn(run, s), (x, z) => this.groundAt(x, z)))

    this.finishes = data.finishes
    for (const grove of this.groves) if (grove.relief) this.raise(grove, grove.relief)

    this.findThrough()
    for (const run of [...this.runs, ...this.groves]) this.junctions.set(run, this.findJunctions(run))
    for (const run of [...this.runs, ...this.groves]) this.findGoal(run)

    this.buildings = data.buildings.map((b) => {
      const xs = b.path.map((p) => p[0]), zs = b.path.map((p) => p[1])
      return { ...b, minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) }
    })
    const { hotel, cafe } = data
    this.cafe = cafe ? { ...cafe, name: placeName(cafe.name), building: footprint(cafe) } : null
    if (this.cafe) this.buildings.push(this.cafe.building)
    this.hotel = hotel ? {
      name: placeName(hotel.name), heading: hotel.heading, door: { x: hotel.x, z: hotel.z },
      x: hotel.x + Math.sin(hotel.heading) * PORCH, z: hotel.z - Math.cos(hotel.heading) * PORCH,
    } : null
    // 纜椅盡頭的小房子就是車站，換成看得到轉輪的
    const huts = data.lifts.filter((l) => l.kind === 'chair').flatMap((l) => [l.path[0], l.path.at(-1)!].map(([x, z]) => this.buildingAt(x, z)))
    this.buildings = this.buildings.filter((b) => !huts.includes(b) || areaOf(b.path) > SHED)
    this.lifts = data.lifts.map((_, i) => this.string(data, i))
    this.stations = []
    this.lifts.forEach((l, i) => this.stations.push(...this.station(l, i)))
    this.lamps = (data.lights ?? []).flatMap((i) => this.lampsOn(this.runs[i]))
    this.lanterns = [...this.towerLanterns(), ...this.streetLanterns()]
    this.posts = [
      ...this.lifts.flatMap((l) => l.ends.flatMap((t) => (t ? solidsOf(t) : []))),
      ...this.lifts.flatMap((l) => l.supports.filter((s) => s.tower).map((s) => ({ x: s.x, z: s.z, radius: 0.6, height: 9 }))),
      ...this.stations.map(lodgeOf),
      ...this.lamps.map(({ x, z }) => ({ x, z, radius: 0.35, height: LAMP_TALL })),
      ...this.lanterns.filter((l) => l.pole).map(({ x, z }) => ({ x, z, radius: 0.3, height: STREET_TALL })),
      ...this.groves.flatMap(({ find }) => (find ? [{ x: find.x, z: find.z, radius: 0.9, height: 2.5 }] : [])),
    ]

    this.starts = data.starts.map((s) => {
      const run = this.runs[s.run]
      const foot = Math.min(...(this.goals.get(run) ?? this.finishes.flat()).map(([x, z]) => this.heightAt(x, z)))
      return {
        id: s.id, name: placeName(s.name), ja: s.ja, x: s.x, z: s.z, height: s.height, run, along: run.reach[s.index],
        drop: Math.round(this.heightAt(s.x, s.z) - foot), choices: s.choices.map((i) => this.runs[i]),
      }
    })

    // 並排的兩條纜椅只留一個搭車處；山上沒有滑道可滑的纜車不載客
    this.docks = []
    this.lifts.forEach((lift, i) => {
      const startAt = ({ x, z }: { x: number; z: number }, reach: number) => this.starts.find((s) => Math.hypot(s.x - x, s.z - z) < reach)
      const { both, share } = data.lifts[i]
      if (!both && !share) {
        const start = startAt(this.tip(data, i, true), 5)
        if (start && !this.docks.some((d) => d.start === start)) this.docks.push(this.dock(lift, start, this.tip(data, i, false), start, data.lifts[i].pass))
        return
      }
      // 雙向的纜椅兩頭都能上車；山上那頭可以和旁邊的纜椅共用起點
      const up = startAt(this.tip(data, i, true), 60), down = both && startAt(this.tip(data, i, false), 5)
      if (up) this.docks.push(this.dock(lift, up, this.tip(data, i, false)))
      if (down) this.docks.push(this.dock(turned(lift), down, this.tip(data, i, true)))
    })

    for (const { first, back, second } of data.transfers ?? []) {
      const then = this.docks.find((d) => d.lift === this.lifts[second])!, bottom = this.tip(data, first, !!back)
      this.docks.push({ ...this.dock(back ? turned(this.lifts[first]) : this.lifts[first], then.start, bottom, this.nearestDock(bottom.x, bottom.z).dock.start), then })
    }

    this.findBulky()
    for (const line of this.finishes) for (let i = 1; i < line.length; i++) this.keepOut(line[i - 1], line[i], 40)
    for (const p of this.posts) this.keepOut([p.x, p.z], [p.x, p.z], p.radius + 3)
    for (const d of this.docks) this.keepOut([d.x, d.z], [d.x, d.z], 16)
    for (const { find } of this.groves) if (find) this.keepOut([find.x, find.z], [find.x, find.z], FIND_ROOM)
    for (const { ends } of this.lifts) for (const t of ends) if (t) this.keepOut(around(t, -8, 0), around(t, 5, 0), 11)
    for (const { x, z, path } of this.stations) {
      this.keepOut([x, z], [x, z], 7)
      path.points.forEach((p, i) => { if (i % 4 === 0) this.keepOut(p, p, 3.5) })
    }
    for (const { lift: { ends: [, t] }, start: { run, along } } of this.docks) {
      const { x, z } = this.pointOn(run, along + 8)
      if (t) this.keepOut([t.x, t.z], [x, z], 6)
    }
    // 橋和隧道上面不長樹
    for (const b of this.bridges) {
      this.keepOut([b.x, b.z], [b.x, b.z], BRIDGE_ROOM)
      // 從路口看得到隧道口和路牌
      const [p, q] = [8, 46].map((s) => this.pointOn(b.under, s))
      this.keepOut([p.x, p.z], [q.x, q.z], BRIDGE_VIEW)
    }
    if (this.hotel) this.keepOut([this.hotel.x, this.hotel.z], [this.hotel.x, this.hotel.z], 16)
    for (const { supports: s } of this.lifts) this.keepOut([s[0].x, s[0].z], [s.at(-1)!.x, s.at(-1)!.z], LIFT_SWATH)
    this.ready = true
  }

  /** 把樹林區的大起伏加進地形。壓過的滑道附近一點都不動，那裡的紀錄才比得下去。 */
  private raise(grove: Grove, relief: ReliefData) {
    const reach = Math.max(grove.width, ...(grove.widths ?? [])), { cell, cols, rows } = this
    const cells = (k: 0 | 1, half: number, last: number) => {
      const at = grove.path.map((p) => p[k])
      return [Math.max(0, Math.floor((Math.min(...at) - reach + half) / cell)), Math.min(last, Math.ceil((Math.max(...at) + reach + half) / cell))]
    }
    const [i0, i1] = cells(0, this.halfX, cols - 1), [j0, j1] = cells(1, this.halfZ, rows - 1)
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = i * cell - this.halfX, z = j * cell - this.halfZ, at = this.groveAt(x, z)
      if (at?.grove !== grove) continue
      const p = this.pointOn(grove, at.along), side = (x - p.x) * Math.cos(p.heading) + (z - p.z) * Math.sin(p.heading)
      const room = clamp((this.clearance(x, z) - RELIEF_ROOM) / 12, 0, 1)
      this.heights[j * cols + i] += room * reliefHeight(relief, at.along, side, at.width, grove.length, windOf(grove, at.along))
    }
  }

  /** 把道具記到它碰得到的每一格。 */
  private setDown(p: Prop) {
    const far = reachOf(p) + 2, keys = new Set<number>()
    for (let s = -2; s <= p.whole + 2; s += 2) for (let u = -far; u <= far; u += 2) keys.add(propKey(p.x + p.sin * s + p.cos * u, p.z - p.cos * s + p.sin * u))
    for (const k of keys) this.propped.set(k, [...(this.propped.get(k) ?? []), p])
  }

  /** 找出大雪坡上放開方向鍵時要繞過去的東西。 */
  private findBulky() {
    const add = (ring: Point[], radius = 0, lone = false) => {
      const x = ring.reduce((sum, p) => sum + p[0], 0) / ring.length, z = ring.reduce((sum, p) => sum + p[1], 0) / ring.length
      this.bulky.push({ x, z, radius: Math.max(...ring.map((p) => Math.hypot(p[0] - x, p[1] - z))) + radius + SKIRT, lone })
    }
    for (const s of this.slopes) {
      for (const ring of s.trees) add(ring)
      for (const p of s.lone) add([p], 0, true)
    }
    for (const p of this.posts) if (this.offSlope(p.x, p.z) < 0) add([[p.x, p.z]], p.radius)
    // 靠在一起的樹和柱子當成一個，才不會繞過這個又撞上那個
    for (let k = 0; k < this.bulky.length; k++) {
      const a = this.bulky[k], other = this.bulky.findIndex((b, n) => n > k && a.radius < CLUSTER && b.radius < CLUSTER && Math.hypot(a.x - b.x, a.z - b.z) < a.radius + b.radius + 1.5)
      if (other < 0) continue
      const [b] = this.bulky.splice(other, 1), gap = Math.hypot(a.x - b.x, a.z - b.z)
      const radius = Math.max(a.radius, b.radius, (gap + a.radius + b.radius) / 2), t = clamp((radius - a.radius) / gap, 0, 1)
      this.bulky[k--] = { x: lerp(a.x, b.x, t), z: lerp(a.z, b.z, t), radius, lone: a.lone || b.lone }
    }
    for (const { path } of this.buildings) if (path.some(([x, z]) => this.offSlope(x, z) < 25)) add(path)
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
  /** 雪面高度，包含雪包和樹林區裡鬆雪的起伏。 */
  heightAt(x: number, z: number) {
    const spot = this.moguls.length ? this.mogulsAt(x, z) : null
    return this.slopeHeight(x, z) + (spot ? mogulAt(spot) : 0) + this.driftAt(x, z)
  }

  /** 在樹林區沒壓過的雪上：deep 是離頭尾多遠，inside 是離兩側邊界或壓過的滑道多遠；不在上面是 null。 */
  looseAt(x: number, z: number) {
    const at = this.groveAt(x, z), inside = at ? Math.min(at.width - at.gap, this.clearance(x, z)) : 0
    return at && inside > 0 ? { deep: Math.min(at.along, at.grove.length - at.along), inside } : null
  }

  /** 樹林區的雪有多像沒壓過的 0..1：頭尾和兩側慢慢變，壓過的滑道上是 0。at 是已經查好的 looseAt，不用再查一次。 */
  wildAt(x: number, z: number, at = this.looseAt(x, z)) {
    return at ? wildness(at.deep, at.inside) : 0
  }

  /** 樹林區裡鬆雪的起伏，比平的雪面高多少。at 是已經查好的 looseAt。 */
  driftAt(x: number, z: number, at?: ReturnType<Resort['looseAt']>) {
    if (!this.ready || !this.groves.length) return 0
    const wild = this.wildAt(x, z, at)
    if (!wild) return 0
    const near: Tree[] = [], i = Math.floor(x / TREE_CELL), j = Math.floor(z / TREE_CELL)
    for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) {
      const key = treeKey(a, b)
      let tree = this.rooted.get(key)
      if (tree === undefined) this.rooted.set(key, (tree = this.treeAt(a, b)))
      if (tree) near.push(tree)
    }
    return driftHeight(x, z, near) * wild
  }

  /** 在哪片雪包的哪裡；pad 大於 0 時連旁邊這麼寬也算。 */
  mogulsAt(x: number, z: number, pad = 0) {
    for (const m of this.moguls) {
      const spot = spotOn(m, x, z, pad)
      if (spot) return spot
    }
    return null
  }

  /** 在哪段鬆雪滑道的哪裡；depth 是雪有多鬆，壓平的那條上是 0。不在這種路段是 null。 */
  powderAt(x: number, z: number): PowderSpot | null {
    if (!this.powderOpen) return null
    let best: PowderSpot | null = null, closest = Infinity
    for (const field of this.powder) {
      if (x < field.minX || x > field.maxX || z < field.minZ || z > field.maxZ) continue
      const near = this.near(x, z), here = near.find((n) => n.run === field.run)
      if (!here || here.along < field.from || here.along > field.to) continue
      // 好幾條鬆雪滑道靠在一起時，看最近的那條
      const out = here.gap - here.width
      if (out >= closest) continue
      closest = out
      const p = this.pointOn(field.run, here.along), side = here.gap * Math.sign((x - p.x) * Math.cos(p.heading) + (z - p.z) * Math.sin(p.heading))
      // 滑出這條、到了別條壓過的雪道上，雪就是實的
      const packed = out > 0 && near.some((n) => n.run.ja && n.gap < n.width && !this.powder.some((f) => f.run === n.run))
      best = { flat: field.flat, along: here.along, side, half: here.width, depth: packed ? 0 : powderDepth(field, here.along, side, here.width) }
    }
    return best
  }

  /** 這附近的道具；沒有就是 undefined。 */
  propsAt(x: number, z: number) { return this.parkOpen && this.propped.size ? this.propped.get(propKey(x, z)) : undefined }

  /** 在哪個 PARK 的哪裡；不在 PARK 裡是 null。 */
  parkAt(x: number, z: number): ParkSpot | null {
    if (!this.parkOpen || !this.parks.length) return null
    for (const n of this.near(x, z)) {
      const park = this.parks.find((k) => k.run === n.run)
      if (!park || n.along < park.from || n.along > park.to || n.gap > n.width + 4) continue
      const p = this.pointOn(n.run, n.along), side = n.gap * Math.sign((x - p.x) * Math.cos(p.heading) + (z - p.z) * Math.sin(p.heading))
      return { park, along: n.along, side, half: n.width }
    }
    return null
  }

  /** 不算雪包和鬆雪起伏的雪面高度，包含 PARK 的跳台。 */
  slopeHeight(x: number, z: number) {
    let high = 0
    for (const p of this.propsAt(x, z) ?? []) {
      const { s, u } = onProp(p, x, z)
      high = Math.max(high, riseOf(p, s, u))
    }
    return this.bareHeight(x, z) + high
  }

  /** 沒有跳台的雪面高度。橋那裡有上下兩層，照 below 決定是哪一層。 */
  bareHeight(x: number, z: number) {
    for (const b of this.bridges) if (b.covers(x, z)) return b.heightAt(x, z, this.below)
    return this.groundAt(x, z)
  }

  /** 在橋底下那層（或上面那層）做一件事，做完換回來。 */
  level<T>(below: boolean, act: () => T) {
    const was = this.below
    this.below = below
    const result = act()
    this.below = was
    return result
  }
  /** 從別的地方滑到 (x, z) 以後，是不是在橋底下那層。 */
  dips(was: boolean, x: number, z: number, y: number) { return !!this.bridges.find((b) => b.covers(x, z))?.dips(was, { x, z }, y) }

  /** 原本的山，沒有跳台也沒有橋。以三次 B-spline 平滑內插，坡度連續，滑起來不會一格一格。 */
  groundAt(x: number, z: number) {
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

  /** 沿著 heading 方向往前走一公尺會下降多少，不算雪包；負值代表上坡。 */
  gradeAlong(x: number, z: number, heading: number, span = 3) {
    const dx = Math.sin(heading) * span, dz = -Math.cos(heading) * span
    return (this.slopeHeight(x - dx, z - dz) - this.slopeHeight(x + dx, z + dz)) / (span * 2)
  }

  /** 和 gradeAlong 一樣，但不算 PARK 的跳台。 */
  bareGrade(x: number, z: number, heading: number, span = 3) {
    const dx = Math.sin(heading) * span, dz = -Math.cos(heading) * span
    return (this.bareHeight(x - dx, z - dz) - this.bareHeight(x + dx, z + dz)) / (span * 2)
  }

  /** 雪面往東、往南，每公尺升高多少。 */
  slopeAt(x: number, z: number, span = 2.5) {
    return {
      east: (this.slopeHeight(x + span, z) - this.slopeHeight(x - span, z)) / (span * 2),
      south: (this.slopeHeight(x, z + span) - this.slopeHeight(x, z - span)) / (span * 2),
    }
  }

  /** 最陡的下坡方向與坡度。 */
  fallLine(x: number, z: number, span = 5) {
    const dx = this.slopeHeight(x - span, z) - this.slopeHeight(x + span, z)
    const dz = this.slopeHeight(x, z - span) - this.slopeHeight(x, z + span)
    return { heading: Math.atan2(dx, -dz), grade: Math.hypot(dx, dz) / (span * 2) }
  }

  /** 貼著雪面時，沿著 heading 方向要往前傾多少（每公尺下降多少），雪包也算。 */
  tiltAt(x: number, z: number, heading: number, span = 1.2) {
    const dx = Math.sin(heading) * span, dz = -Math.cos(heading) * span
    return (this.heightAt(x - dx, z - dz) - this.heightAt(x + dx, z + dz)) / (span * 2)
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
        heights.push(this.level(this.bridges.some((b) => b.under === run), () => this.heightAt(p.x, p.z)))
      }
      const meet = ({ at, side, run: other, along: onto }: Junction) => {
        const { x, z } = this.pointOn(run, at)
        junctions.push({ far: before + at - from, side, run: other, level: other ? this.levelAt(other, onto) : 'easy', x, z })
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

  /** 在很平的大雪坡上，附近沒有滑道可以跟時，該往哪裡滑；不在這種雪坡上、或已經滑到線的盡頭就是 null。 */
  leadIn(x: number, z: number) {
    const slope = this.slopes.find((s) => s.flow.length > 0 && x > s.minX && x < s.maxX && z > s.minZ && z < s.maxZ && toEdge(x, z, s.edges) < 0)
    if (!slope) return null
    let line = slope.flow[0], gap = Infinity, along = 0
    for (const f of slope.flow) for (let i = 1; i < f.path.length; i++) {
      const at = toSegment(x, z, f.path[i - 1], f.path[i])
      if (at.gap < gap) [line, gap, along] = [f, at.gap, lerp(f.reach[i - 1], f.reach[i], at.t)]
    }
    return along > line.length - 5 ? null : this.pointOn(line, Math.min(line.length, along + Math.max(LEAD, gap)))
  }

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

  /** 樹林區裡彎彎的小路，在 along 的位置和方向；頭尾接回中線，才好進出。 */
  laneAt(grove: Grove, along: number) {
    const spot = (s: number) => {
      const p = this.pointOn(grove, s), [a, b] = [this.pointOn(grove, s - 8).heading, this.pointOn(grove, s + 8).heading], heading = a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) / 2
      const out = windOf(grove, s)
      return { x: p.x + Math.cos(heading) * out, z: p.z + Math.sin(heading) * out }
    }
    const { x, z } = spot(along), [a, b] = [spot(along - 2), spot(along + 2)]
    return { x, z, heading: Math.atan2(b.x - a.x, -(b.z - a.z)) }
  }

  /** 這裡的樹有多少成是霧冰樹 0..1：樹林區裡面全部都是，頭尾和外圍慢慢換成松樹。 */
  private frostAt(x: number, z: number) {
    let most = 0
    for (const grove of this.groves) {
      let gap = Infinity, deep = 0, out = Infinity
      for (let i = 1; i < grove.path.length; i++) {
        const { gap: d, t } = toSegment(x, z, grove.path[i - 1], grove.path[i])
        if (i === 1 && d > grove.length + FROST_REACH + REACH * 2) break
        if (d >= gap) continue
        gap = d
        const along = lerp(grove.reach[i - 1], grove.reach[i], t)
        deep = Math.min(along, grove.length - along)
        out = d - widthIn(grove, i, t)
      }
      most = Math.max(most, clamp(FROST_MOUTH + ((1 - FROST_MOUTH) * deep) / FROST_FADE, 0, 1) * clamp((FROST_REACH - out) / (FROST_REACH - FROST_FULL), 0, 1))
    }
    return most
  }

  /** 在哪個樹林區裡：離中線多遠、滑了多長。整理過的滑道上不算，要另外看 clearance。蓋山時要查幾百萬次，所以先略過離得遠的樹林和線段。 */
  groveAt(x: number, z: number) {
    for (const grove of this.groves) {
      const { path, reach, widest } = grove
      if (x < grove.minX || x > grove.maxX || z < grove.minZ || z > grove.maxZ) continue
      let best = { gap: Infinity, along: 0, width: 0 }
      for (let i = 1; i < path.length; i++) {
        const a = path[i - 1], b = path[i]
        if (x < Math.min(a[0], b[0]) - widest || x > Math.max(a[0], b[0]) + widest || z < Math.min(a[1], b[1]) - widest || z > Math.max(a[1], b[1]) + widest) continue
        const { gap, t } = toSegment(x, z, a, b)
        if (gap < best.gap) best = { gap, along: lerp(reach[i - 1], reach[i], t), width: widthIn(grove, i, t) }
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

  /** 滑道在某個長度位置的難度；分享、人潮這些看整條的用 run.level。 */
  levelAt(run: Run, along: number) { return run.stages?.findLast(([from]) => from <= along)?.[1] ?? run.level }
  /** 滑道從 from 到 to 依難度分成幾段。 */
  stagesOf(run: Run, from = 0, to = run.length) {
    const cuts = [from, ...(run.stages ?? []).map(([at]) => at).filter((at) => at > from && at < to), to]
    return cuts.slice(1).map((end, i) => ({ from: cuts[i], to: end, level: this.levelAt(run, cuts[i]) }))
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

  /** 從起點要滑這條雪道，是從它的哪裡開始；入口就在附近的，從入口開始滑。 */
  private mouthOf(run: Run, { x, z }: { x: number; z: number }) {
    const here = this.near(x, z).find((n) => n.run === run)?.along ?? 0
    return here < ENTRY ? 0 : here
  }

  /**
   * 站在起點時可以選哪幾條雪道，由左到右。每條都站在它自己的入口，
   * 不用先滑下去才發現別條的入口在上面。
   */
  waysFrom(start: Start): Way[] {
    const ways = start.choices.filter((r) => r.name).map((run): Way => {
      const along = this.mouthOf(run, start)
      const a = this.pointOn(run, along), b = this.pointOn(run, along + 45)
      return { run, along, heading: Math.atan2(b.x - a.x, -(b.z - a.z)) }
    })
    const middle = Math.atan2(ways.reduce((sum, w) => sum + Math.sin(w.heading), 0), ways.reduce((sum, w) => sum + Math.cos(w.heading), 0))
    const aside = (w: Way) => Math.atan2(Math.sin(w.heading - middle), Math.cos(w.heading - middle))
    return ways.sort((a, b) => aside(a) - aside(b))
  }

  /** 可以分享給朋友的雪道：官網有的才算，去搭車的聯絡道不算。 */
  shareable(run: Run) { return !!run.ja && this.trails.includes(run) }
  /** 滑道和樹林區。 */
  get trails(): Run[] { return [...this.runs, ...this.groves] }
  /** 滑一條雪道要站在哪裡。很多條不是從纜車站開始，而是從別條中途接進去：這時站在它自己的入口，midway 是 true，start 是最近的起點。 */
  entryTo(run: Run): Entry {
    const from = this.starts.filter((s) => s.choices.includes(run)).map((start) => ({ start, way: this.waysFrom(start).find((w) => w.run === run)! })).filter(({ way }) => way)
    // 好幾站都到得了的，從最上面滑才是完整的一趟
    if (from.length) return { ...from.reduce((a, b) => (b.way.along < a.way.along ? b : a)), midway: false }
    const { x, z, heading } = this.pointOn(run, 0), away = (s: Start) => Math.hypot(s.x - x, s.z - z)
    const above = this.starts.filter((s) => this.grovesFrom(s).includes(run))
    return { start: (above.length ? above : this.starts).reduce((a, b) => (away(b) < away(a) ? b : a)), way: { run, along: 0, heading }, midway: true }
  }

  /** 從起點往下滑，路上會經過入口的樹林區。 */
  grovesFrom(start: Start): Run[] {
    if (!this.groves.length) return []
    const legs = this.routesFrom(start)
    return this.groves.filter((g) => {
      const { x, z } = this.pointOn(g, 0)
      return legs.some(({ path }) => path.some((p) => Math.hypot(p[0] - x, p[1] - z) < DOORWAY))
    })
  }
  /** 選起點時可以直接挑的：樹林區，或有 PARK 的雪道；用 ja 找。 */
  special(ja: string | null): Run | null { return this.groves.find((g) => g.ja === ja) ?? this.parks.find((p) => p.run.ja === ja)?.run ?? null }
  /** 要滑一片樹林區或一條 PARK，從哪裡過去最近，一樣近就從那條雪道自己的入口出發；從哪一站直直滑都不會經過的，站在入口前面一點的雪道上；都沒有就是 null。 */
  wayInto(grove: Run): Approach | null {
    const mouth = this.pointOn(grove, 0)
    let best: Approach | null = null, closest = Infinity
    for (const start of this.starts) for (const way of this.waysFrom(start)) {
      const path = this.wayDown(way.run, way.along).flatMap((l) => l.path)
      let gone = 0, near = { gap: DOORWAY, far: 0, upTo: 0, spot: mouth as { x: number; z: number } }
      for (let i = 1; i < path.length; i++) {
        const [a, b] = [path[i - 1], path[i]], long = Math.hypot(b[0] - a[0], b[1] - a[1]), { gap, t } = toSegment(mouth.x, mouth.z, a, b)
        if (gap < near.gap) near = { gap, far: gone + long * t, upTo: i, spot: { x: lerp(a[0], b[0], t), z: lerp(a[1], b[1], t) } }
        gone += long
      }
      if (near.gap < DOORWAY && (!best || near.far + near.gap < closest || (near.far === best.far && way.run === grove))) {
        closest = near.far + near.gap
        best = { start, way, far: near.far, path: [...path.slice(0, near.upTo), [near.spot.x, near.spot.z]], midway: false }
      }
    }
    return best ?? this.wayBeside(mouth)
  }
  /** 入口在纜車站直直滑不會經過的雪道上時，站在那條雪道、入口前面 RUN_UP 公尺的地方。 */
  private wayBeside(mouth: { x: number; z: number }): Approach | null {
    const near = this.near(mouth.x, mouth.z).filter((n) => n.run.name && n.gap < DOORWAY).sort((a, b) => a.gap - b.gap)[0]
    if (!near) return null
    const { run } = near, along = Math.max(0, near.along - RUN_UP), { heading } = this.pointOn(run, along), { start } = this.entryTo(run)
    const path = Array.from({ length: Math.ceil((near.along - along) / LEG_STEP) + 1 }, (_, i) => this.pointOn(run, Math.min(near.along, along + i * LEG_STEP))).map((p): Point => [p.x, p.z])
    return { start, way: { run, along, heading }, far: near.along - along, path, midway: true }
  }
  /** 選起點時可以分享哪些：從這裡出發的雪道，以及路上的樹林區。 */
  sharedFrom(start: Start): Run[] { return [...this.waysFrom(start).map((w) => w.run), ...this.grovesFrom(start)].filter((r) => this.shareable(r)) }

  /** 還沒選過起點的人從這裡出發：只有初級道的起點裡落差最大的；都太短的話，就找有初級道可以選的。 */
  get gentlest(): Start {
    const most = (list: Start[]) => list.reduce((a, b) => (b.drop > a.drop ? b : a))
    const enough = most(this.starts).drop * WORTHWHILE, easy = (r: Run) => r.level === 'easy'
    const calm = this.starts.filter((s) => s.choices.every(easy) && s.drop > enough), some = this.starts.filter((s) => s.choices.some(easy))
    return most(calm.length ? calm : some.length ? some : this.starts)
  }

  /** 從起點選每一條雪道，一路放著滑到山腳會經過哪些滑道；相接的地方只畫一次。 */
  routesFrom(start: Start): Leg[] {
    const ways = this.waysFrom(start), legs: Leg[] = [], drawn = new Map<Run, number>()
    for (const way of ways.length ? ways : [{ run: start.run, along: start.along }]) {
      let run = way.run, from = way.along
      for (let i = 0; i < 20; i++) {
        const end = this.ending(run), done = drawn.get(run) ?? Infinity
        const to = Math.min(end?.at ?? run.length, done)
        if (from < done) drawn.set(run, from)
        if (to > from) legs.push(...this.legsOf(run, from, to))
        if (to === done || !end?.run) break
        run = end.run
        from = end.along
      }
    }
    return legs
  }
  /** 從滑道上某個位置一路放著滑到山腳，會經過哪些滑道。 */
  wayDown(run: Run, along: number): Leg[] {
    const legs: Leg[] = []
    for (let i = 0; i < 20; i++) {
      const end = this.ending(run), to = end?.at ?? run.length
      if (to > along) legs.push(...this.legsOf(run, along, to))
      if (!end?.run) break
      run = end.run
      along = end.along
    }
    return legs
  }
  private legsOf(run: Run, from: number, to: number): Leg[] {
    return this.stagesOf(run, from, to).map((part) => {
      const path: Point[] = []
      for (let s = part.from; s < part.to; s += LEG_STEP) path.push(this.spotOn(run, s))
      return { level: part.level, path: [...path, this.spotOn(run, part.to)] }
    })
  }
  private spotOn(run: Run, along: number): Point {
    const { x, z } = this.pointOn(run, along)
    return [x, z]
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

  /**
   * 在纜車的山下端（bottom）附近，找最近一塊空地當搭車處。山腳的要在終點線外側，才會先抵達再搭車。
   * uphill 是這裡的山上在哪一邊；轉乘的纜車去的是別座山，不能用 start 判斷。
   */
  private dock(lift: Lift, start: Start, bottom: { x: number; z: number }, uphill = start, pass = false): Dock {
    const foot = !pass && this.toFinish(bottom.x, bottom.z).gap < 150
    const fits = (x: number, z: number) => {
      if (this.docks.some((d) => Math.hypot(d.x - x, d.z - z) < DOCK_GAP) || this.postAt(x, z, 5)) return false
      for (let a = 0; a < 8; a++) if (this.buildingAt(x + Math.sin(a * Math.PI / 4) * 7, z + Math.cos(a * Math.PI / 4) * 7)) return false
      if (this.buildingAt(x, z)) return false
      if (!foot) return true
      const line = this.toFinish(x, z)
      const beyond = (x - line.x) * (uphill.x - line.x) + (z - line.z) * (uphill.z - line.z) < 0
      return beyond && line.gap > 12 && this.sees(line.x, line.z, x, z)
    }
    let spot = { x: bottom.x, z: bottom.z }
    // 不能站在車站裡，車廂會從身上掃過去
    const { ends: [t] } = lift
    // 站在纜繩旁邊，車廂才不會從頭上穿過去；一樣近的地方，選離雪道最近的
    for (let r = 6, best = Infinity; r <= 90 && best === Infinity; r += 4) {
      for (let k = 0; k < 20; k++) {
        const x = bottom.x + Math.sin((k / 20) * Math.PI * 2) * r, z = bottom.z + Math.cos((k / 20) * Math.PI * 2) * r
        if (!fits(x, z) || (t && Math.hypot(t.x - x, t.z - z) < 11)) continue
        const room = Math.max(0, Math.min(REACH, this.offRun(x, z)))
        if (room >= best) continue
        best = room
        spot = { x, z }
      }
    }
    let from = 0
    for (let s = 0; s < 80; s += 2) {
      const car = onLift(lift, s)
      if (this.buildingAt(car.x, car.z)) from = s + 8
    }
    return {
      lift, start, from, ...this.exit(lift, start), ...spot, heading: Math.atan2(start.x - spot.x, -(start.z - spot.z)),
      last: foot || !this.near(spot.x, spot.z).some((n) => n.run.through - n.along > 30),
    }
  }

  /** 在哪裡下車：車站裡，或是開進大房子以後從門口走出來。 */
  private exit(lift: Lift, start: Start): Pick<Dock, 'to' | 'door'> {
    const { length, ends, supports } = lift, top = supports.at(-1)!
    if (ends[1]) return { to: length - GET_OFF, door: null }
    let to = length
    while (to > length - 80 && this.buildingAt(onLift(lift, to).x, onLift(lift, to).z)) to -= 1
    const { x, z } = this.pointOn(start.run, start.along + 8), wall = this.buildingAt(top.x, top.z)
    if (!wall) return { to: length, door: null }
    // 從房子裡往起點直直走，第一次遇到的牆上開門
    let door = { x: top.x, z: top.z, heading: 0, far: Infinity }
    wall.path.forEach((b, i) => {
      const a = wall.path.at(i - 1)!, dx = b[0] - a[0], dz = b[1] - a[1], size = Math.hypot(dx, dz)
      if (size < 6) return
      const t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / size ** 2, 3 / size, 1 - 3 / size)
      const at = { x: a[0] + dx * t, z: a[1] + dz * t }, far = Math.hypot(at.x - x, at.z - z)
      if (far >= door.far) return
      const heading = Math.atan2(-dz, -dx) , out = this.buildingAt(at.x + Math.sin(heading), at.z - Math.cos(heading)) ? heading + Math.PI : heading
      door = { ...at, heading: out, far }
    })
    return { to: to + 3, door: { x: door.x, z: door.z, heading: door.heading } }
  }

  // ---- 樹木、纜車與建築 ----
  /** 樹林密度 0..1。 */
  forestAt(x: number, z: number) {
    const { cols, rows, forest } = this
    const u = clamp((x + this.halfX) / this.cell, 0, cols - 1.001), v = clamp((z + this.halfZ) / this.cell, 0, rows - 1.001)
    const i = Math.floor(u), j = Math.floor(v), o = j * cols + i
    return lerp(lerp(forest[o], forest[o + 1], u - i), lerp(forest[o + cols], forest[o + cols + 1], u - i), v - j)
  }

  /** 滑道兩側壓過的雪坡各有多寬，給雪場裡的人用；不在大雪坡上的就是滑道的寬度。 */
  shoulders(run: Run): Shoulders {
    const known = this.sides.get(run)
    if (known) return known
    const end = this.ending(run)?.at ?? run.length, count = Math.ceil(run.length / SHOULDER_STEP) + 1
    const measure = (side: 1 | -1) => {
      const wide = Array.from({ length: count }, (_, i) => {
        const along = Math.min(i * SHOULDER_STEP, run.length), own = this.widthAt(run, along)
        if (along < SHOULDER_FROM || along >= end) return own
        const { x, z, heading } = this.pointOn(run, along), cos = Math.cos(heading) * side, sin = Math.sin(heading) * side
        // 彎道不能站太外面，不然裡面的人會倒退、外面的人會飛快
        const a = this.pointOn(run, along - 15).heading, b = this.pointOn(run, along + 15).heading
        const most = Math.min(SHOULDER, (SHOULDER_BEND * 30) / Math.max(0.01, Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a)))))
        let far = own
        while (far + 2 <= most && this.roomy(run, x + cos * (far + 3), z + sin * (far + 3))) far += 2
        return far
      })
      // 寬窄慢慢變，頭尾收回滑道的寬度
      const last = Math.min(count - 1, Math.floor(end / SHOULDER_STEP))
      wide[0] = this.widthAt(run, 0)
      wide[last] = this.widthAt(run, last * SHOULDER_STEP)
      const taper = (i: number, from: number) => { wide[i] = Math.max(this.widthAt(run, i * SHOULDER_STEP), Math.min(wide[i], wide[from] + SHOULDER_STEP * SHOULDER_TAPER)) }
      for (let i = 1; i < count; i++) taper(i, i - 1)
      for (let i = count - 2; i >= 0; i--) taper(i, i + 1)
      return wide
    }
    const left = measure(-1), right = measure(1), things: Shoulders['things'] = []
    if (Math.max(...left, ...right) > run.width + 2) {
      for (const p of [...this.posts, ...[...this.loners.values()].map(({ x, z, scale }) => ({ x, z, radius: scale * 0.6 }))]) {
        let best = { gap: SHOULDER + 5, along: 0, side: 0 }
        for (let i = 1; i < run.path.length; i++) {
          const [a, b] = [run.path[i - 1], run.path[i]], { gap, t } = toSegment(p.x, p.z, a, b)
          if (gap < best.gap) best = { gap, along: lerp(run.reach[i - 1], run.reach[i], t), side: Math.sign((b[0] - a[0]) * (p.z - a[1]) - (b[1] - a[1]) * (p.x - a[0])) }
        }
        if (best.side) things.push({ along: best.along, side: best.side * best.gap, radius: p.radius })
      }
    }
    const found = { left, right, things }
    this.sides.set(run, found)
    return found
  }
  /** 這裡是不是壓過的雪坡，而且不在別條滑道、雪包或房子旁邊。 */
  private roomy(run: Run, x: number, z: number) {
    return this.offSlope(x, z) < -1 && !this.mogulsAt(x, z, 4) && !this.buildingAt(x, z, 4) && !this.near(x, z).some((n) => n.run !== run && n.gap < n.width + 1)
  }

  /** 這一格是不是單獨站在大雪坡上的樹。 */
  isLone(i: number, j: number) { return this.loners.has(treeKey(i, j)) }

  /** 樹木格點上的樹；同一格永遠得到同一棵，碰撞與畫面才會一致。 */
  treeAt(i: number, j: number): Tree | null {
    const lone = this.loners.get(treeKey(i, j))
    if (lone) return lone
    let x = (i + 0.14 + 0.72 * hash2(i, j)) * TREE_CELL, z = (j + 0.14 + 0.72 * hash2(i + 7919, j)) * TREE_CELL
    const luck = hash2(i, j + 6151)
    if (this.outside(x, z) > -2) return null
    const glade = this.groveAt(x, z)
    if (glade) {
      // 樹林區的樹站得密，但離彼此都有一段，每一道縫都過得去
      x = lerp((i + 0.5) * TREE_CELL, x, GROVE_JITTER)
      z = lerp((j + 0.5) * TREE_CELL, z, GROVE_JITTER)
      const lane = Math.min(...[-4, 0, 4].map((s) => { const p = this.laneAt(glade.grove, glade.along + s); return Math.hypot(p.x - x, p.z - z) }))
      if (lane < GROVE_LANE || luck > GROVE_DENSE[lane < GROVE_SIDE ? 0 : 1]) return null
    // 樹林裡幾乎每格都有，開闊處偶爾才有一棵
    } else if (luck > (this.inClump(x, z) ? DENSE : lerp(0.016, DENSE, clamp((this.forestAt(x, z) - 0.35) / 0.3, 0, 1)))) return null
    for (const k of this.keepouts.get(Math.floor(x / HASH_CELL) * 4096 + Math.floor(z / HASH_CELL)) ?? []) if (toSegment(x, z, k.a, k.b).gap < k.reach) return null
    if (this.clearance(x, z) < 2 || this.buildingAt(x, z, 4)) return null
    const size = hash2(i + 104729, j)
    // 樹林區的樹又瘦又高，才看得到縫在哪裡
    return { x, z, ...(glade ? { scale: 1.05 + size * 0.4, tall: 1.75 + hash2(i, j + 3571) * 0.5 } : { scale: 1 + size * size * 1.1, tall: 1 }), rot: size * 40, key: treeKey(i, j), frosted: hash2(i + 5051, j) < this.frostAt(x, z) }
  }

  /**
   * 在大雪坡上往 heading 滑，reach 公尺內會太靠近擋路的東西時，改從比較順的那一側繞過去；不用繞就照原本的方向。
   * loose 代表不在滑道上，除了單獨的樹，也要繞過樹叢、柱子和房子；滑道上本來就沒有這些。
   */
  skirt(x: number, z: number, heading: number, reach: number, loose: boolean) {
    let first = reach, turned = heading
    for (const t of this.bulky) {
      if (!loose && !t.lone) continue
      const dx = t.x - x, dz = t.z - z, far = Math.hypot(dx, dz), early = far - t.radius * 1.6
      if (early > first) continue
      // 從圓圈的切線過去；已經在圓圈裡就先橫著走出來
      const middle = Math.atan2(dx, -dz), half = far > t.radius ? Math.asin(t.radius / far) : Math.PI / 2
      const off = Math.atan2(Math.sin(heading - middle), Math.cos(heading - middle))
      if (Math.abs(off) >= half) continue
      const open = (side: number) => {
        const px = t.x + Math.cos(middle) * side * t.radius, pz = t.z + Math.sin(middle) * side * t.radius
        // 正旁邊和再早一點的地方都要是雪坡
        return [0, 0.7].every((k) => this.clearance(px - Math.sin(middle) * t.radius * k, pz + Math.cos(middle) * t.radius * k) < -1) && !this.postAt(px, pz, 1.5)
      }
      const near = off < 0 ? -1 : 1
      first = early
      turned = middle + half * (!open(near) && open(-near) ? -near : near)
    }
    return turned
  }

  /** 柱子、纜車站這類不會倒的東西。 */
  postAt(x: number, z: number, margin: number) {
    return this.posts.find((p) => Math.hypot(p.x - x, p.z - z) < p.radius + margin) ?? null
  }
  /** 在雪上滑倒的人會不會撞上東西：樹、柱子或房子。 */
  solidAt(x: number, z: number) {
    const i = Math.floor(x / TREE_CELL), j = Math.floor(z / TREE_CELL)
    for (let a = i - 1; a <= i + 1; a++) {
      for (let b = j - 1; b <= j + 1; b++) {
        const tree = this.treeAt(a, b)
        if (tree && Math.hypot(tree.x - x, tree.z - z) < 0.5 * tree.scale + 0.6) return true
      }
    }
    return !!this.postAt(x, z, 0.6) || !!this.buildingAt(x, z, 0.6)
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

  /** 纜車每隔一段立一根柱子，兩頭由車站撐著；會擋在滑道中間的就不立，只讓纜繩經過。 */
  private supports(path: Point[], tall: number, lows: [number, number], stations: boolean[]): Support[] {
    const out: Support[] = []
    for (let i = 1; i < path.length; i++) {
      const [a, b] = [path[i - 1], path[i]]
      const count = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / TOWER_GAP))
      for (let n = i === 1 ? 0 : 1; n <= count; n++) {
        const x = lerp(a[0], b[0], n / count), z = lerp(a[1], b[1], n / count)
        const end = (i === 1 && n === 0) || (i === path.length - 1 && n === count)
        out.push({ x, y: end ? lows[n === 0 ? 0 : 1] : this.heightAt(x, z) + tall, z, tower: !(end && stations[n === 0 ? 0 : 1]) && this.offRun(x, z) > 1 })
      }
    }
    // 兩根柱子中間的山坡如果隆起，車廂會碰到雪面，就在那裡多立一根
    const room = tall * 0.55, low = Math.min(...[out[0], out.at(-1)!].map((e) => e.y - this.heightAt(e.x, e.z))) - 0.5
    for (let i = 1; i < out.length && out.length < 90; i++) {
      const a = out[i - 1], b = out[i], span = Math.hypot(b.x - a.x, b.z - a.z)
      let worst = { over: Infinity, t: 0 }
      for (let t = 0; t <= 1; t += 4 / span) {
        // 靠近兩端的車站時，纜繩本來就會降下來
        const near = Math.min(i === 1 ? t * span : Infinity, i === out.length - 1 ? (1 - t) * span : Infinity)
        const over = lerp(a.y, b.y, t) - this.heightAt(lerp(a.x, b.x, t), lerp(a.z, b.z, t)) - Math.min(room, low + near * 0.12)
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

  /** 地圖上纜繩的盡頭，以及車廂往哪裡去；top 是山上那一頭。 */
  private tip(data: ResortData, i: number, top: boolean) {
    const path = top ? data.lifts[i].path : [...data.lifts[i].path].reverse(), [b, a] = [path.at(-1)!, path.at(-2)!]
    return { x: b[0], z: b[1], heading: Math.atan2(b[0] - a[0], -(b[1] - a[1])), span: Math.hypot(b[0] - a[0], b[1] - a[1]) }
  }

  /** 架一條纜車：兩頭找地方蓋車站，纜繩降到車站的高度，中間立柱子。 */
  private string(data: ResortData, i: number): Lift {
    const { name, kind, path, both, seats = 2, hood = false } = data.lifts[i], ropes = [...path]
    const lows: [number, number] = [0, 0]
    // 旁邊有另一條纜車的纜繩，車站會疊在一起
    const crowded = (x: number, z: number) => data.lifts.some((l, j) => j !== i && l.path.slice(1).some((b, k) => toSegment(x, z, l.path[k], b).gap < 8))
    const [bottom, top] = [false, true].map((up) => {
      const tip = this.tip(data, i, up), n = up ? 1 : 0, big = this.buildingAt(tip.x, tip.z), edge = this.outside(tip.x, tip.z) > -40
      if (big || edge) {
        lows[n] = this.heightAt(tip.x, tip.z) + 5.5
        return null
      }
      const far = setBack(this, kind, tip, up || !!both, crowded), [x, z] = around({ ...tip, side: 1 }, far, 0)
      ropes[up ? ropes.length - 1 : 0] = [x, z]
      // 車廂繞出去的那一圈，雪面可能比較高
      const ground = Math.max(...[[0, 0], [3, 0], [2, 3], [2, -3], [0, 3], [0, -3]].map(([o, a]) => this.heightAt(...around({ x, z, heading: tip.heading, side: 1 }, o, a))))
      lows[n] = ground + LOW[kind]
      return { x, z, y: lows[n], heading: tip.heading }
    })
    const side = data.lifts[i].side ?? this.sideOf(data, i, top ?? this.tip(data, i, true))
    // 面向站外時，山下那一頭的左右和山上相反，下車的那側也跟著反過來兩次
    const ends = [bottom, top].map((t) => t && { ...t, kind, side, hut: this.hut({ ...t, side }, kind) }) as Lift['ends']
    return strung({ name: placeName(name), kind, seats, hood }, this.supports(ropes, kind === 'gondola' ? 15 : 10, lows, [!!bottom, !!top]), side, ends)
  }

  /** 沿著雪道兩側輪流立燈桿（大雪坡上只立一側），離雪道遠一點，滑的人不會碰到；別條雪道、纜車和房子旁邊就換一側或往前後挪一點，都不行就不立。 */
  private lampsOn(run: Run): Lamp[] {
    const middle = this.pointOn(run, run.length / 2)
    if (this.offSlope(middle.x, middle.z) < 0) {
      // 大雪坡上只立在比較窄的那一側，寬的留給散開來滑的人
      const room = (side: number) => {
        let sum = 0
        for (let s = 20; s < run.length; s += 20) for (let d = this.widthAt(run, s) + 3; d < SHOULDER; d += 4) {
          const p = this.pointOn(run, s)
          if (!this.roomy(run, p.x + Math.cos(p.heading) * side * d, p.z + Math.sin(p.heading) * side * d)) break
          sum++
        }
        return sum
      }
      const side = room(-1) < room(1) ? -1 : 1
      return this.lampsAlong(run, (dark) => (dark > LAMP_DARK ? [side, -side] : [side]))
    }
    return this.lampsAlong(run, (_, n) => (n % 2 ? [-1, 1] : [1, -1]))
  }
  private lampsAlong(run: Run, sidesOf: (dark: number, n: number) => number[]): Lamp[] {
    const out: Lamp[] = []
    let last = 0
    for (let s = 20, n = 0; s < run.length - 10; s += LAMP_GAP, n++) {
      const sides = sidesOf(s - last, n)
      for (const [shift, side] of [0, 14, -14].flatMap((v) => sides.map((side) => [v, side]))) {
        const at = clamp(s + shift, 0, run.length), p = this.pointOn(run, at), d = side * (this.widthAt(run, at) + 3.2), x = p.x + Math.cos(p.heading) * d, z = p.z + Math.sin(p.heading) * d
        if (this.offRun(x, z) < 3 || this.buildingAt(x, z, 3) || this.outside(x, z) > -10) continue
        if (this.lifts.some((l) => l.supports.some((b, i) => i > 0 && toSegment(x, z, [l.supports[i - 1].x, l.supports[i - 1].z], [b.x, b.z]).gap < 7))) continue
        if (this.stations.some((t) => t.path.points.some((q) => Math.hypot(q[0] - x, q[1] - z) < 6))) continue
        // 大雪坡上離單獨的樹和柱子遠一點，才不會繞過這個又撞上那個
        if (this.offSlope(x, z) < 0 && (this.slopes.some((t) => t.lone.some((q) => Math.hypot(q[0] - x, q[1] - z) < LAMP_ROOM)) || this.lifts.some((l) => l.supports.some((t) => t.tower && Math.hypot(t.x - x, t.z - z) < LAMP_ROOM)))) continue
        last = at
        out.push({ x, z, heading: p.heading - side * Math.PI / 2 })
        break
      }
    }
    return out
  }

  /** 每根纜車柱子頂上一盞；太高的照不到雪，不放。 */
  private towerLanterns(): Lantern[] {
    return this.lifts.filter((l) => !l.reverse).flatMap((l) => l.supports.filter((s) => s.tower && s.y - this.heightAt(s.x, s.z) < TOWER_MOST).map(({ x, y, z }) => ({ x, y: y + LANTERN_UP, z, reach: 26, pole: false })))
  }
  /** 房子的角落外面立路燈，不是每棟都有；滑道、纜車和別的房子旁邊就不立。 */
  private streetLanterns(): Lantern[] {
    return this.buildings.flatMap(({ path }, i) => {
      if (hash2(i, 7321) < 0.35) return []
      const cx = path.reduce((sum, p) => sum + p[0], 0) / path.length, cz = path.reduce((sum, p) => sum + p[1], 0) / path.length
      const [px, pz] = path[Math.floor(hash2(i, 911) * path.length)], far = Math.hypot(px - cx, pz - cz) || 1
      const x = px + ((px - cx) / far) * 4, z = pz + ((pz - cz) / far) * 4
      if (this.clearance(x, z) < 8 || this.buildingAt(x, z, 2) || this.outside(x, z) > -10) return []
      if (this.lifts.some((l) => l.supports.some((b, k) => k > 0 && toSegment(x, z, [l.supports[k - 1].x, l.supports[k - 1].z], [b.x, b.z]).gap < 7))) return []
      if (this.stations.some((t) => t.path.points.some((q) => Math.hypot(q[0] - x, q[1] - z) < 6))) return []
      return [{ x, y: this.heightAt(x, z) + STREET_TALL, z, reach: 20, pole: true }]
    })
  }
  /** 站在這裡被橘燈照得多亮 0..1。 */
  lanternLight(x: number, z: number) {
    let most = 0
    for (const l of this.lanterns) most = Math.max(most, 1 - Math.hypot(l.x - x, l.z - z) / l.reach)
    return most
  }

  /** 雪道的入口在車站的哪一側，就從哪一側上來。 */
  private sideOf(data: ResortData, i: number, { x, z, heading }: { x: number; z: number; heading: number }): Lift['side'] {
    const tip = this.tip(data, i, true), start = data.starts.find((s) => Math.hypot(s.x - tip.x, s.z - tip.z) < (data.lifts[i].both || data.lifts[i].share ? 60 : 5))
    if (!start) return 1
    // 有好幾條可以選時，看最近的那一條
    const named = start.choices.map((c) => this.runs[c]).filter((r) => r.name), run = this.runs[start.run]
    const mouths = named.length > 1 ? named.map((r) => this.pointOn(r, this.mouthOf(r, start) + 8)) : [this.pointOn(run, run.reach[start.index] + 8)]
    const aside = (p: { x: number; z: number }) => ((p.x - x) * Math.cos(heading) + (p.z - z) * Math.sin(heading) < 0 ? -1 : 1)
    // 旁邊並排著另一條纜椅的那一側，滑出去會走到人家的車廂前面，能避就避
    const busy = (side: number) => data.lifts.some((l, j) => j !== i && [6, 10, 14].some((d) => {
      const [px, pz] = around({ ...tip, side: side as 1 | -1 }, -12, d)
      return l.path.slice(1).some((b, k) => toSegment(px, pz, l.path[k], b).gap < 3)
    }))
    const cost = (p: { x: number; z: number }) => Math.hypot(p.x - x, p.z - z) + (busy(aside(p)) ? 40 : 0)
    return aside(mouths.reduce((a, b) => (cost(b) < cost(a) ? b : a)))
  }

  /** 操作員的小屋：放在不下車的那一側，四周是雪道就不放。 */
  private hut(t: Pick<Terminal, 'x' | 'z' | 'heading' | 'side'>, kind: Lift['kind']): Terminal['hut'] {
    if (kind === 'gondola') return null
    for (const [out, aside] of [[-1, -6], [2, -6], [5, -5.5], [9, 0], [9, -4], [-4, -6.5]]) {
      const [x, z] = around(t, out, aside)
      if (this.offRun(x, z) > 2.6 && !this.buildingAt(x, z, 1)) return { x, z, rot: Math.atan2(t.x - x, t.z - z) }
    }
    return null
  }

  /** 在山上的車站附近，找不擋滑道又平坦的地方蓋一間小木屋，下車的人會滑過去休息；四周都是滑道就不蓋。 */
  private station(lift: Lift, i: number): Station[] {
    const t = lift.ends[1], top = lift.supports.at(-1)!
    if (this.outside(top.x, top.z) > -40) return []
    const others = this.lifts.flatMap((l) => l.ends.flatMap((e) => (e ? solidsOf(e) : []))).concat(this.stations.map(lodgeOf)).filter((o) => Math.hypot(o.x - top.x, o.z - top.z) < 45)
    const ropes = this.lifts.flatMap((l) => l.supports.slice(1).map((b, k): [Point, Point] => [[l.supports[k].x, l.supports[k].z], [b.x, b.z]]))
    const get = this.landing(lift)
    const spots: { cost: number; x: number; z: number }[] = []
    for (let n = 0; n < 64; n++) {
      const a = (n / 16) * Math.PI * 2, d = 14 + Math.floor(n / 16) * 4
      const x = top.x + Math.sin(a) * d, z = top.z + Math.cos(a) * d, room = this.offRun(x, z)
      if (room < 4 || this.buildingAt(x, z, 3) || others.some((o) => Math.hypot(o.x - x, o.z - z) < o.radius + 4.5)) continue
      // 不蓋在纜車的纜繩底下
      if (ropes.some(([p, q]) => toSegment(x, z, p, q).gap < 6)) continue
      spots.push({ x, z, cost: d / 2 - Math.min(room, 12) + Math.abs(this.heightAt(x, z) - this.heightAt(top.x, top.z)) * 1.5 })
    }
    // 路要試很多種彎法，只替最好的幾個地方找
    const best = spots.sort((a, b) => a.cost - b.cost).slice(0, 7).map(({ x, z, cost }) => {
      const door = Math.atan2(x - top.x, -(z - top.z)), to = { x: x - Math.sin(door) * 2.6, z: z + Math.cos(door) * 2.6, heading: door }
      const bad = (px: number, pz: number) => (this.offRun(px, pz) < 0.5 ? 2 : 0) + this.hazard(lift, px, pz, others), path = bend(get, to, lift.side, bad)
      return { x, z, path, cost: cost + (t ? path.points.reduce((sum, [px, pz]) => sum + bad(px, pz), 0) : 0) }
      // 繞不過車站柱子的地方不能蓋
    }).filter(({ path }) => !t || !path.points.some(([px, pz]) => others.some((o) => Math.hypot(o.x - px, o.z - pz) < o.radius + 0.1))).sort((a, b) => a.cost - b.cost)[0]
    return best ? [{ x: best.x, z: best.z, rot: Math.atan2(top.x - best.x, top.z - best.z), scale: 1.15, color: i % 4, lift, path: best.path }] : []
  }

  /** 下車的路經過這裡有多不好：撞到柱子，或走到下山的車廂前面。 */
  private hazard(lift: Lift, x: number, z: number, solids: Post[]) {
    let bad = 0
    for (const o of solids) if (Math.hypot(o.x - x, o.z - z) < o.radius + 0.9) bad += 30
    const t = lift.ends[1]
    if (!t) return bad
    const sin = Math.sin(t.heading), cos = Math.cos(t.heading), out = (x - t.x) * sin - (z - t.z) * cos, aside = ((x - t.x) * cos + (z - t.z) * sin) * t.side
    // 下山的車廂剛離開車站時還很低；轉彎的外側也會掃過來
    if ((aside < 0.6 && aside > -4 && out < 0 && out > -26) || (aside < 1.5 && out >= 0 && Math.hypot(out, aside) < 4)) bad += 6
    return bad
  }

  /** 剛下車的位置，和踏出去的方向；車廂的門開在旁邊，纜椅是往前滑。 */
  private landing(lift: Lift) {
    const at = onLift(lift, lift.length - GET_OFF)
    return lift.kind === 'gondola' ? { ...at, heading: at.heading + (lift.side * Math.PI) / 2 } : at
  }

  /** 下車以後，滑到 way 的入口（往前 lead 公尺）的路。滑到一半換一條的話，from 是現在的位置。 */
  leadOut({ lift, door }: Dock, { run, along }: Way, lead = 8, from?: { x: number; z: number; heading: number }): Trail {
    const to = this.pointOn(run, along + lead)
    if (door) return bend(from ?? { x: door.x - Math.sin(door.heading) * 1.5, z: door.z + Math.cos(door.heading) * 1.5, heading: door.heading }, to, 0, (x, z) => (this.postAt(x, z, 0.9) ? 30 : 0))
    const get = from ?? this.landing(lift), near = this.posts.filter((o) => Math.hypot(o.x - get.x, o.z - get.z) < 60)
    return bend(get, to, from ? 0 : lift.side, (x, z) => this.hazard(lift, x, z, near) + (this.buildingAt(x, z, 0.8) ? 30 : 0))
  }
}
