import type { Engine } from '../game/engine'
import type { Grove, Resort, Run } from '../game/resort'

type Point = [number, number]
type Spot = { x: number; y: number }
export interface Box { left: number; top: number; right: number; bottom: number }

/** 樹的標記，畫在 34×40 的格子裡：樹冠和樹幹。樹冠中間寫代號。 */
export const CROWN = 'M17 2c5 0 8 2.6 9 6c4 1 6 4 6 7.5c0 5-4 8.5-9 8.5H11c-5 0-9-3.5-9-8.5C2 12 4 9 8 8c1-3.4 4-6 9-6Z'
export const TRUNK = 'M17 24.5V38M17 32l5-4'
/** 樹林區名字的最後一個字是官網的代號，A、B、C⋯⋯ */
export const letterOf = (grove: { name: string }) => grove.name.slice(-1)

/** 外框每隔幾公尺一點，以及小樹每隔幾公尺一排 */
const EDGE_STEP = 18
const TREE_ROW = 36
/** 標記可以放在樹林的哪裡（全長的比例）：先試中間，被擋住就往上下找 */
const PLACES = [0.5, 0.36, 0.64, 0.22, 0.78, 0.92]

/** 地圖上有標記的地方；places 是標記可以放的位置，前面的先試。 */
export interface Marked { run: Run; places: Point[] }
/** 地圖上的一片樹林：外框、裡面的小樹，以及標記可以放的地方。 */
export interface Wood extends Marked { grove: Grove; edge: Point[]; trees: Point[] }
export const woodsOf = (resort: Resort): Wood[] => resort.groves.map((grove) => {
  const across = (along: number, side: number): Point => {
    const p = resort.pointOn(grove, along), d = resort.widthAt(grove, along) * side
    return [p.x + Math.cos(p.heading) * d, p.z + Math.sin(p.heading) * d]
  }
  const stops = [...Array.from({ length: Math.ceil(grove.length / EDGE_STEP) }, (_, i) => i * EDGE_STEP), grove.length]
  const rows = Array.from({ length: Math.max(0, Math.floor(grove.length / TREE_ROW) - 1) }, (_, i) => (i + 1) * TREE_ROW)
  return {
    grove, run: grove,
    edge: [...stops.map((s) => across(s, 1)), ...stops.map((s) => across(s, -1)).reverse()],
    // 一排偏左、一排偏右，看起來才不像排隊
    trees: rows.flatMap((s, i) => [across(s, i % 2 ? -0.45 : -0.7), across(s, i % 2 ? 0.7 : 0.45)]),
    places: PLACES.map((at) => across(grove.length * at, 0)),
  }
})

/** 小樹畫成 24 像素時的倍率上限，以及樹林的長度是小樹的幾倍 */
const TREE_MOST = 1.05
const TREE_SHARE = 220

/** 讓 WoodLayer 畫的樹林跟著山移動；每一幀呼叫，直接改屬性，不經過 React。 */
export function followWoods(layer: SVGGElement, woods: Wood[], engine: Engine) {
  const at = ([x, z]: Point) => engine.projectSpot({ x, z }), text = (p: Spot) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`
  woods.forEach(({ edge, trees }, i) => {
    const [area, ...firs] = layer.children[i].children, ring = edge.map(at), a = ring[0], b = ring[ring.length >> 1]
    area.setAttribute('points', ring.map(text).join(' '))
    const size = Math.min(TREE_MOST, Math.hypot(a.x - b.x, a.y - b.y) / TREE_SHARE)
    trees.forEach((t, j) => firs[j].setAttribute('transform', `translate(${text(at(t))}) scale(${size.toFixed(2)})`))
  })
}

/** 元素現在在畫面上佔掉的地方；沒有顯示就是 null。 */
export function boxOf(el: Element | null | undefined): Box | null {
  const b = el?.getBoundingClientRect()
  return b?.width ? b : null
}
const overlaps = (a: Box, b: Box) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top

/** 標記的樹佔多大（像素），從樹根算起 */
const HALF = 13, TALL = 26, FOOT = 5
/** 名字離畫面的邊至少留多少 */
const MARGIN = 10

/** 把樹或 PARK 的標記放到沒有被擋住的地方，都放不下就先收起來；first 是一定要看得到的，真的太擠就放在離入口最遠的那頭。busy 是已經被佔掉的地方，放好的會加進去。 */
export function placeMarks(marks: (HTMLElement | null)[], places: Marked[], engine: Engine, first: (run: Run) => boolean, busy: Box[], edge = innerWidth) {
  const order = places.map((place, i) => ({ place, el: marks[i], must: first(place.run) })).sort((a, b) => Number(b.must) - Number(a.must))
  for (const { place, el, must } of order) {
    if (!el) continue
    const spots = place.places.map(([x, z]) => engine.projectSpot({ x, z }))
    const around = ({ x, y }: Spot, k = must ? 1.4 : 1): Box => ({ left: x - HALF * k, right: x + HALF * k, top: y - TALL * k, bottom: y + FOOT * k })
    const spot = spots.find((s) => !busy.some((b) => overlaps(b, around(s)))) ?? (must ? spots.at(-1)! : null)
    el.classList.toggle('hid', !spot)
    if (!spot) continue
    el.style.transform = `translate(${spot.x.toFixed(1)}px, ${spot.y.toFixed(1)}px)`
    busy.push(around(spot))
    const name = el.querySelector('span')
    if (!name) continue
    el.classList.toggle('flip', spot.x + 32 + name.offsetWidth > edge - MARGIN)
    const taken = boxOf(name)
    if (taken) busy.push(taken)
  }
}
