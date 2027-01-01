import { snowSwell } from '../drift'
import type { Resort } from '../resort'
import { clamp, lerp } from '../terrain'
import type { SnowSpray } from './effects'

/** 在鬆雪裡滑的樣子：陷下去、浮起來、揚起雪霧。玩家和一起滑的朋友共用，看起來才一樣。只有畫面，不影響速度。 */

/** 浮沉：press 壓著轉彎多陷多少（公尺），pop 換邊時往上浮多快（公尺／秒） */
const FLOAT = { press: 0.2, pop: 1.7 }
/** 慢的時候陷多深、有速度浮起來以後還陷多深（公尺） */
export const SUNKEN = 0.5
const AFLOAT = 0.36
/** 鬆雪滑道的起伏，把人往上推多少（公尺） */
const SWELL = 0.3
/** 樹林區沒壓過的雪看起來有多鬆 0..1；只是樣子，不影響速度 */
export const GROVE_SOFT = 0.95

/** 鬆雪滑道的雪面往上推多少；樹林裡的雪面本來就有高低，不用再疊一層。 */
export const swellAt = (x: number, z: number) => (snowSwell(x, z) - 0.5) * 2 * SWELL
/** 這裡的雪看起來多鬆 0..1，和雪面往上推多少。 */
export function softAt(resort: Resort, x: number, z: number) {
  const powder = resort.powderAt(x, z)
  return powder ? { loose: powder.depth, swell: swellAt(x, z) } : { loose: resort.wildAt(x, z) * GROVE_SOFT, swell: 0 }
}

/** 陷進雪裡多深（公尺）、往下沉的速度（公尺／秒）、正壓著哪一邊 */
export interface Depth { sunk: number; sinking: number; leaned: number }
/** 壓下去陷得深，換邊時浮起來。edge 是往哪邊壓多少 -1..1，swell 是雪面往上推多少，dip 是落地的衝力。沉到底的那一下回傳 true。 */
export function float(at: Depth, dt: number, speed: number, loose: number, edge: number, swell = 0, dip = 0) {
  const going = clamp((speed - 4) / 10, 0, 1)
  const want = loose * (lerp(SUNKEN, AFLOAT, going) + (Math.min(1, Math.abs(edge)) - 0.35) * FLOAT.press - swell * going + Math.max(0, dip) * 0.8)
  const side = Math.abs(edge) > 0.3 ? Math.sign(edge) : 0
  if (side && side !== at.leaned) {
    if (at.leaned) at.sinking -= FLOAT.pop * loose * going
    at.leaned = side
  } else if (Math.abs(edge) < 0.05) at.leaned = 0
  const before = at.sinking
  for (let i = 0; i < 4; i++) {
    at.sinking += ((want - at.sunk) * 70 - at.sinking * 9) * (dt / 4)
    at.sunk = clamp(at.sunk + at.sinking * (dt / 4), 0, 0.8)
  }
  if (at.sunk <= 0) at.sinking = Math.max(0, at.sinking)
  return before > 0.35 && at.sinking <= 0.35 && loose > 0.3
}

interface Spot { x: number; y: number; z: number; heading: number; speed: number }
/** 沉到底的那一下，雪往兩邊撲上來。 */
export function splash({ mist }: SnowSpray, { x, y, z, heading, speed }: Spot, count = 14) {
  const sin = Math.sin(heading), cos = Math.cos(heading)
  for (let i = 0; i < count; i++) {
    const out = (i % 2 ? 1 : -1) * (0.4 + Math.random() * 1.8), keep = speed * (0.5 + Math.random() * 0.3)
    mist.emit(x + cos * out * 0.4 + sin * 0.6, y + 0.2, z + sin * out * 0.4 - cos * 0.6, cos * out + sin * keep, 1.2 + Math.random() * 2, sin * out - cos * keep, 0.6 + Math.random() * 0.8, 0.5 + Math.random() * 0.5)
  }
}
/** 身後的雪霧，轉彎時往外撲。turn 是往哪邊轉多少，slope 是後面高多少，share 是要玩家的幾成。 */
export function billow({ mist }: SnowSpray, dt: number, { x, y, z, heading, speed }: Spot, loose: number, turn: number, slope: number, share = 1) {
  const sin = Math.sin(heading), cos = Math.cos(heading), rush = clamp((speed - 3) / 14, 0, 1) * loose * share
  for (let n = Math.floor((22 + Math.abs(turn) * 90) * rush * dt + Math.random()); n > 0; n--) {
    const out = Math.abs(turn) > 0.2 ? -Math.sign(turn) : Math.random() < 0.5 ? -1 : 1, r = Math.random(), push = out * (0.8 + r * (1.2 + Math.abs(turn) * 3)), back = 0.3 + r * 0.7, keep = speed * (0.25 + r * 0.3)
    mist.emit(
      x + cos * out * 0.4 - sin * back, y + 0.25 + slope * back, z + sin * out * 0.4 + cos * back,
      cos * push + sin * keep, 0.9 + Math.random() * (1.2 + Math.abs(turn) * 3), sin * push - cos * keep, 0.7 + Math.random() * 1, 0.7 + Math.random() * 0.8,
    )
  }
}
