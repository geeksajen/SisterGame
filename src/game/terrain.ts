/**
 * 雪坡的數學形狀。模擬與畫面都從這裡取高度，所以看到的地形就是碰得到的地形。
 * 下坡方向是 -z；「距離」d = -z。
 */

/** 雪道中線的 x 座標：兩個不同頻率的彎道疊在一起，不會很快看出重複。 */
export const trackCenter = (z: number) => Math.sin(z * 0.012) * 14 + Math.sin(z * 0.031) * 4.5

/** 平整雪道的半寬，超出後開始往上變成山壁。 */
export const TRACK_HALF_WIDTH = 13

export function groundHeight(x: number, z: number) {
  const side = Math.max(0, Math.abs(x - trackCenter(z)) - TRACK_HALF_WIDTH)
  return (
    0.3 * z +
    Math.sin(z * 0.02) * 2.6 +
    Math.sin(x * 0.3 + z * 0.1) * 0.28 +
    Math.sin(z * 0.17 + 1) * 0.3 +
    Math.pow(side, 1.35) * 0.17
  )
}

/** 沿下坡方向的坡角（弧度，正值代表往下）。 */
export function slopePitch(x: number, z: number) {
  return Math.atan((groundHeight(x, z + 0.7) - groundHeight(x, z - 0.7)) / 1.4)
}

/** 橫向坡度 dH/dx。 */
export function crossSlope(x: number, z: number) {
  return (groundHeight(x + 0.5, z) - groundHeight(x - 0.5, z)) / 1
}

/** 可重現的亂數（mulberry32）。 */
export function createRandom(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** 整數格點雜湊，回傳 0..1；相鄰區塊用同一格點會得到同一個值，接縫才會密合。 */
export function hash2(x: number, z: number) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(z | 0, 668265263)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
/** 與影格率無關的平滑趨近。 */
export const damp = (a: number, b: number, rate: number, dt: number) => lerp(a, b, 1 - Math.exp(-rate * dt))
