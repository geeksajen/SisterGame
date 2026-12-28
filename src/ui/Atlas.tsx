import { useEffect, useMemo, useRef, type PointerEvent } from 'react'
import type { Engine } from '../game/engine'
import type { RideState } from '../game/mountain-rider'
import { GROVE_COLOR, HOTEL_COLOR, LEVEL_COLORS, LIFT_COLORS } from '../game/view/mountain'
import { LEVEL_NAMES, number } from './format'
import { still } from './taps'

/** 標籤之間至少隔幾像素 */
const LABEL_GAP = 40

/** 滑到一半打開的大地圖：自己在哪裡、滑過哪些路、前面有哪些岔路。遊戲停在原地。 */
export function Atlas({ engine, ride }: { engine: Engine; ride: RideState }) {
  const card = useRef<HTMLElement>(null)
  const me = useRef<SVGGElement>(null)
  const here = useRef<HTMLDivElement>(null)
  const trails = useRef<(SVGPolylineElement | null)[]>([])
  const labels = useRef<(HTMLDivElement | null)[]>([])
  const leads = useRef<(SVGGElement | null)[]>([])
  const stops = useRef<(HTMLDivElement | null)[]>([])
  const drag = useRef<number | null>(null)

  const { forks, left, stations } = useMemo(() => {
    const place = engine.place!, sim = engine.freeRide!
    const at = ride.ascent || ride.finished ? null : place.near(sim.x, sim.z).find((n) => n.run === sim.run)
    const { junctions } = at ? place.outlook(at.run, at.along, 9000) : { junctions: [] }
    return {
      forks: junctions.filter((j) => j.side).slice(0, 3), left: junctions.find((j) => !j.run)?.far,
      stations: [
        ...place.docks.filter((d) => d.lift.kind === 'gondola').map((d) => ({ name: d.lift.name, color: LIFT_COLORS.gondola, x: d.x, z: d.z, below: 12 })),
        // 飯店夾在兩座車站中間，名稱放低一排才不會疊在一起
        ...(place.hotel ? [{ ...place.hotel, color: HOTEL_COLOR, below: 33 }] : []),
      ],
    }
  }, [engine, ride])

  // 山會轉動，每一幀重新對準，直接改屬性不經過 React
  useEffect(() => {
    let id = 0
    const paint = () => {
      id = requestAnimationFrame(paint)
      const box = card.current!.getBoundingClientRect(), narrow = box.left <= 40
      // 窄視窗的面板放在下面，其他時候在右邊
      if (narrow) engine.coverMap(0, innerHeight - box.top)
      else engine.coverMap(0, 0, innerWidth - box.left)

      const spot = engine.whereabouts!, p = engine.projectSpot(spot)
      const q = engine.projectSpot({ x: spot.x + Math.sin(spot.heading) * 60, z: spot.z - Math.cos(spot.heading) * 60 })
      const turn = (Math.atan2(q.y - p.y, q.x - p.x) * 180) / Math.PI + 90
      me.current!.setAttribute('transform', `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${turn.toFixed(1)})`)
      here.current!.style.transform = `translate(${(p.x + 42).toFixed(1)}px, ${(p.y - 20).toFixed(1)}px)`

      const line = engine.freeRide!.log.track.map((t) => engine.projectSpot(t)).map((t) => `${t.x.toFixed(1)},${t.y.toFixed(1)}`).join(' ')
      for (const el of trails.current) el?.setAttribute('points', line)

      const spots = forks.map((f, i) => ({ ...engine.projectSpot(f), i })).sort((a, b) => a.y - b.y)
      // 岔路的名稱排在山的左邊；窄視窗左邊放不下，排在右邊，從「你在這裡」的下面開始
      const edge = narrow ? Math.max(p.x, ...spots.map((s) => s.x)) + 44 : Math.min(p.x, ...spots.map((s) => s.x)) - 60
      let y = narrow ? p.y - 14 : -Infinity
      for (const s of spots) {
        const label = labels.current[s.i]!, wide = label.offsetWidth
        const x = narrow ? Math.min(innerWidth - 12 - wide, edge) : Math.max(12, edge - wide)
        y = Math.max(s.y - LABEL_GAP / 2, y + LABEL_GAP)
        label.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`
        const [rope, dot] = leads.current[s.i]!.children
        rope.setAttribute('d', `M${s.x.toFixed(1)} ${s.y.toFixed(1)}L${(narrow ? x : x + wide).toFixed(1)} ${(y + label.offsetHeight / 2).toFixed(1)}`)
        dot.setAttribute('transform', `translate(${s.x.toFixed(1)} ${s.y.toFixed(1)})`)
      }
      stations.forEach((d, i) => {
        const s = engine.projectSpot(d)
        stops.current[i]!.style.transform = `translate(${s.x.toFixed(1)}px, ${(s.y + d.below).toFixed(1)}px) translateX(-50%)`
      })
    }
    paint()
    return () => cancelAnimationFrame(id)
  }, [engine, forks, stations])

  const move = (e: PointerEvent) => {
    if (drag.current === null) return
    engine.turnMap((e.clientX - drag.current) * 0.004)
    drag.current = e.clientX
  }
  const drop = () => { drag.current = null }
  const { run, ascent } = ride

  return (
    <main className="map atlas" aria-label="大地圖">
      <div
        className="mountain" ref={still}
        onPointerDown={(e) => { drag.current = e.clientX; e.currentTarget.setPointerCapture(e.pointerId) }}
        onPointerMove={move} onPointerUp={drop} onPointerCancel={drop}
      />
      <svg className="lines" aria-hidden="true">
        {['under', 'over'].map((name, i) => <polyline key={name} className={name} ref={(el) => { trails.current[i] = el }} />)}
        {forks.map((f, i) => <g key={f.run!.id} ref={(el) => { leads.current[i] = el }}><path /><circle r="7" /></g>)}
        <g ref={me} className="me"><circle r="30" /><path d="M0 -20L15 16L0 8L-15 16Z" /></g>
      </svg>
      {stations.map((d, i) => <div key={d.name} className="tag stop" style={{ background: d.color }} ref={(el) => { stops.current[i] = el }}>{d.name}</div>)}
      {forks.map((f, i) => (
        <div key={f.run!.id} className={`tag fork ${f.run!.level}`} ref={(el) => { labels.current[i] = el }}>{f.run!.name}<span>{number(Math.round(f.far))} 公尺</span></div>
      ))}
      <div className="tag here-now" ref={here}>你在這裡</div>

      <section className="card atlas-card" ref={card}>
        <h1>地圖 <small>已暫停</small></h1>
        {ascent ? <p className="now" style={{ background: LIFT_COLORS[ascent.kind] }}>正在搭{ascent.name}</p>
          : run && <p className={`now ${run.level}`}>{run.name}<small>{LEVEL_NAMES[run.level]}</small></p>}
        <dl>
          <div><dt>海拔</dt><dd>{number(ride.altitude)} 公尺</dd></div>
          {!ascent && !ride.finished && <div><dt>到終點的落差</dt><dd>{number(ride.drop)} 公尺</dd></div>}
          {left !== undefined && <div><dt>離終點還有</dt><dd>{number(Math.round(left))} 公尺</dd></div>}
        </dl>
        <ul className="key">
          {(['easy', 'intermediate', 'advanced'] as const).map((l) => <li key={l}><i style={{ background: LEVEL_COLORS[l] }} />{LEVEL_NAMES[l]}</li>)}
          <li><i className="lift" style={{ color: LIFT_COLORS.gondola }} />纜車</li>
          <li><i className="lift" style={{ color: LIFT_COLORS.chair }} />纜椅</li>
          {engine.place!.groves.length > 0 && <li><i className="lift" style={{ color: GROVE_COLOR }} />樹林區</li>}
          <li><i style={{ background: '#ffc531' }} />滑過的路</li>
        </ul>
        <p className="turn">{engine.touch ? '拖曳可以轉動山' : <><kbd>←</kbd> <kbd>→</kbd> 或拖曳，轉動山</>}</p>
        <button className="primary" autoFocus onClick={engine.toggleAtlas}>{ascent ? '繼續搭車' : '繼續滑'}{!engine.touch && <> <kbd>M</kbd></>}</button>
      </section>
    </main>
  )
}
