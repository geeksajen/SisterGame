import * as THREE from 'three'
import { findBoard, type BoardId } from '../carve'
import { lerp } from '../terrain'
import { merged, placed } from './models'

/**
 * 單板的樣子：板形、花紋、固定器，以及兩隻腳站的角度。
 * 原點在雪面上、整塊板的中間；板頭朝 -z，前刃（腳尖那邊）在 +x，也就是左腳在前的人。
 */

/** 真實的一公尺，在角色的尺寸裡是多長；和雙板的比例一樣 */
const METRE = 1.13
/** 板子多厚，以及底面離雪地多高 */
const THICK = 0.045
const FLOOR = 0.02
/** 固定器的底座多厚；靴子踩在這上面 */
const PLATE = 0.035
export const SOLE = FLOOR + THICK + PLATE

/** 一道橫切面：在 z（-1 是板頭、1 是板尾），左右邊緣在哪裡，翹起來多高 */
type Rib = readonly [z: number, left: number, right: number, lift: number]
/** 左右對稱的橫切面 */
const rib = (z: number, half: number, lift = 0): Rib => [z, -half, half, lift]
/** 板尾和板頭一樣 */
const twin = (ribs: Rib[]) => [...ribs, ...ribs.filter(([z]) => z < 0).map(([z, left, right, lift]): Rib => [-z, left, right, lift]).reverse()]

/** 花紋：從 from 到 to，左右各在板寬的幾成（-1 是左緣、1 是右緣）；taper 是另一頭的左右。 */
interface Mark { from: number; to: number; left: number; right: number; taper?: [left: number, right: number] }

interface Deck {
  /** 板形；燕尾板的尾巴是分開的兩塊 */
  outline: Rib[]
  tails?: Rib[][]
  marks: Mark[]
  /** 板面和花紋的顏色對調 */
  swapped?: boolean
  /** 兩腳離中間多遠，以及一起往板尾移多少（角色的尺寸） */
  apart: number
  back: number
  /** 前腳、後腳的腳尖往板頭轉幾度；0 是和板子垂直，負的是朝板尾 */
  front: number
  rear: number
  /** 競速用的硬靴和金屬固定器，沒有背板 */
  hard?: boolean
}

const RACE: Rib[] = [rib(-1, 0.05, 0.13), rib(-0.97, 0.105, 0.1), rib(-0.92, 0.138, 0.06), rib(-0.84, 0.15, 0.02), rib(-0.6, 0.142), rib(0, 0.128), rib(0.62, 0.142), rib(0.93, 0.15), rib(1, 0.14, 0.02)]
const HAMMER: Rib[] = [rib(-1, 0.168, 0.085), rib(-0.95, 0.182, 0.055), rib(-0.87, 0.182, 0.015), rib(-0.6, 0.168), rib(0, 0.15), rib(0.6, 0.168), rib(0.89, 0.182, 0.005), rib(0.96, 0.182, 0.03), rib(1, 0.168, 0.05)]
const TWIN: Rib[] = twin([rib(-1, 0.055, 0.17), rib(-0.97, 0.108, 0.14), rib(-0.92, 0.15, 0.095), rib(-0.85, 0.173, 0.045), rib(-0.76, 0.18, 0.01), rib(-0.45, 0.162), rib(0, 0.147)])

const DECKS: Partial<Record<BoardId, Deck>> = {
  psl: {
    outline: RACE, apart: 0.25, back: 0.02, front: 62, rear: 58, hard: true,
    marks: [{ from: -0.9, to: 0.95, left: -0.1, right: 0.1, taper: [-0.62, 0.62] }],
  },
  pgs: {
    outline: RACE, apart: 0.25, back: 0.03, front: 60, rear: 55, hard: true,
    marks: [{ from: -0.88, to: 0.95, left: -0.78, right: -0.4 }, { from: -0.88, to: 0.95, left: 0.4, right: 0.78 }],
  },
  hh: {
    outline: HAMMER, apart: 0.29, back: 0.02, front: 36, rear: 27,
    marks: [{ from: -0.99, to: -0.78, left: -0.94, right: 0.94 }, { from: 0.78, to: 0.99, left: -0.94, right: 0.94 }, { from: -0.7, to: 0.7, left: -0.1, right: 0.1 }],
  },
  all: {
    outline: TWIN, apart: 0.29, back: 0.02, front: 15, rear: -6,
    marks: [{ from: -0.95, to: -0.6, left: -0.72, right: 0.72, taper: [-0.2, 0.2] }, { from: 0.6, to: 0.95, left: -0.2, right: 0.2, taper: [-0.72, 0.72] }],
  },
  park: {
    outline: TWIN, apart: 0.31, back: 0, front: 15, rear: -15, swapped: true,
    // 兩頭都是方格，倒著滑也一樣
    marks: [-1, 1].flatMap((s) => [0, 1, 2].map((n) => { const a = s * (0.58 + n * 0.13), b = a + s * 0.13, half = (n % 2 ? 1 : -1) * s; return { from: Math.min(a, b), to: Math.max(a, b), left: half < 0 ? -0.86 : 0, right: half < 0 ? 0 : 0.86 } })),
  },
  pow: {
    outline: [rib(-1, 0.05, 0.21), rib(-0.96, 0.115, 0.175), rib(-0.9, 0.17, 0.125), rib(-0.81, 0.208, 0.06), rib(-0.68, 0.218, 0.015), rib(-0.3, 0.186), rib(0.15, 0.16), rib(0.5, 0.165), rib(0.74, 0.168)],
    tails: [-1, 1].map((s) => [[0.74, -0.168, 0, 0], [0.86, -0.165, -0.045, 0.01], [1, -0.135, -0.09, 0.03]].map(([z, a, b, lift]): Rib => (s < 0 ? [z, a, b, lift] : [z, -b, -a, lift]))),
    apart: 0.28, back: 0.09, front: 21, rear: 3,
    marks: [{ from: -0.95, to: -0.52, left: -0.8, right: 0.8, taper: [-0.36, 0.36] }, { from: -0.52, to: 0.7, left: -0.06, right: 0.06 }],
  },
}
const RADIAN = Math.PI / 180

/** 兩隻腳踩在哪裡、朝哪邊。z 往板尾為正；turn 是腳尖往板頭轉多少（弧度），0 是和板子垂直。 */
export interface Footing { z: number; turn: number }
export interface Mount {
  front: Footing
  rear: Footing
  /** 放鬆站著時，身體面向板頭的哪個角度：0 是正對板頭，π/2 是完全側身 */
  facing: number
  /** 板面最窄處的一半，立刃時要抬高這麼多才不會插進雪裡 */
  waist: number
}
const MOUNTS = new Map<BoardId, Mount>()
/** 這塊板怎麼站。雙板的 id 會當成全能板。 */
export function mountOf(id: BoardId): Mount {
  const kept = MOUNTS.get(id)
  if (kept) return kept
  const { apart, back, front, rear } = DECKS[id] ?? DECKS.all!
  const mount = {
    front: { z: back - apart, turn: front * RADIAN }, rear: { z: back + apart, turn: rear * RADIAN },
    // 肩膀和腰會比兩腳再打開一點，面向前方
    facing: (90 - (front + rear) / 2) * 0.86 * RADIAN, waist: 0.15,
  }
  MOUNTS.set(id, mount)
  return mount
}

/** 從正上方看下去的板形和花紋，介面拿來畫雪板架；swapped 是板面和花紋的顏色對調。 */
export function deckArt(id: BoardId) {
  const { outline, tails = [], marks, swapped = false } = DECKS[id] ?? DECKS.all!
  // 燕尾插在雪裡看不到，畫成平的就好
  const board: Rib[] = tails.length ? [...outline, rib(1, 0.17)] : outline
  return { board, marks: marks.map((mark) => inlay(outline, mark)), swapped }
}

/** 把一排橫切面連成一塊板。 */
function plank(ribs: readonly Rib[], half: number, bottom: number, thick: number) {
  const points: number[] = []
  const corner = ([z, left, right, lift]: Rib, side: 0 | 1, top: boolean) => [side ? right : left, bottom + lift + (top ? thick : 0), z * half]
  const quad = (...corners: number[][]) => { for (const i of [0, 1, 2, 0, 2, 3]) points.push(...corners[i]) }
  const cap = (r: Rib, left: 0 | 1, right: 0 | 1) => quad(corner(r, left, true), corner(r, left, false), corner(r, right, false), corner(r, right, true))
  for (let i = 1; i < ribs.length; i++) {
    const a = ribs[i - 1], b = ribs[i]
    quad(corner(a, 0, true), corner(b, 0, true), corner(b, 1, true), corner(a, 1, true))
    quad(corner(a, 1, false), corner(b, 1, false), corner(b, 0, false), corner(a, 0, false))
    quad(corner(a, 0, true), corner(a, 0, false), corner(b, 0, false), corner(b, 0, true))
    quad(corner(b, 1, true), corner(b, 1, false), corner(a, 1, false), corner(a, 1, true))
  }
  cap(ribs[0], 1, 0)
  cap(ribs.at(-1)!, 0, 1)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
  g.computeVertexNormals()
  return g
}

/** 花紋順著板面的彎度貼上去。 */
function inlay(ribs: readonly Rib[], { from, to, left, right, taper = [left, right] }: Mark): Rib[] {
  /** 板面在 z 的地方多寬、翹多高 */
  const at = (z: number) => {
    const i = Math.max(1, ribs.findIndex((r) => r[0] >= z)), a = ribs[i - 1], b = ribs[i], t = (z - a[0]) / (b[0] - a[0])
    return { half: lerp(a[2], b[2], t), lift: lerp(a[3], b[3], t) }
  }
  return [from, ...ribs.map((r) => r[0]).filter((z) => z > from + 0.01 && z < to - 0.01), to].map((z) => {
    const { half, lift } = at(z), t = (z - from) / (to - from)
    return [z, half * lerp(left, taper[0], t), half * lerp(right, taper[1], t), lift]
  })
}

const box = (w: number, h: number, d: number, x: number, y: number, z: number, tip = 0) => placed(new THREE.BoxGeometry(w, h, d), { at: [x, y, z], turn: [tip, 0, 0] })
/** 一隻腳的固定器，腳尖朝 -z。軟靴的有背板，硬靴只有前後兩個金屬扣。 */
const binding = (hard: boolean) => (hard
  ? [box(0.15, PLATE, 0.42, 0, PLATE / 2, 0), box(0.17, 0.09, 0.05, 0, 0.06, -0.2), box(0.17, 0.09, 0.05, 0, 0.06, 0.18)]
  : [box(0.22, PLATE, 0.36, 0, PLATE / 2, 0), box(0.2, 0.3, 0.045, 0, 0.17, 0.215, 0.16), box(0.245, 0.05, 0.09, 0, 0.27, -0.03), box(0.235, 0.05, 0.08, 0, 0.13, -0.19)])

/** 做一塊單板：板面、花紋和固定器分開，照造型的顏色上色（accent 和 trim），固定器是深色的。 */
export function deckParts(id: BoardId): { slot: 'accent' | 'trim' | 'dark'; geometry: THREE.BufferGeometry }[] {
  const { outline, tails = [], marks, swapped = false, hard = false } = DECKS[id] ?? DECKS.all!
  const half = (findBoard(id).length / 200) * METRE, { front, rear } = mountOf(id)
  return [
    { slot: swapped ? 'trim' : 'accent', geometry: merged([outline, ...tails].map((ribs) => plank(ribs, half, FLOOR, THICK))) },
    { slot: swapped ? 'accent' : 'trim', geometry: merged(marks.map((mark) => plank(inlay(outline, mark), half, FLOOR + THICK, 0.006))) },
    { slot: 'dark', geometry: merged([front, rear].flatMap(({ z, turn }) => binding(hard).map((g) => placed(g, { at: [0, FLOOR + THICK, z], turn: [0, turn - Math.PI / 2, 0] })))) },
  ]
}
