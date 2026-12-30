import { useEffect, useRef } from 'react'
import type { Engine } from '../game/engine'
import type { Outlook, Level, Resort } from '../game/resort'
import { GROVE_COLOR, HOTEL_COLOR, LEVEL_COLORS, LIFT_COLORS } from '../game/view/mountain'
import { tapped } from './taps'

/** 小地圖的一邊是幾公尺 */
const ACROSS = 760
/** 畫圖用的邊長，實際大小由 CSS 決定 */
const SIZE = 268
const SCALE = SIZE / ACROSS
/** 影子在小地圖上的顏色，和名牌一樣 */
const GHOST = '#6a4bd8'
const LEVELS: Level[] = ['easy', 'intermediate', 'advanced']

const line = (path: readonly (readonly [number, number])[]) => {
  const p = new Path2D()
  path.forEach(([x, z], i) => (i ? p.lineTo(x, z) : p.moveTo(x, z)))
  return p
}
function drawMap(resort: Resort) {
  const runs = LEVELS.map((level) => {
    const all = new Path2D()
    for (const r of resort.runs) for (const part of resort.stagesOf(r)) {
      if (part.level !== level) continue
      const ends = [part.from, part.to].map((s): [number, number] => { const { x, z } = resort.pointOn(r, s); return [x, z] })
      all.addPath(line([ends[0], ...r.path.filter((_, i) => r.reach[i] > part.from && r.reach[i] < part.to), ends[1]]))
    }
    return { all, color: LEVEL_COLORS[level] }
  })
  const lifts = resort.docks.map(({ lift, x, z }) => ({ path: line((lift.reverse ?? lift).supports.map((s) => [s.x, s.z] as const)), color: LIFT_COLORS[lift.kind], x, z }))
  const finish = new Path2D()
  for (const f of resort.finishes) finish.addPath(line(f))
  const groves = new Path2D()
  for (const g of resort.groves) groves.addPath(line(g.path))
  // 中間的樹叢挖空
  const slopes = new Path2D()
  for (const s of resort.slopes) for (const ring of [s.path, ...s.trees]) {
    slopes.addPath(line(ring))
    slopes.closePath()
  }
  return { runs, lifts, finish, groves, slopes }
}

/** 小地圖：永遠以前進方向為上，左右才不會和畫面相反。點一下或按 M 打開大地圖。 */
export function Minimap({ engine, next }: { engine: Engine; next?: Outlook['junctions'][number] }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const fork = useRef(next)
  useEffect(() => { fork.current = next }, [next])

  useEffect(() => {
    const el = canvas.current!, c = el.getContext('2d')!
    const { runs, lifts, finish, groves, slopes } = drawMap(engine.place!), { hotel } = engine.place!
    let id = 0
    const paint = () => {
      id = requestAnimationFrame(paint)
      const me = engine.whereabouts
      if (!me) return
      const pixels = Math.round(el.clientWidth * Math.min(devicePixelRatio, 2))
      if (el.width !== pixels) el.width = el.height = pixels
      const ratio = pixels / SIZE
      c.setTransform(ratio, 0, 0, ratio, 0, 0)
      c.fillStyle = '#eef4fd'
      c.fillRect(0, 0, SIZE, SIZE)
      // 自己放在偏下方，多看一點前面的路
      c.translate(SIZE / 2, SIZE * 0.62)
      c.save()
      c.scale(SCALE, SCALE)
      c.rotate(-me.heading)
      c.translate(-me.x, -me.z)
      c.lineCap = c.lineJoin = 'round'
      c.fillStyle = '#ffffff'
      c.fill(slopes, 'evenodd')
      c.strokeStyle = '#ffffff'
      c.lineWidth = 34
      for (const r of runs) c.stroke(r.all)
      c.lineWidth = 17
      for (const r of runs) {
        c.strokeStyle = r.color
        c.stroke(r.all)
      }
      c.strokeStyle = '#ffb400'
      c.lineWidth = 20
      c.stroke(finish)
      // 樹林區：短虛線
      c.lineWidth = 14
      c.lineCap = 'butt'
      c.strokeStyle = GROVE_COLOR
      c.setLineDash([16, 10])
      c.stroke(groves)
      // 纜車：虛線是路線，圓點是搭車處
      c.lineWidth = 9
      c.setLineDash([24, 14])
      for (const l of lifts) {
        c.strokeStyle = l.color
        c.stroke(l.path)
      }
      c.setLineDash([])
      const dot = (x: number, z: number, radius: number, color: string, edge: string) => {
        c.beginPath()
        c.arc(x, z, radius, 0, Math.PI * 2)
        c.fillStyle = color
        c.strokeStyle = edge
        c.fill()
        c.stroke()
      }
      for (const l of lifts) dot(l.x, l.z, 20, l.color, '#ffffff')
      if (hotel) dot(hotel.x, hotel.z, 20, HOTEL_COLOR, '#ffffff')
      // 路牌上寫的下一個岔路
      c.lineWidth = 12
      if (fork.current) dot(fork.current.x, fork.current.z, 23, '#ffffff', '#14284a')
      const ghost = engine.ghostSpot
      if (ghost) dot(ghost.x, ghost.z, 21, GHOST, '#ffffff')
      c.restore()
      c.beginPath()
      c.moveTo(0, -13)
      c.lineTo(10, 11)
      c.lineTo(0, 6)
      c.lineTo(-10, 11)
      c.closePath()
      c.fillStyle = '#ffc531'
      c.strokeStyle = '#14284a'
      c.lineWidth = 3
      c.stroke()
      c.fill()
    }
    paint()
    return () => cancelAnimationFrame(id)
  }, [engine])

  return (
    <button
      className="minimap" tabIndex={-1} aria-label="打開大地圖"
      // 不讓按鈕拿到焦點，空白鍵和 Enter 才不會又按到它
      onMouseDown={(e) => e.preventDefault()} {...tapped(engine.toggleAtlas)}
    >
      <canvas ref={canvas} />
      <span>{engine.touch ? '地圖' : <><kbd>M</kbd> 大地圖</>}</span>
    </button>
  )
}
