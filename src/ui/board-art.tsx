import { findBoard, type BoardId } from '../game/carve'
import { deckArt } from '../game/view/snowboard'

/** 插在雪地上的雪板。單板的板形和花紋和角色腳下的一樣，寬度畫寬一點才看得清楚。 */

/** 一公尺幾格，板寬另外放大幾倍；畫布寬 40、板頭在上面 */
const METRE = 70, FAT = 1.32, MIDDLE = 20

type Point = readonly [x: number, y: number]
const shape = (points: Point[]) => `M${points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}Z`

/** 雙板的花紋 */
const STRIPES: Partial<Record<BoardId, (x: number, end: number) => string>> = {
  sl: (x) => `M${x - 3} 20h6v14h-6zM${x - 3} 40h6v5h-6z`,
  gs: (x, end) => `M${x - 1.2} 16h2.4V${end - 8}h-2.4z`,
  dh: (x) => [26, 40, 54].map((y) => `M${x - 4} ${y}l4-7l4 7v6l-4-7l-4 7z`).join(''),
}
function skis(id: BoardId, length: number) {
  const end = Math.round(length * 0.66), half = id === 'sl' ? 5.5 : 5, waist = Math.round(end * 0.55)
  const ski = (x: number) => `M${x} 2C${x + half * 0.8} 4 ${x + half + 1} 9 ${x + half + 1} 15L${x + half - 1} ${waist}L${x + half} ${end}H${x - half}L${x - half + 1} ${waist}L${x - half - 1} 15C${x - half - 1} 9 ${x - half * 0.8} 4 ${x} 2Z`
  return { body: [11, 29].map(ski).join(''), marks: [11, 29].map((x) => STRIPES[id]!(x, end)).join('') }
}
function deck(id: BoardId, length: number) {
  const { board, marks } = deckArt(id), half = (length / 200) * 1.13 * METRE
  const outline = (ribs: readonly (readonly [number, number, number, number])[]) => shape([
    ...ribs.map(([z, , right]): Point => [MIDDLE + right * METRE * FAT, 2 + (z + 1) * half]),
    ...[...ribs].reverse().map(([z, left]): Point => [MIDDLE + left * METRE * FAT, 2 + (z + 1) * half]),
  ])
  return { body: outline(board), marks: marks.map(outline).join('') }
}

const kept = new Map<BoardId, { body: string; marks: string }>()
function artOf(id: BoardId) {
  const { sport, length } = findBoard(id), art = kept.get(id) ?? (sport === 'ski' ? skis(id, length) : deck(id, length))
  kept.set(id, art)
  return art
}

export function BoardArt({ id }: { id: BoardId }) {
  const { body, marks } = artOf(id)
  return <svg className="board-art" aria-hidden="true" viewBox="0 0 40 160"><path className="body" d={body} /><path className="print" d={marks} /></svg>
}
