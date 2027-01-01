import type { Engine } from '../game/engine'
import type { Resort, Run } from '../game/resort'
import { parkTitle } from '../text'
import type { Marked } from './wood-map'

type Point = [number, number]

/** PARK 的標記，畫在 34×40 的格子裡：方牌、跳台和飛過去的弧線。形狀和樹不同，不靠顏色也分得出來。 */
export const SIGN = 'M17 38L11 30H7a5 5 0 0 1-5-5V7a5 5 0 0 1 5-5H27a5 5 0 0 1 5 5V25a5 5 0 0 1-5 5H23Z'
export const RAMP = 'M5 25.5C12 25 16.5 21.5 18.5 14.5V25.5Z'
export const ARC = 'M15.5 9.5C19.5 5 25.5 7.5 26.5 15.5M22.8 13.2L26.6 17.2L29.4 12.4'

/** 路線每隔幾公尺一點，以及標記可以放在哪裡（全長的比例）：先試中間，被擋住就往上下找 */
const STEP = 15
const PLACES = [0.5, 0.4, 0.6, 0.28, 0.72, 0.15, 0.88]

/** 地圖上的一條 PARK：雪道的哪一段、從雪道的入口滑到那裡的路、有多長，以及標記可以放的地方。 */
export interface ParkMap extends Marked { run: Run; path: Point[]; lead: Point[]; length: number }
export const parkName = (run: Run) => parkTitle(run)
export const parksOf = (resort: Resort): ParkMap[] => resort.parks.map(({ run, from, to }) => {
  const at = (s: number): Point => { const { x, z } = resort.pointOn(run, s); return [x, z] }
  return { run, length: to - from, lead: Array.from({ length: Math.ceil(from / STEP) }, (_, i) => at(i * STEP)), path: [...Array.from({ length: Math.ceil((to - from) / STEP) }, (_, i) => at(from + i * STEP)), at(to)], places: PLACES.map((k) => at(from + (to - from) * k)) }
})

/** 一公尺畫成幾像素時，橘色是一般的寬度；看整座山時細一點，才不會糊成一團 */
const FULL = 0.24, THINNEST = 0.55, WIDEST = 1.25

/** 讓 ParkLayer 畫的路段跟著山移動；每一幀呼叫，直接改屬性，不經過 React。 */
export function followParks(layer: SVGGElement, parks: ParkMap[], engine: Engine) {
  parks.forEach(({ path }, i) => {
    const spots = path.map(([x, z]) => engine.projectSpot({ x, z })), text = spots.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')
    const a = path[0], b = path[path.length - 1], first = spots[0], last = spots[spots.length - 1]
    const scale = Math.hypot(first.x - last.x, first.y - last.y) / Math.hypot(a[0] - b[0], a[1] - b[1]) / FULL
    const group = layer.children[i] as SVGGElement
    group.style.setProperty('--k', Math.max(THINNEST, Math.min(WIDEST, scale)).toFixed(2))
    for (const line of group.children) line.setAttribute('points', text)
  })
}
