import { useEffect, useRef } from 'react'
import type { Engine } from '../game/engine'
import type { Outlook, Level, Resort } from '../game/resort'
import { GROVE_COLOR, HOTEL_COLOR, LEVEL_COLORS, LIFT_COLORS } from '../game/view/mountain'
import { PARK_COLOR } from '../game/view/park'
import { Icon } from './icons'
import { ARC, parksOf, RAMP, SIGN } from './park-map'
import { tapped } from './taps'
import { CROWN, letterOf, TRUNK, woodsOf } from './wood-map'
import { say } from '../text'

/** 小地圖的一邊是幾公尺 */
const ACROSS = 760
/** 畫圖用的邊長，實際大小由 CSS 決定 */
const SIZE = 268
const SCALE = SIZE / ACROSS
/** 影子在小地圖上的顏色，和名牌一樣 */
const GHOST = '#6a4bd8'
/** 樹林的底色，以及自己正在裡面的那片 */
const WOOD = '#bdebe5'
const INSIDE = '#7fd3c9'
/** 要去的樹林，樹是紅色的 */
const WANTED = '#dc3a2c'
/** 樹的標記放大幾倍；手機的小地圖小，相對要大一點才看得清楚 */
const MARK = 1, MARK_SMALL = 1.5
/** PARK 的橘色：外框裡面那圈，以及人在裡面時 */
const PARK = '#ffdcae', IN_PARK = '#ffb95c'
/** 標記離小地圖的邊、離自己和別的標記至少多遠 */
const RIM = 30, APART = 28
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
  const crown = new Path2D(CROWN), trunk = new Path2D(TRUNK)
  const woods = woodsOf(resort).map(({ grove, edge, places }) => {
    const area = line(edge)
    area.closePath()
    return { grove, area, places }
  })
  const parks = parksOf(resort).map((p) => ({ ...p, band: line(p.path) }))
  // 中間的樹叢挖空
  const slopes = new Path2D()
  for (const s of resort.slopes) for (const ring of [s.path, ...s.trees]) {
    slopes.addPath(line(ring))
    slopes.closePath()
  }
  return { runs, lifts, finish, woods, parks, slopes, crown, trunk, sign: new Path2D(SIGN), ramp: new Path2D(RAMP), arc: new Path2D(ARC) }
}

/** 小地圖：永遠以前進方向為上，左右才不會和畫面相反。點一下或按 M 打開大地圖。cue 是正在提醒可以點。 */
export function Minimap({ engine, next, cue = false }: { engine: Engine; cue?: boolean; next?: Outlook['junctions'][number] }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const fork = useRef(next)
  useEffect(() => { fork.current = next }, [next])

  useEffect(() => {
    const el = canvas.current!, c = el.getContext('2d')!
    const { runs, lifts, finish, woods, parks, slopes, crown, trunk, sign, ramp, arc } = drawMap(engine.place!), { hotel } = engine.place!, { fontFamily } = getComputedStyle(el)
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
      // 樹林是一整片，畫在滑道下面；自己在的那片顏色深一點
      const sim = engine.freeRide
      c.strokeStyle = GROVE_COLOR
      for (const { grove, area } of woods) {
        const inside = sim?.grove?.grove === grove
        c.fillStyle = inside ? INSIDE : WOOD
        c.lineWidth = inside ? 15 : 9
        c.fill(area)
        c.stroke(area)
      }
      // PARK 在滑道兩側鑲橘色，中間還是難度的顏色；人在裡面時深一點
      for (const { run, band } of parks) {
        const inside = sim?.park?.park.run === run
        c.strokeStyle = PARK_COLOR
        c.lineWidth = inside ? 82 : 74
        c.stroke(band)
        c.strokeStyle = inside ? IN_PARK : PARK
        c.lineWidth = 61
        c.stroke(band)
      }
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
      // 纜車：虛線是路線，圓點是搭車處
      c.lineCap = 'butt'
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
      // 標記永遠直立；放在看得到、又不擠的地方
      const big = el.clientWidth < 100 ? MARK_SMALL : MARK, cos = Math.cos(me.heading), sin = Math.sin(me.heading), taken: [number, number][] = [[0, 0]]
      const settle = (places: [number, number][], apart: number) => {
        const spot = places.map(([x, z]): [number, number] => {
          const dx = (x - me.x) * SCALE, dz = (z - me.z) * SCALE
          return [dx * cos + dz * sin, dz * cos - dx * sin]
        }).find(([x, y]) => Math.hypot(x, y + SIZE * 0.12) < SIZE / 2 - RIM && taken.every(([a, b]) => Math.hypot(a - x, b - y) > apart * big))
        if (!spot) return false
        taken.push(spot)
        c.save()
        c.translate(...spot)
        c.scale(big, big)
        c.translate(-17, -16)
        c.lineJoin = c.lineCap = 'round'
        return true
      }
      for (const { places } of parks) {
        if (!settle(places, APART * 1.3)) continue
        c.strokeStyle = '#ffffff'
        c.lineWidth = 6
        c.stroke(sign)
        c.fillStyle = PARK_COLOR
        c.fill(sign)
        c.fillStyle = '#ffffff'
        c.fill(ramp)
        c.lineWidth = 3
        c.stroke(arc)
        c.restore()
      }
      for (const { grove, places } of woods) {
        if (!settle(places, APART)) continue
        c.strokeStyle = '#ffffff'
        c.lineWidth = 8
        c.stroke(trunk)
        c.stroke(crown)
        c.strokeStyle = '#14284a'
        c.lineWidth = 4.5
        c.stroke(trunk)
        c.fillStyle = sim?.bound === grove ? WANTED : GROVE_COLOR
        c.fill(crown)
        c.fillStyle = '#ffffff'
        c.font = `900 17px ${fontFamily}`
        c.textAlign = 'center'
        c.fillText(letterOf(grove), 17, 19.5)
        c.restore()
      }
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
      className={cue ? 'minimap cued' : 'minimap'} tabIndex={-1} aria-label={say.map.open}
      // 不讓按鈕拿到焦點，空白鍵和 Enter 才不會又按到它
      onMouseDown={(e) => e.preventDefault()} {...tapped(engine.toggleAtlas)}
    >
      <canvas ref={canvas} />
      <i><Icon name="expand" /></i>
      <span>{engine.touch ? say.map.map : <><kbd>M</kbd> {say.map.bigMap}</>}</span>
      {cue && <b className="map-cue" role="status">{say.map.cue}</b>}
    </button>
  )
}
