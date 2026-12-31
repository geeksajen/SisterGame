import { clamp, hash2, lerp } from './terrain'

/**
 * 沒有壓過的雪：樹林區裡一團一團軟軟的起伏，樹根旁邊堆高、貼著樹幹的地方凹下去。
 * 和雪包一樣，高度算在雪面裡，但坡度、速度和起跳都不看它，膝蓋會吸收。
 */

/** 大團和小團的起伏多高、大約幾公尺一團 */
const SWELL = 0.95, SWELL_SIZE = 6.5
const RIPPLE = 0.32, RIPPLE_SIZE = 2.6
/** 樹根旁邊的雪堆多高、離樹幹多遠，以及貼著樹幹的凹洞多深 */
const MOUND = 0.32, MOUND_AT = 1.15
const WELL = 0.28
/** 整片往下放一點，平均起來和原本的雪面差不多高 */
const SETTLE = 0.6
/** 最低會低到哪裡；底下的地形要沉得比這個深 */
export const LOWEST = SETTLE + WELL
/** 從頭尾往裡面走這麼多公尺，才從壓過的雪完全變成鬆雪；兩側比較短 */
const FADE = 45
const FADE_SIDE = 6

/** 平滑起伏的亂數 0..1。 */
export const billow = (u: number, v: number) => {
  const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b)
  return lerp(lerp(hash2(i, j), hash2(i + 1, j), s), lerp(hash2(i, j + 1), hash2(i + 1, j + 1), s), t)
}

/** 雪有多像沒壓過的 0..1。deep 是離頭尾多遠，side 是離兩側邊界多遠，都在樹林區裡面。 */
export function wildness(deep: number, side: number) {
  const t = clamp(deep / FADE, 0, 1)
  return t * t * (3 - 2 * t) * clamp(side / FADE_SIDE, 0, 1)
}

/** 這裡的雪比平的雪面高多少公尺；trees 是附近的樹。 */
export function driftHeight(x: number, z: number, trees: readonly { x: number; z: number }[]) {
  let h = billow(x / SWELL_SIZE, z / SWELL_SIZE) * SWELL + billow(x / RIPPLE_SIZE + 40, z / RIPPLE_SIZE) * RIPPLE - SETTLE
  for (const t of trees) {
    const r = Math.hypot(t.x - x, t.z - z)
    if (r < 3) h += MOUND * Math.exp(-((r - MOUND_AT) ** 2) / 0.35) - WELL * Math.exp(-(r * r) / 0.25)
  }
  return h
}

/** 鋪著鬆雪的滑道上，人跟著浮沉的雪面 0..1，0.5 是平的。只有畫面用，不算進雪面高度。 */
export const snowSwell = (x: number, z: number) => billow(x / 7.5, z / 7.5) * 0.7 + billow(x / 3.2 + 40, z / 3.2) * 0.3
