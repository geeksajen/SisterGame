import { clamp } from './terrain'

/**
 * 雪場裡的 PARK：跳台、箱子、鐵桿、波浪、小雪牆和彎道雪牆。擺在原本的雪道上，其中一側留一條平的路，不想玩的人從那裡滑下去。
 * at 是滑道上的長度，side 是在中線右邊幾公尺。每個道具自己的座標裡，s 是順著滑多遠，u 是往右多遠（公尺）。
 */

export type PropKind = 'small' | 'medium' | 'big' | 'giant' | 'box' | 'rail' | 'wave' | 'wall' | 'bankL' | 'bankR'

/** 設定檔寫的：在 run 的 from 到 to 之間（公尺）；flat 是哪一邊留一條平的，1 是往下看的右邊 */
export interface ParkData { run: number; from: number; to: number; flat: 1 | -1; props: [kind: PropKind, at: number, side: number][] }

/** 平的那條有多寬 */
export const LANE_WIDE = 8

interface Shape {
  /** 上坡多長、多高、半寬 */
  long: number; tall: number; half: number
  /** 跳台後面平的一段，和給人落地的下坡各多長 */
  table?: number; down?: number
  /** 滑得上去的檯面多長；檯面離雪面 tall 公尺 */
  deck?: number
}
const SHAPES: Record<PropKind, Shape> = {
  small: { long: 7, tall: 1.05, half: 2.4, table: 3, down: 7 },
  medium: { long: 10, tall: 1.9, half: 2.8, table: 6, down: 11 },
  big: { long: 12, tall: 2.7, half: 3.2, table: 9, down: 14 },
  giant: { long: 16, tall: 3.5, half: 3.6, table: 14, down: 19 },
  box: { long: 5, tall: 0.5, half: 0.75, deck: 12 },
  rail: { long: 5, tall: 0.7, half: 0.16, deck: 13 },
  wave: { long: 40, tall: 0.95, half: 4.4 },
  wall: { long: 14, tall: 2.8, half: 3.4 },
  // 彎道雪牆：愈往外側愈高，L 是左邊高、往右轉，R 相反
  bankL: { long: 28, tall: 2.6, half: 3.2 },
  bankR: { long: 28, tall: 2.6, half: 3.2 },
}
/** 波浪每顆多長 */
const WAVE = 10
/** 彎道雪牆的頭尾各用多長慢慢升起、降下 */
const EASE = 9
/** 兩側多寬慢慢降下去；小雪牆的邊緣後面多長降回雪面；檯面後面的小雪坡多長降回去 */
const FLANK = 1.5, BACK = 2.4, TAIL = 0.5
/** 上坡愈後面愈陡，邊緣才會往上翹 */
const CURVE = 2
/** 箱子和鐵桿前面的小雪坡，比檯面寬多少 */
const APRON = 0.8
/** 離檯面中間這麼近就算滑上去：從小雪坡上去的，和從空中落下來的 */
const MOUNT = 1.25, CATCH = 1.1

/** 擺在山上的一個道具。x、z 是起點中央。 */
export interface Prop extends Shape { kind: PropKind; at: number; side: number; x: number; z: number; heading: number; sin: number; cos: number; whole: number }

const smooth = (t: number) => { const k = clamp(t, 0, 1); return k * k * (3 - 2 * k) }

/** p 是滑道上 at 那裡的中線。 */
export function setProp(kind: PropKind, at: number, side: number, p: { x: number; z: number; heading: number }): Prop {
  const shape = SHAPES[kind], sin = Math.sin(p.heading), cos = Math.cos(p.heading)
  return { kind, at, side, x: p.x + cos * side, z: p.z + sin * side, heading: p.heading, sin, cos, whole: shape.long + (shape.table ?? 0) + (shape.down ?? 0) + (shape.deck ?? 0) + (kind === 'wall' ? BACK : 0), ...shape }
}
export function onProp({ x, z, sin, cos }: Prop, px: number, pz: number) {
  const dx = px - x, dz = pz - z
  return { s: dx * sin - dz * cos, u: dx * cos + dz * sin }
}
/** 彎道雪牆哪一邊高：1 是右邊，-1 是左邊，不是彎道雪牆就是 0。 */
export const bankOf = ({ kind }: Prop) => (kind === 'bankR' ? 1 : kind === 'bankL' ? -1 : 0)
/** 道具上的位置換回座標。 */
export const spotOf = ({ x, z, sin, cos }: Prop, s: number, u: number) => ({ x: x + sin * s + cos * u, z: z - cos * s + sin * u })
/** 雪堆的部分有多寬（中間到一邊），包含兩側降下去的。 */
export const reachOf = (p: Prop) => p.half + FLANK + (p.deck ? APRON : 0)

/** 雪比原本的雪面高多少；箱子和鐵桿只算前面的小雪坡，檯面另外算。 */
export function riseOf(p: Prop, s: number, u: number) {
  const { kind, long, tall } = p, aside = Math.abs(u)
  if (s <= 0 || s >= p.whole || aside >= reachOf(p)) return 0
  const across = smooth((reachOf(p) - aside) / FLANK)
  if (kind === 'wave') return (tall * across * (1 - Math.cos((s / WAVE) * Math.PI * 2))) / 2
  if (bankOf(p)) return tall * across * smooth((u * bankOf(p) + p.half) / (p.half * 1.9)) * smooth(s / EASE) * smooth((long - s) / EASE)
  if (p.deck) return s <= long ? tall * across * (s / long) : tall * across * smooth(1 - (s - long) / TAIL)
  const up = Math.min(1, s / long) ** CURVE
  if (kind === 'wall') {
    // 往外側愈來愈高，內側幾乎貼著雪面
    const bank = 0.1 + 0.9 * smooth((u + p.half) / (p.half * 1.7))
    return tall * across * bank * (s <= long ? up : 1 - smooth((s - long) / BACK))
  }
  if (s <= long) return tall * across * up
  // 邊緣後面先低一點，看得出是一道邊；再來是平的，最後是落地的下坡
  const past = s - long, top = 1 - 0.22 * smooth(past / 0.8)
  return tall * across * top * (1 - smooth((past - p.table!) / p.down!))
}

/** 會讓人飛起來的邊緣；沒有的是 null。 */
export const lipOf = (p: Prop) => (p.deck || p.kind === 'wave' || bankOf(p) ? null : p.long)

/** 這一步從 a 滑到 b，有沒有滑過邊緣。 */
export function overLip(p: Prop, a: { x: number; z: number }, b: { x: number; z: number }) {
  const lip = lipOf(p)
  if (lip === null) return false
  const from = onProp(p, a.x, a.z), to = onProp(p, b.x, b.z)
  return from.s < lip && to.s >= lip && Math.abs(to.u) < p.half + FLANK * 0.6
}
/** 照這個方向和速度，還有幾秒滑到邊緣；不在上坡上是 null。 */
export function untilLip(p: Prop, x: number, z: number, heading: number, speed: number) {
  const lip = lipOf(p), { s, u } = onProp(p, x, z), along = Math.cos(heading - p.heading) * speed
  return lip !== null && s > 0 && s < lip && Math.abs(u) < p.half + FLANK * 0.6 && along > 1 ? (lip - s) / along : null
}

/** 在檯面的哪裡；falling 是從空中落下來的，只要碰到檯面就算，不然要從前面的小雪坡滑上去。 */
export function onDeck(p: Prop, x: number, z: number, falling: boolean) {
  if (!p.deck) return null
  const { s, u } = onProp(p, x, z), end = p.long + p.deck
  return s >= p.long && s < (falling ? end - 1 : p.long + 1.5) && Math.abs(u) < (falling ? p.half + CATCH : MOUNT) ? { s, u } : null
}
/** 在雪面上碰到檯面的側邊時，要被推到多遠；沒碰到是 null。 */
export function besideDeck(p: Prop, x: number, z: number) {
  if (!p.deck) return null
  const { s, u } = onProp(p, x, z), edge = p.half + 0.35
  return s > p.long + 1.5 && s < p.whole && Math.abs(u) < edge ? spotOf(p, s, (u < 0 ? -1 : 1) * edge) : null
}
