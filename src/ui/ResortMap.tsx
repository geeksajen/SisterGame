import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type PointerEvent } from 'react'
import type { Engine } from '../game/engine'
import type { Level, Run, Start } from '../game/resort'
import { recordKey, type SaveData } from '../game/save'
import { LIFT_COLORS } from '../game/view/mountain'
import { Credits } from './About'
import { clock, CROWDS, LEVEL_NAMES, number, SKIES, summary } from './format'
import { Kit } from './Kit'
import { followParks, parkName, parksOf } from './park-map'
import { ParkLayer, ParkMark } from './Parks'
import { Pick, SportPick } from './Pick'
import { ShareStart } from './ShareRun'
import { still } from './taps'
import { TreeMark, WoodLayer } from './Woods'
import { boxOf, followWoods, letterOf, placeMarks, woodsOf, type Box } from './wood-map'
import { say } from '../text'
import { Rich } from './Rich'

const LEVELS: Level[] = ['easy', 'intermediate', 'advanced']

/** 直拿手機：面板只留起點清單和一行摘要，其他選項收進 Kit。寬度和 index.css 的「直拿手機選起點」要一樣。 */
const SLIM = matchMedia('(max-width: 700px) and (orientation: portrait)')
const watchSlim = (tell: () => void) => {
  SLIM.addEventListener('change', tell)
  return () => SLIM.removeEventListener('change', tell)
}

/** 用手指玩時，兩個編號離這麼近（像素）就只留一個，另一個縮成小點 */
const CROWDED = 40
/** 起點的名字離畫面右邊至少留這麼多，放不下就換到左邊 */
const LABEL_EDGE = 10
/** 直拿時，「看整座山」離下面的面板多遠 */
const ZOOM_GAP = 10

/** 選好的樹林裡面那條小路，每隔幾公尺一點 */
const LANE_STEP = 8

/** 立體地圖：在山上或清單裡選一個纜車站當起點，或直接挑一片樹林或一條 PARK。 */
export function ResortMap({ engine, save, wood: ja }: { engine: Engine; save: SaveData; wood: string | null }) {
  const place = engine.place!
  const panel = useRef<HTMLElement>(null)
  const pins = useRef(new Map<string, HTMLLabelElement>())
  const drag = useRef<number | null>(null)
  const svg = useRef<SVGSVGElement>(null)
  const zoom = useRef<HTMLButtonElement>(null)
  const lines = useRef<(SVGPolylineElement | null)[]>([])
  const layer = useRef<SVGGElement>(null)
  const marks = useRef<(HTMLButtonElement | null)[]>([])
  const bands = useRef<SVGGElement>(null)
  const signs = useRef<(HTMLButtonElement | null)[]>([])
  const { touch } = engine
  const [whole, setWhole] = useState(false)
  const chosen = place.starts.find((s) => s.id === save.start) ?? place.starts[0]
  // 挑的是樹林或 PARK：怎麼走過去，以及裡面的路
  const woods = useMemo(() => woodsOf(place), [place])
  const parks = useMemo(() => parksOf(place), [place])
  const ways = useMemo(() => new Map([...place.groves, ...place.parks.map((p) => p.run)].map((r) => [r, place.wayInto(r)])), [place])
  const aim = place.special(ja), way = aim && ways.get(aim)!
  const grove = place.groves.find((g) => g === aim) ?? null, park = parks.find((p) => p.run === aim) ?? null
  const passing = useMemo(() => new Map(place.starts.map((s) => [s, place.grovesFrom(s)])), [place])
  const slim = useSyncExternalStore(watchSlim, () => SLIM.matches)
  const [level, setLevel] = useState<Level | 'all'>('all')
  const [kit, setKit] = useState(false)
  const change = useRef<HTMLButtonElement>(null)
  const closeKit = useCallback(() => {
    setKit(false)
    // 等面板收起來，後面的按鈕才能再選
    requestAnimationFrame(() => change.current?.focus())
  }, [])
  const suits = (s: Start, l: Level | 'all') => l === 'all' || s.choices.some((r) => r.level === l)
  // 只有直拿手機有篩選，轉成橫的就全部列出來
  const shown = place.starts.filter((s) => !slim || suits(s, level))
  const filter = (l: Level | 'all') => {
    engine.chooseWood(null)
    setLevel(l)
    // 選好的起點一定要看得到，不然會從沒列出來的地方出發
    if (!suits(chosen, l)) engine.chooseStart(place.starts.find((s) => suits(s, l))!.id)
  }
  const best = save.times[recordKey(chosen.id, save.crowd !== 'empty')]

  // 用手指玩時畫面小：地圖飛到選好的起點前面，畫出從那裡能滑的雪道
  const close = touch && !whole ? chosen.id : null
  const routes = useMemo(() => {
    if (!aim || !way) return touch ? place.routesFrom(chosen) : []
    const lane = !grove ? [...park!.lead, ...park!.path] : Array.from({ length: Math.floor(grove.length / LANE_STEP) + 1 }, (_, i): [number, number] => { const p = place.laneAt(grove, i * LANE_STEP); return [p.x, p.z] })
    return [{ level: place.levelAt(way.way.run, way.way.along), path: way.path }, { level: 'lane' as const, path: [way.path.at(-1)!, ...lane] }]
  }, [touch, place, chosen, aim, grove, park, way])
  useEffect(() => {
    // 挑樹林或 PARK 時，每種裝置都靠近看從纜車站到出口的這一段
    if (aim && way && !whole) {
      const { start } = way, end = place.pointOn(aim, aim.length)
      engine.aimPath([start, ...[...way.path, ...(woods.find((w) => w.run === aim)?.edge ?? park!.path)].map(([x, z]) => ({ x, z })), end], false, true)
      return () => engine.aimMap(null)
    }
    if (!touch) return
    engine.aimMap(close)
    return () => engine.aimMap(null)
  }, [engine, touch, close, whole, place, aim, park, way, woods])

  // 標籤每一幀跟著山移動，直接改樣式，不經過 React
  useEffect(() => {
    let id = 0
    const follow = () => {
      const box = panel.current?.getBoundingClientRect()
      // 窄視窗的面板放在下面，其他時候在左邊
      const below = box && box.top > 40
      // 手機上還要讓開瀏海、右邊的圓角和下面的資料來源
      const safe = svg.current && getComputedStyle(svg.current)
      const top = safe ? parseFloat(safe.scrollPaddingTop) : 0, right = safe ? parseFloat(safe.scrollPaddingRight) : 0
      const foot = touch && !below ? innerHeight - (svg.current?.parentElement?.querySelector('.credits')?.getBoundingClientRect().top ?? innerHeight) : 0
      if (box && below) engine.coverMap(0, innerHeight - box.top, 0, top)
      else if (box) engine.coverMap(box.right, foot, right, top)
      if (box && zoom.current) zoom.current.style.top = below ? `${box.top - zoom.current.offsetHeight - ZOOM_GAP}px` : ''
      const button = zoom.current?.getBoundingClientRect()
      // 選好的先排，再來照順序：旁邊已經有編號的就縮成小點，才不會疊在一起
      const kept: { x: number; y: number }[] = [], busy: Box[] = []
      for (const [start, el] of [...pins.current].sort(([a], [b]) => Number(b === chosen.id) - Number(a === chosen.id))) {
        const p = engine.projectStart(start)
        if (!p) continue
        el.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`
        if (!touch) {
          busy.push({ left: p.x - 16, right: p.x + 16, top: p.y - 16, bottom: p.y + 16 })
          continue
        }
        const crowded = kept.some((k) => Math.hypot(k.x - p.x, k.y - p.y) < CROWDED)
        el.classList.toggle('dot', crowded)
        if (!crowded) {
          kept.push(p)
          busy.push({ left: p.x - 16, right: p.x + 16, top: p.y - 16, bottom: p.y + 16 })
        }
        if (start === chosen.id) {
          const beside = button && p.y > button.top - 20 && p.y < button.bottom + 20
          el.classList.toggle('flip', p.x + 28 + el.querySelector('span')!.offsetWidth > (beside ? button.left : innerWidth) - LABEL_EDGE)
        }
      }
      // 樹和 PARK 的標記讓開面板、編號、選好的名字和右邊的按鈕
      if (box) busy.push(box)
      for (const taken of [boxOf(pins.current.get(chosen.id)?.querySelector('span')), boxOf(zoom.current)]) if (taken) busy.push(taken)
      if (layer.current) followWoods(layer.current, woods, engine)
      if (bands.current) followParks(bands.current, parks, engine)
      placeMarks(signs.current, parks, engine, (r) => r === aim, busy)
      placeMarks(marks.current, woods, engine, (r) => r === aim, busy)
      routes.forEach(({ path }, i) => {
        const points = path.map(([x, z]) => engine.projectSpot({ x, z })).map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')
        for (const el of [lines.current[i * 2], lines.current[i * 2 + 1]]) el?.setAttribute('points', points)
      })
      id = requestAnimationFrame(follow)
    }
    follow()
    return () => cancelAnimationFrame(id)
  }, [engine, chosen, routes, touch, woods, parks, aim])

  // 在山上點編號，或清單的高度改變時，捲到選好的那一項
  useEffect(() => { document.getElementById(aim ? aim.ja : chosen.id)?.parentElement?.scrollIntoView({ block: 'nearest' }) }, [chosen.id, aim, slim, level])

  const move = (e: PointerEvent) => {
    if (drag.current === null) return
    engine.turnMap((e.clientX - drag.current) * 0.004)
    drag.current = e.clientX
  }
  const drop = () => { drag.current = null }

  return (
    <main className="map">
      <div
        className="mountain" ref={still}
        onPointerDown={(e) => { drag.current = e.clientX; e.currentTarget.setPointerCapture(e.pointerId) }}
        onPointerMove={move} onPointerUp={drop} onPointerCancel={drop}
      />
      {(touch || woods.length + parks.length > 0) && (
        <svg className={`lines routes ${grove ? 'to-wood' : park ? 'to-wood to-park' : ''}`} ref={svg} aria-hidden="true">
          {parks.length > 0 && <ParkLayer parks={parks} lit={(r) => r === aim} ref={bands} />}
          {woods.length > 0 && <WoodLayer woods={woods} lit={(g) => g === grove} ref={layer} />}
          {/* 先畫全部的白邊，再畫顏色，相接的地方才不會斷開 */}
          {routes.map((_, i) => <polyline key={`under${i}`} ref={(el) => { lines.current[i * 2] = el }} />)}
          {routes.map((r, i) => <polyline key={`over${i}`} className={`over ${r.level}`} ref={(el) => { lines.current[i * 2 + 1] = el }} />)}
        </svg>
      )}
      {parks.map(({ run }, i) => (
        <button key={run.id} className={run === aim ? 'wood-mark park chosen' : 'wood-mark park'} aria-label={parkName(run)} title={parkName(run)} ref={(el) => { signs.current[i] = el }} onClick={() => engine.chooseWood(run.ja)}>
          <ParkMark />{run === aim && <span>{parkName(run)}</span>}
        </button>
      ))}
      {woods.map(({ grove: g }, i) => (
        <button key={g.id} className={g === grove ? 'wood-mark chosen' : 'wood-mark'} aria-label={g.name} title={g.name} ref={(el) => { marks.current[i] = el }} onClick={() => engine.chooseWood(g.ja)}>
          <TreeMark>{letterOf(g)}</TreeMark>{g === grove && <span>{g.name}</span>}
        </button>
      ))}
      {(aim ? [chosen] : shown).map((s) => (
        <label
          key={s.id} htmlFor={s.id} className={`pin ${s !== chosen ? '' : aim ? 'from' : 'chosen'}`}
          ref={(el) => { if (el) pins.current.set(s.id, el); else pins.current.delete(s.id) }}
        >
          <b>{place.starts.indexOf(s) + 1}</b><span>{s.name}</span>
        </label>
      ))}
      {touch && <button className="zoom" ref={zoom} aria-pressed={whole} onClick={() => setWhole(!whole)}>{whole ? say.map.closer : say.map.whole}</button>}

      <section className={slim ? 'chooser slim' : 'chooser'} ref={panel} inert={slim && kit}>
        <header>
          <h1>{place.name}</h1>
          <button onClick={engine.openResorts}>{say.common.changeResort}</button>
        </header>
        {slim ? (
          <fieldset className="players sky filter">
            <legend>{say.map.level}</legend>
            {(['all', ...LEVELS] as const).map((l) => (
              <label key={l} className={l}>
                <input type="radio" name="level" aria-label={l === 'all' ? say.map.all : LEVEL_NAMES[l]} checked={!aim && level === l} disabled={!place.starts.some((s) => suits(s, l))} onChange={() => filter(l)} />
                {l === 'all' ? say.map.all : parks.length ? say.names.shortLevels[l] : LEVEL_NAMES[l]}
              </label>
            ))}
            {woods.length > 0 && (
              <label className="all">
                <input type="radio" name="level" checked={!!grove} onChange={() => engine.chooseWood(place.groves[0].ja)} />
                <TreeMark />{say.map.woods}
              </label>
            )}
            {parks.length > 0 && (
              <label className="all">
                <input type="radio" name="level" checked={!!park} onChange={() => engine.chooseWood(parks[0].run.ja)} />
                <ParkMark />PARK
              </label>
            )}
          </fieldset>
        ) : (
          <>
            {woods.length + parks.length > 0 && (
              <fieldset className="players sky filter kind">
                <legend>{say.map.where}</legend>
                <label className="all"><input type="radio" name="kind" checked={!aim} onChange={() => engine.chooseWood(null)} />{say.map.runs}</label>
                {woods.length > 0 && <label className="all"><input type="radio" name="kind" checked={!!grove} onChange={() => engine.chooseWood(place.groves[0].ja)} /><TreeMark />{say.map.woods}</label>}
                {parks.length > 0 && <label className="all"><input type="radio" name="kind" checked={!!park} onChange={() => engine.chooseWood(parks[0].run.ja)} /><ParkMark />PARK</label>}
              </fieldset>
            )}
            {!aim && (
              <>
                <p>{say.map.how}</p>
                <ul className="key">
                  {LEVELS.map((l) => <li key={l} className={l}><i />{LEVEL_NAMES[l]}</li>)}
                  <li><i className="lift" style={{ color: LIFT_COLORS.gondola }} />{say.map.gondola}</li>
                  <li><i className="lift" style={{ color: LIFT_COLORS.chair }} />{say.map.chair}</li>
                  {woods.length > 0 && <li><TreeMark />{say.map.woodland}</li>}
                  {parks.length > 0 && <li><ParkMark />PARK</li>}
                </ul>
              </>
            )}
          </>
        )}
        <fieldset className="starts">
          <legend>{grove ? say.map.woods : park ? 'PARK' : say.common.start}</legend>
          {(grove ? place.groves : park ? parks.map((p) => p.run) : []).map((g: Run) => {
            const to = ways.get(g), name = grove ? g.name : parkName(g), { length } = parks.find((p) => p.run === g) ?? g
            return (
              <label key={g.id} className="wood">
                <input type="radio" id={g.ja} name="wood" checked={g === aim} onChange={() => engine.chooseWood(g.ja)} />
                {grove ? <TreeMark>{letterOf(g)}</TreeMark> : <ParkMark />}
                <b>{name}</b>
                <span className="levels"><em className={g.level} title={LEVEL_NAMES[g.level]} /></span>
                <small>{say.map.length(Math.round(length / 10) * 10)}</small>
                {g === aim && to && <span className="way">{!to.midway && <><i>{place.starts.indexOf(to.start) + 1}</i>{to.start.name}<em>›</em></>}{to.way.run !== g && <>{to.way.run.name}<em>›</em></>}{grove ? say.map.woods : name}</span>}
              </label>
            )
          })}
          {!aim && shown.map((s) => (
            <label key={s.id}>
              <input type="radio" id={s.id} name="start" checked={s === chosen} autoFocus={s === chosen} onChange={() => engine.chooseStart(s.id)} />
              <i>{place.starts.indexOf(s) + 1}</i>
              <b>{s.name}</b>
              <span className="levels">{passing.get(s)!.length > 0 && <TreeMark />}{[...new Set(s.choices.map((r) => r.level))].map((l) => <em key={l} className={l} title={LEVEL_NAMES[l]} />)}</span>
              <small>{say.map.drop(s.drop)}</small>
              {s === chosen && passing.get(s)!.length > 0 && (
                <span className="nearby">{say.map.onTheWay}{passing.get(s)!.map((g) => <button key={g.id} type="button" aria-label={g.name} title={g.name} onClick={() => engine.chooseWood(g.ja!)}><TreeMark>{letterOf(g)}</TreeMark></button>)}</span>
              )}
              {slim && s === chosen && (
                <span className="more">{s.choices.filter((r) => r.name).map((r) => r.name).join(say.common.and)}<span>{say.map.best(best ? clock(best) : null)}</span></span>
              )}
            </label>
          ))}
        </fieldset>
        {slim ? (
          <button className="chosen-kit" ref={change} aria-haspopup="dialog" onClick={() => setKit(true)}>
            <span><small>{say.common.setup}</small>{summary(save).map((t, i, all) => <b key={i}>{t}{i < all.length - 1 && say.common.dot}</b>)}</span><em>{say.common.change}</em>
          </button>
        ) : (
          <>
            <div className="about">
              <p><span className="height">{say.map.height(number(chosen.height))}</span><Rich text={save.crowd === 'empty' ? say.map.bestAlone : say.map.bestCrowded} with={{ time: <b>{best ? clock(best) : say.common.none}</b> }} /></p>
              <ul>
                {(aim ? [aim] : chosen.choices.filter((r) => r.name)).map((r) => <li key={r.id} className={r.level}>{r.name}<small>{LEVEL_NAMES[r.level]}</small></li>)}
              </ul>
            </div>
            <div className="pair">
              <SportPick engine={engine} save={save} />
              <Pick name="crowd" legend={say.common.crowd} options={CROWDS} value={save.crowd} onPick={engine.setCrowd} named />
            </div>
            <Pick name="sky" legend={say.common.sky} options={SKIES} value={save.sky} onPick={engine.setSky} />
          </>
        )}
        <div className="start">
          <button className="primary" onClick={engine.ride}>{say.common.go}</button>
          <ShareStart engine={engine} runs={aim ? [aim] : place.sharedFrom(chosen)} />
          <button className="secondary" onClick={engine.toMenu}>{say.common.home}</button>
        </div>
      </section>
      <Credits />
      {slim && kit && <Kit engine={engine} save={save} onClose={closeKit} />}
    </main>
  )
}
