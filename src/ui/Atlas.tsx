import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import type { Engine } from '../game/engine'
import type { RideState } from '../game/mountain-rider'
import type { Leg, Run } from '../game/resort'
import { LEVEL_COLORS, LIFT_COLORS } from '../game/view/mountain'
import { LEVEL_NAMES, number } from './format'
import { followParks, parksOf } from './park-map'
import { ParkLayer, ParkMark } from './Parks'
import { still } from './taps'
import { TreeMark, WoodLayer } from './Woods'
import { boxOf, followWoods, letterOf, placeMarks, woodsOf } from './wood-map'
import { say } from '../text'
import { Rich } from './Rich'

type Spot = { x: number; z: number }
const spotsOf = (legs: Leg[]): Spot[] => legs.flatMap((l) => l.path.map(([x, z]) => ({ x, z })))
/** 岔路的名字寫在離岔口最遠幾公尺的地方，短的雪道寫在中間 */
const NAME_AT = 350
/** 兩個名字上下至少隔幾像素 */
const NAME_GAP = 34

/** 這一趟在地圖上要畫的東西：接下來的路、岔路的名字、路上的樹林，以及離山腳多遠。 */
function chart(engine: Engine, ride: RideState) {
  const place = engine.place!, ascent = engine.riding
  if (ascent) {
    // 坐車時看的是纜車和到站以後能滑的雪道
    const { lift, start } = ascent.dock, ways = place.waysFrom(start)
    return {
      rope: [...lift.supports].sort((a, b) => b.y - a.y), track: [], ahead: place.routesFrom(start), left: undefined, passing: place.grovesFrom(start),
      names: ways.map(({ run, along }) => ({ name: run.name, color: LEVEL_COLORS[place.levelAt(run, along)], ...place.pointOn(run, along + Math.min(NAME_AT, (run.length - along) / 2)) })),
    }
  }
  const sim = engine.freeRide!, { track } = sim.log
  // 樹林區自己有路；在寬的雪坡上不屬於哪一條雪道，就看最近的
  const near = ride.finished ? [] : place.near(sim.x, sim.z).sort((a, b) => a.gap - b.gap), at = sim.grove && !ride.finished ? { run: sim.grove.grove, along: sim.grove.along } : near.find((n) => n.run === sim.run) ?? near[0]
  if (!at) return { rope: [], track, ahead: [], names: [], passing: [], left: undefined }
  const { junctions } = place.outlook(at.run, at.along, 9000)
  // 樹林區畫成樹，名字寫在樹旁邊
  const wild = (run: Run) => place.groves.some((g) => g === run)
  const forks = new Map(junctions.filter((j) => j.side && j.run?.name && !wild(j.run)).map((j) => [j.run!, j]))
  return {
    rope: [], track, ahead: place.wayDown(at.run, at.along), left: junctions.find((j) => !j.run)?.far,
    passing: [at.run, ...junctions.flatMap((j) => j.run ?? [])].filter(wild),
    names: [...forks].slice(0, 4).map(([run, { x, z }]) => {
      const from = place.near(x, z).find((n) => n.run === run)?.along ?? 0
      return { name: run.name, color: LEVEL_COLORS[place.levelAt(run, from)], ...place.pointOn(run, from + Math.min(NAME_AT, (run.length - from) / 2)) }
    }),
  }
}

/** 滑到一半打開的大地圖：一打開就靠近看這一趟，從起點到山腳。遊戲停在原地。 */
export function Atlas({ engine, ride }: { engine: Engine; ride: RideState }) {
  const card = useRef<HTMLElement>(null)
  const svg = useRef<SVGSVGElement>(null)
  const me = useRef<SVGGElement>(null)
  const flag = useRef<SVGGElement>(null)
  const rail = useRef<SVGPolylineElement>(null)
  const trails = useRef<(SVGPolylineElement | null)[]>([])
  const lines = useRef<(SVGPolylineElement | null)[]>([])
  const layer = useRef<SVGGElement>(null)
  const marks = useRef<(HTMLDivElement | null)[]>([])
  const bands = useRef<SVGGElement>(null)
  const signs = useRef<(HTMLDivElement | null)[]>([])
  const labels = useRef<(HTMLDivElement | null)[]>([])
  const zoom = useRef<HTMLButtonElement>(null)
  const drag = useRef<number | null>(null)
  const opened = useRef(false)
  const [whole, setWhole] = useState(false)

  const { rope, track, ahead, left, passing, names: runs } = useMemo(() => chart(engine, ride), [engine, ride])
  const woods = useMemo(() => woodsOf(engine.place!), [engine])
  const parks = useMemo(() => parksOf(engine.place!), [engine])
  const inside = useCallback((run: Run) => engine.freeRide?.park?.park.run === run, [engine])
  const named = useCallback((g: Run) => !whole && passing.includes(g), [whole, passing])
  const names = useMemo(() => (whole
    ? engine.place!.lifts.filter((l) => l.kind === 'gondola').map((l) => {
      const a = l.supports[0], b = l.supports[l.supports.length - 1]
      return { name: l.name, color: LIFT_COLORS.gondola, x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }
    })
    : runs), [engine, runs, whole])

  useEffect(() => {
    const here = engine.whereabouts!
    engine.aimPath([...rope, ...track, ...(rope.length ? [] : [here]), ...spotsOf(ahead)], whole, opened.current)
    opened.current = true
  }, [engine, rope, track, ahead, whole])
  useEffect(() => () => engine.aimMap(null), [engine])

  useEffect(() => {
    let id = 0
    const paint = () => {
      id = requestAnimationFrame(paint)
      // 直的視窗面板在下面，橫的在右下角；上面要讓開瀏海和旗子
      const box = card.current!.getBoundingClientRect(), top = parseFloat(getComputedStyle(svg.current!).scrollPaddingTop)
      const beside = box.left > innerWidth * 0.4, right = beside ? innerWidth - box.left : 0
      engine.coverMap(0, beside ? 0 : innerHeight - box.top, right, top)
      const spot = engine.whereabouts!, p = engine.projectSpot(spot)
      const q = engine.projectSpot({ x: spot.x + Math.sin(spot.heading) * 60, z: spot.z - Math.cos(spot.heading) * 60 })
      const turn = (Math.atan2(q.y - p.y, q.x - p.x) * 180) / Math.PI + 90
      me.current!.setAttribute('transform', `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${turn.toFixed(1)})`)
      const join = (spots: readonly Spot[]) => spots.map((t) => engine.projectSpot(t)).map((t) => `${t.x.toFixed(1)},${t.y.toFixed(1)}`).join(' ')
      rail.current?.setAttribute('points', join(rope))
      const done = join([...track, spot])
      for (const el of trails.current) el?.setAttribute('points', done)
      ahead.forEach(({ path }, i) => {
        const points = join(path.map(([x, z]) => ({ x, z })))
        for (const el of [lines.current[i * 2], lines.current[i * 2 + 1]]) el?.setAttribute('points', points)
      })
      const last = ahead.at(-1)?.path.at(-1)
      if (last && flag.current) {
        const f = engine.projectSpot({ x: last[0], z: last[1] })
        flag.current.setAttribute('transform', `translate(${f.x.toFixed(1)} ${f.y.toFixed(1)})`)
      }
      if (layer.current) followWoods(layer.current, woods, engine)
      if (bands.current) followParks(bands.current, parks, engine)
      const busy = [{ left: p.x - 20, right: p.x + 20, top: p.y - 20, bottom: p.y + 20 }], button = boxOf(zoom.current)
      if (button) busy.push(button)
      placeMarks(signs.current, parks, engine, inside, busy, innerWidth - right)
      placeMarks(marks.current, woods, engine, named, busy, innerWidth - right)
      // 名字留在面板以外的地方；太近就往下讓
      const kept = marks.current.flatMap((el) => boxOf(el?.querySelector('span')) ?? []).map((b) => ({ x: (b.left + b.right) / 2, y: (b.top + b.bottom) / 2, wide: b.right - b.left }))
      names.forEach((n, i) => {
        const label = labels.current[i], s = engine.projectSpot(n)
        if (!label) return
        const wide = label.offsetWidth, x = Math.max(10 + wide / 2, Math.min(innerWidth - right - 10 - wide / 2, s.x))
        let { y } = s
        for (const k of [...kept].sort((a, b) => a.y - b.y)) if (Math.abs(k.x - x) < (k.wide + wide) / 2 + 6 && Math.abs(k.y - y) < NAME_GAP) y = k.y + NAME_GAP
        kept.push({ x, y, wide })
        label.style.transform = `translate(${(x - wide / 2).toFixed(1)}px, ${(y - label.offsetHeight / 2).toFixed(1)}px)`
      })
    }
    paint()
    return () => cancelAnimationFrame(id)
  }, [engine, rope, track, ahead, names, woods, named, parks, inside])

  const move = (e: PointerEvent) => {
    if (drag.current === null) return
    engine.turnMap((e.clientX - drag.current) * 0.004)
    drag.current = e.clientX
  }
  const drop = () => { drag.current = null }
  const { run, ascent } = ride

  return (
    <main className={whole ? 'map atlas whole' : 'map atlas'} aria-label={say.map.bigMap}>
      <div
        className="mountain" ref={still}
        onPointerDown={(e) => { drag.current = e.clientX; e.currentTarget.setPointerCapture(e.pointerId) }}
        onPointerMove={move} onPointerUp={drop} onPointerCancel={drop}
      />
      <svg className="lines trip" ref={svg} aria-hidden="true">
        {parks.length > 0 && <ParkLayer parks={parks} lit={inside} ref={bands} />}
        {woods.length > 0 && <WoodLayer woods={woods} lit={named} ref={layer} />}
        {ahead.map((_, i) => <polyline key={`u${i}`} className="edge" ref={(el) => { lines.current[i * 2] = el }} />)}
        {ahead.map((l, i) => <polyline key={`o${i}`} className={`way ${l.level}`} ref={(el) => { lines.current[i * 2 + 1] = el }} />)}
        {rope.length > 0 && <polyline className="rope" style={{ stroke: LIFT_COLORS[ascent!.kind] }} ref={rail} />}
        {!rope.length && ['under', 'over'].map((name, i) => <polyline key={name} className={name} ref={(el) => { trails.current[i] = el }} />)}
        {ahead.length > 0 && !rope.length && <g ref={flag} className="goal"><path className="cloth" d="M0 -30H20L15 -22.5L20 -15H0Z" /><path d="M0 0V-31" /></g>}
        <g ref={me} className="me"><circle r="17" /><path d="M0 -17L13 14L0 7L-13 14Z" /></g>
      </svg>
      {parks.map(({ run: r }, i) => <div key={r.id} className="wood-mark park" ref={(el) => { signs.current[i] = el }}><ParkMark /></div>)}
      {woods.map(({ grove }, i) => (
        <div key={grove.id} className={named(grove) ? 'wood-mark named' : 'wood-mark'} ref={(el) => { marks.current[i] = el }}>
          <TreeMark>{letterOf(grove)}</TreeMark>{named(grove) && <span>{grove.name}</span>}
        </div>
      ))}
      {names.map((n, i) => <div key={n.name} className="tag branch" style={{ background: n.color }} ref={(el) => { labels.current[i] = el }}>{n.name}</div>)}
      <button className="zoom" ref={zoom} aria-pressed={whole} onClick={() => setWhole(!whole)}>{whole ? say.map.thisRun : say.map.whole}</button>

      <section className="atlas-card" ref={card}>
        <h1 className="unseen">{say.map.map}</h1>
        <div className="trip-line">
          {ascent ? <b className="now" style={{ background: LIFT_COLORS[ascent.kind] }}>{ascent.name}</b>
            : run && <b className={`now ${run.level}`}>{run.name}<small>{LEVEL_NAMES[run.level]}</small></b>}
          {ride.finished && !ascent && <b className="now done">{say.map.atFoot}</b>}
          {left !== undefined && <span><Rich text={say.map.toFoot} with={{ meters: <strong>{number(Math.round(left))}</strong> }} /></span>}
        </div>
        <button className="primary" autoFocus onClick={engine.toggleAtlas}>{ascent ? say.map.keepSitting : say.common.keepRiding}{!engine.touch && <> <kbd>M</kbd></>}</button>
      </section>
    </main>
  )
}
