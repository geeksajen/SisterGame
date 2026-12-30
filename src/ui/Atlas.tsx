import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import type { Engine } from '../game/engine'
import type { RideState } from '../game/mountain-rider'
import { LEVEL_COLORS, LIFT_COLORS } from '../game/view/mountain'
import { LEVEL_NAMES, number } from './format'
import { still } from './taps'

const mid = (s: { x: number; z: number }[]) => ({ x: (s[0].x + s.at(-1)!.x) / 2, z: (s[0].z + s.at(-1)!.z) / 2 })

/** 滑到一半打開的大地圖：一打開就靠近看這一趟，從起點到終點。遊戲停在原地。 */
export function Atlas({ engine, ride }: { engine: Engine; ride: RideState }) {
  const card = useRef<HTMLElement>(null)
  const svg = useRef<SVGSVGElement>(null)
  const me = useRef<SVGGElement>(null)
  const flag = useRef<SVGGElement>(null)
  const trails = useRef<(SVGPolylineElement | null)[]>([])
  const lines = useRef<(SVGPolylineElement | null)[]>([])
  const labels = useRef<(HTMLDivElement | null)[]>([])
  const drag = useRef<number | null>(null)
  const [whole, setWhole] = useState(false)

  const { ahead, forks, left } = useMemo(() => {
    const place = engine.place!, sim = engine.freeRide!
    const at = ride.ascent || ride.finished ? null : place.near(sim.x, sim.z).find((n) => n.run === sim.run)
    const { junctions } = at ? place.outlook(at.run, at.along, 9000) : { junctions: [] }
    return {
      ahead: at ? place.wayDown(at.run, at.along) : [],
      forks: junctions.filter((j) => j.side && j.run?.name).slice(0, 4), left: junctions.find((j) => !j.run)?.far,
    }
  }, [engine, ride])

  const names = useMemo(() => {
    const place = engine.place!
    if (whole) return place.lifts.filter((l) => l.kind === 'gondola').map((l) => ({ name: l.name, color: LIFT_COLORS.gondola, ...mid(l.supports) }))
    return forks.map((f) => ({ name: f.run!.name, color: LEVEL_COLORS[f.run!.level], ...place.pointOn(f.run!, f.run!.length * .5) }))
  }, [engine, forks, whole])

  useEffect(() => {
    const track = engine.freeRide!.log.track
    engine.aimPath([...track, ...ahead.flatMap((l) => l.path.map(([x, z]) => ({ x, z })))], whole)
    return engine.dropAim
  }, [engine, ahead, whole])

  useEffect(() => {
    let id = 0
    const paint = () => {
      id = requestAnimationFrame(paint)
      const box = card.current!.getBoundingClientRect()
      engine.coverMap(0, innerHeight - box.top, 0, parseFloat(getComputedStyle(svg.current!).scrollPaddingTop))
      const spot = engine.whereabouts!, p = engine.projectSpot(spot)
      const q = engine.projectSpot({ x: spot.x + Math.sin(spot.heading) * 60, z: spot.z - Math.cos(spot.heading) * 60 })
      const turn = (Math.atan2(q.y - p.y, q.x - p.x) * 180) / Math.PI + 90
      me.current!.setAttribute('transform', `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${turn.toFixed(1)})`)
      const join = (spots: readonly { x: number; z: number }[]) => spots.map((t) => engine.projectSpot(t)).map((t) => `${t.x.toFixed(1)},${t.y.toFixed(1)}`).join(' ')
      const done = join(engine.freeRide!.log.track)
      for (const el of trails.current) el?.setAttribute('points', `${done} ${p.x.toFixed(1)},${p.y.toFixed(1)}`)
      ahead.forEach(({ path }, i) => {
        const points = join(path.map(([x, z]) => ({ x, z })))
        for (const el of [lines.current[i * 2], lines.current[i * 2 + 1]]) el?.setAttribute('points', points)
      })
      const last = ahead.at(-1)?.path.at(-1)
      if (last) {
        const f = engine.projectSpot({ x: last[0], z: last[1] })
        flag.current!.setAttribute('transform', `translate(${f.x.toFixed(1)} ${f.y.toFixed(1)})`)
      }
      // 名字寫在那條雪道或纜車的中段，太近就往下讓
      const kept: { x: number; y: number; wide: number }[] = []
      names.forEach((n, i) => {
        const label = labels.current[i], s = engine.projectSpot(n)
        if (!label) return
        const wide = label.offsetWidth, x = Math.max(10 + wide / 2, Math.min(innerWidth - 10 - wide / 2, s.x))
        let { y } = s
        for (const k of kept) if (Math.abs(k.x - x) < (k.wide + wide) / 2 + 6 && Math.abs(k.y - y) < 32) y = k.y + 32
        kept.push({ x, y, wide })
        label.style.transform = `translate(${(x - wide / 2).toFixed(1)}px, ${(y - label.offsetHeight / 2).toFixed(1)}px)`
      })
    }
    paint()
    return () => cancelAnimationFrame(id)
  }, [engine, ahead, names])

  const move = (e: PointerEvent) => {
    if (drag.current === null) return
    engine.turnMap((e.clientX - drag.current) * 0.004)
    drag.current = e.clientX
  }
  const drop = () => { drag.current = null }
  const { run, ascent } = ride

  return (
    <main className={whole ? 'map atlas whole' : 'map atlas'} aria-label="大地圖">
      <div
        className="mountain" ref={still}
        onPointerDown={(e) => { drag.current = e.clientX; e.currentTarget.setPointerCapture(e.pointerId) }}
        onPointerMove={move} onPointerUp={drop} onPointerCancel={drop}
      />
      <svg className="lines trip" ref={svg} aria-hidden="true">
        {ahead.map((_, i) => <polyline key={`u${i}`} className="edge" ref={(el) => { lines.current[i * 2] = el }} />)}
        {ahead.map((l, i) => <polyline key={`o${i}`} className={`way ${l.level}`} ref={(el) => { lines.current[i * 2 + 1] = el }} />)}
        {['under', 'over'].map((name, i) => <polyline key={name} className={name} ref={(el) => { trails.current[i] = el }} />)}
        {ahead.length > 0 && <g ref={flag} className="goal"><path className="cloth" d="M0 -30H20L15 -22.5L20 -15H0Z" /><path d="M0 0V-31" /></g>}
        <g ref={me} className="me"><circle r="17" /><path d="M0 -17L13 14L0 7L-13 14Z" /></g>
      </svg>
      {names.map((n, i) => <div key={n.name} className="tag branch" style={{ background: n.color }} ref={(el) => { labels.current[i] = el }}>{n.name}</div>)}
      <button className="zoom" aria-pressed={whole} onClick={() => setWhole(!whole)}>{whole ? '看這一趟' : '看整座山'}</button>

      <section className="atlas-card" ref={card}>
        <h1 className="unseen">地圖</h1>
        <div className="trip-line">
          {ascent ? <b className="now" style={{ background: LIFT_COLORS[ascent.kind] }}>{ascent.name}</b>
            : run && <b className={`now ${run.level}`}>{run.name}<small>{LEVEL_NAMES[run.level]}</small></b>}
          {left !== undefined && <span>到山腳 <strong>{number(Math.round(left))}</strong> 公尺</span>}
        </div>
        <button className="primary" autoFocus onClick={engine.toggleAtlas}>{ascent ? '繼續搭車' : '繼續滑'}</button>
      </section>
    </main>
  )
}
