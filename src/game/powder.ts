import { clamp } from './terrain'

/**
 * 沒有壓過的滑道：鋪著一層鬆雪，板子會陷下去，滑得慢一點；其中一側留一條壓平的路，新手從那裡下去。
 * along 是滑道上的長度，side 是在中線右邊幾公尺。地形不變，只有雪的鬆軟程度不同。
 */

/** 設定檔寫的：在 run 的 from 到 to 之間（公尺）；flat 是哪一邊留一條壓平的，1 是往下看的右邊 */
export interface PowderData { run: number; from: number; to: number; flat: 1 | -1 }

/** 在鬆雪路段的哪裡。depth 是雪有多鬆 0..1，壓平的那條上是 0；half 是滑道這裡的半寬 */
export interface PowderSpot { flat: 1 | -1; along: number; side: number; half: number; depth: number }

/** 壓平的那條有多寬，以及從壓平到最鬆隔幾公尺 */
export const PACKED = 7
const EDGE = 1.6
/** 頭尾慢慢變鬆、變實 */
const RAMP = 14

const smooth = (t: number) => { const c = clamp(t, 0, 1); return c * c * (3 - 2 * c) }

/** 雪有多鬆 0..1。 */
export function powderDepth({ from, to, flat }: Pick<PowderData, 'from' | 'to' | 'flat'>, along: number, side: number, half: number) {
  return smooth((along - from) / RAMP) * smooth((to - along) / RAMP) * smooth((half - PACKED - side * flat) / EDGE)
}
/** 壓平的那條的中間，在滑道中線右邊幾公尺。 */
export const packedMiddle = (flat: 1 | -1, half: number) => flat * (half - PACKED / 2)
/** 站在壓平的那條上（包含滑出滑道邊緣一點點）。 */
export const onPacked = ({ flat, side, half }: PowderSpot) => side * flat > half - PACKED && side * flat < half + 4
