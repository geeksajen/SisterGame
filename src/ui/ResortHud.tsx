import { useEffect, useRef } from 'react'
import type { Engine } from '../game/engine'
import type { RideState } from '../game/mountain-rider'
import type { Level, Resort } from '../game/resort'
import { LEVEL_COLORS } from '../game/view/mountain'
import { clock, LEVEL_NAMES, number } from './format'
import { Bar, Toasts } from './Hud'

/** 小地圖的邊長（像素）與每公尺幾像素 */
const SIZE = 190
const SCALE = 0.3
const LEVELS: Level[] = ['easy', 'intermediate', 'advanced']

const line = (path: readonly (readonly [number, number])[]) => {
  const p = new Path2D()
  path.forEach(([x, z], i) => (i ? p.lineTo(x, z) : p.moveTo(x, z)))
  return p
}
function drawMap(resort: Resort) {
  const runs = LEVELS.map((level) => {
    const all = new Path2D()
    for (const r of resort.runs) if (r.level === level) all.addPath(line(r.path))
    return { all, color: LEVEL_COLORS[level] }
  })
  return { runs, finish: line(resort.finish) }
}

/** 小地圖：永遠以前進方向為上，左右才不會和畫面相反。 */
function Minimap({ engine }: { engine: Engine }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const el = canvas.current!, c = el.getContext('2d')!
    const ratio = Math.min(devicePixelRatio, 2)
    el.width = el.height = SIZE * ratio
    const { runs, finish } = drawMap(engine.place!)
    let id = 0
    const paint = () => {
      id = requestAnimationFrame(paint)
      const me = engine.freeRide
      if (!me) return
      c.setTransform(ratio, 0, 0, ratio, 0, 0)
      c.fillStyle = '#eef4fd'
      c.fillRect(0, 0, SIZE, SIZE)
      // 自己放在偏下方，多看一點前面的路
      c.translate(SIZE / 2, SIZE * 0.64)
      c.save()
      c.scale(SCALE, SCALE)
      c.rotate(-me.heading)
      c.translate(-me.x, -me.z)
      c.lineCap = c.lineJoin = 'round'
      c.strokeStyle = '#ffffff'
      c.lineWidth = 34
      for (const r of runs) c.stroke(r.all)
      c.lineWidth = 16
      for (const r of runs) {
        c.strokeStyle = r.color
        c.stroke(r.all)
      }
      c.strokeStyle = '#ffb400'
      c.lineWidth = 20
      c.stroke(finish)
      c.restore()
      c.beginPath()
      c.moveTo(0, -11)
      c.lineTo(8, 9)
      c.lineTo(0, 5)
      c.lineTo(-8, 9)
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
  return <canvas ref={canvas} className="minimap" style={{ width: SIZE, height: SIZE }} aria-label="附近的滑道" role="img" />
}

export function ResortHud({ engine, ride }: { engine: Engine; ride: RideState }) {
  return (
    <div className="hud">
      <div className="card speed">
        <b>{ride.speed}</b><span>公里／時</span>
        <span className="sub">海拔 {number(ride.altitude)} 公尺</span>
      </div>
      {ride.run && !ride.finished && (
        <div className={`card here ${ride.run.level}`}>{ride.run.name}<small>{LEVEL_NAMES[ride.run.level]}</small></div>
      )}
      <div className="card timer"><span>時間</span><b>{clock(ride.elapsed)}</b></div>
      <Toasts toasts={ride.toasts} />
      {ride.hint && !ride.finished && (
        <div className="card tip">{ride.hint === 'stuck' ? '卡住了嗎？' : '離滑道有點遠了'}按 <kbd>R</kbd> 回到滑道</div>
      )}
      {ride.finished ? <div className="shout arrived">抵達山腳！</div> : (
        <div className={`card boost ${ride.boosting ? 'active' : ''}`}>
          <span>加速 <kbd>↑</kbd></span>
          <Bar fill={ride.boost} />
        </div>
      )}
      <Minimap engine={engine} />
    </div>
  )
}
