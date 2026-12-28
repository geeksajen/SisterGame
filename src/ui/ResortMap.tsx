import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type PointerEvent } from 'react'
import { boardsOf, findBoard } from '../game/carve'
import type { Engine } from '../game/engine'
import type { Level, Start } from '../game/resort'
import { recordKey, type SaveData } from '../game/save'
import { GROVE_COLOR, LIFT_COLORS } from '../game/view/mountain'
import { Credits } from './About'
import { clock, CROWDS, gear, HANDLINGS, LEVEL_NAMES, MANNERS, number, SKIES } from './format'
import { GUIDE } from './guide'
import { Pick, SportPick } from './Pick'
import { useEscape } from './ready'
import { still } from './taps'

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

const named = <T extends string>(options: [T, string][], id: T) => options.find(([o]) => o === id)![1]
/** 出發前看得到自己選了什麼 */
const summary = ({ board, handling, sky, crowd }: SaveData) => [
  handling === 'race' ? gear(board) : findBoard(board).sport === 'board' ? '單板' : '雙板',
  named(HANDLINGS, handling), named(SKIES, sky), `${crowd === 'empty' ? '' : '人潮'}${named(CROWDS, crowd)}`,
]

const BoardPick = ({ engine, save }: { engine: Engine; save: SaveData }) => (
  <Pick name="board" legend="雪板" options={boardsOf(findBoard(save.board).sport).map((b) => [b.id, b.name])} value={save.board} onPick={engine.chooseBoard} kind="sky three" />
)

/** 直拿手機時從下面拉出來的「這趟設定」。選了馬上生效，「完成」只是收起來。 */
function Kit({ engine, save, onClose }: { engine: Engine; save: SaveData; onClose: () => void }) {
  useEscape(onClose)
  return (
    <div className="kit-veil" onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <section className="kit-sheet" role="dialog" aria-modal="true" aria-label="這趟設定">
        <header>
          <h2>這趟設定</h2>
          <button autoFocus onClick={onClose}>完成</button>
        </header>
        <h3>滑什麼</h3>
        <SportPick engine={engine} save={save} />
        <h3>操控</h3>
        <fieldset className="manners">
          <legend>操控</legend>
          {HANDLINGS.map(([id, name]) => (
            <label key={id}>
              <input type="radio" name="handling" checked={save.handling === id} onChange={() => engine.setHandling(id)} />
              <b>{name}</b>
              <small>{MANNERS[id]}</small>
            </label>
          ))}
        </fieldset>
        {save.handling === 'race' && (
          <>
            <h3>雪板</h3>
            <BoardPick engine={engine} save={save} />
            <p>{GUIDE[save.board].good}</p>
          </>
        )}
        <h3>天色</h3>
        <Pick name="sky" legend="天色" options={SKIES} value={save.sky} onPick={engine.setSky} />
        <h3>人潮</h3>
        <Pick name="crowd" legend="人潮" options={CROWDS} value={save.crowd} onPick={engine.setCrowd} />
      </section>
    </div>
  )
}

/** 立體地圖：在山上或清單裡選一個纜車站當起點。 */
export function ResortMap({ engine, save }: { engine: Engine; save: SaveData }) {
  const place = engine.place!
  const panel = useRef<HTMLElement>(null)
  const pins = useRef(new Map<string, HTMLLabelElement>())
  const drag = useRef<number | null>(null)
  const svg = useRef<SVGSVGElement>(null)
  const zoom = useRef<HTMLButtonElement>(null)
  const lines = useRef<(SVGPolylineElement | null)[]>([])
  const { touch } = engine
  const [whole, setWhole] = useState(false)
  const chosen = place.starts.find((s) => s.id === save.start) ?? place.starts[0]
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
    setLevel(l)
    // 選好的起點一定要看得到，不然會從沒列出來的地方出發
    if (!suits(chosen, l)) engine.chooseStart(place.starts.find((s) => suits(s, l))!.id)
  }
  const race = save.handling === 'race', board = findBoard(save.board)
  const best = save.times[recordKey(chosen.id, save.crowd !== 'empty', race ? save.board : null)]

  // 用手指玩時畫面小：地圖飛到選好的起點前面，畫出從那裡能滑的雪道
  const close = touch && !whole ? chosen.id : null
  const routes = useMemo(() => (touch ? place.routesFrom(chosen) : []), [touch, place, chosen])
  useEffect(() => {
    if (!touch) return
    engine.aimMap(close)
    return () => engine.aimMap(null)
  }, [engine, touch, close])

  // 標籤每一幀跟著山移動，直接改樣式，不經過 React
  useEffect(() => {
    let id = 0
    const follow = () => {
      const box = panel.current?.getBoundingClientRect()
      // 窄視窗的面板放在下面，其他時候在左邊
      const below = box && box.top > 40
      // 手機上還要讓開瀏海、右邊的圓角和下面的資料來源
      const safe = svg.current && getComputedStyle(svg.current)
      const top = safe ? parseFloat(safe.paddingTop) : 0, right = safe ? parseFloat(safe.paddingRight) : 0
      const foot = touch && !below ? innerHeight - (svg.current?.parentElement?.querySelector('.credits')?.getBoundingClientRect().top ?? innerHeight) : 0
      if (box && below) engine.coverMap(0, innerHeight - box.top, 0, top)
      else if (box) engine.coverMap(box.right, foot, right, top)
      if (box && zoom.current) zoom.current.style.top = below ? `${box.top - zoom.current.offsetHeight - ZOOM_GAP}px` : ''
      const button = zoom.current?.getBoundingClientRect()
      // 選好的先排，再來照順序：旁邊已經有編號的就縮成小點，才不會疊在一起
      const kept: { x: number; y: number }[] = []
      for (const [start, el] of [...pins.current].sort(([a], [b]) => Number(b === chosen.id) - Number(a === chosen.id))) {
        const p = engine.projectStart(start)
        if (!p) continue
        el.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`
        if (!touch) continue
        const crowded = kept.some((k) => Math.hypot(k.x - p.x, k.y - p.y) < CROWDED)
        el.classList.toggle('dot', crowded)
        if (!crowded) kept.push(p)
        if (start === chosen.id) {
          const beside = button && p.y > button.top - 20 && p.y < button.bottom + 20
          el.classList.toggle('flip', p.x + 28 + el.querySelector('span')!.offsetWidth > (beside ? button.left : innerWidth) - LABEL_EDGE)
        }
      }
      routes.forEach(({ path }, i) => {
        const points = path.map(([x, z]) => engine.projectSpot({ x, z })).map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')
        for (const el of [lines.current[i * 2], lines.current[i * 2 + 1]]) el?.setAttribute('points', points)
      })
      id = requestAnimationFrame(follow)
    }
    follow()
    return () => cancelAnimationFrame(id)
  }, [engine, chosen, routes, touch])

  // 在山上點編號，或清單的高度跟著操控和雪板的數目改變時，捲到選好的那一項
  useEffect(() => { document.getElementById(chosen.id)?.parentElement?.scrollIntoView({ block: 'nearest' }) }, [chosen.id, race, board.sport, slim, level])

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
      {touch && (
        <svg className="lines routes" ref={svg} aria-hidden="true">
          {/* 先畫全部的白邊，再畫顏色，相接的地方才不會斷開 */}
          {routes.map((_, i) => <polyline key={`under${i}`} ref={(el) => { lines.current[i * 2] = el }} />)}
          {routes.map((r, i) => <polyline key={`over${i}`} className={`over ${r.level}`} ref={(el) => { lines.current[i * 2 + 1] = el }} />)}
        </svg>
      )}
      {shown.map((s) => (
        <label
          key={s.id} htmlFor={s.id} className={`pin ${s === chosen ? 'chosen' : ''}`}
          ref={(el) => { if (el) pins.current.set(s.id, el); else pins.current.delete(s.id) }}
        >
          <b>{place.starts.indexOf(s) + 1}</b><span>{s.name}</span>
        </label>
      ))}
      {touch && <button className="zoom" ref={zoom} aria-pressed={whole} onClick={() => setWhole(!whole)}>{whole ? '靠近看' : '看整座山'}</button>}

      <section className={slim ? 'chooser slim' : 'chooser'} ref={panel} inert={slim && kit}>
        <header>
          <h1>{place.name}</h1>
          <button onClick={engine.openResorts}>換雪場</button>
        </header>
        {slim ? (
          <fieldset className="players sky filter">
            <legend>難度</legend>
            {(['all', ...LEVELS] as const).map((l) => (
              <label key={l} className={l}>
                <input type="radio" name="level" checked={level === l} disabled={!place.starts.some((s) => suits(s, l))} onChange={() => filter(l)} />
                {l === 'all' ? '全部' : LEVEL_NAMES[l]}
              </label>
            ))}
          </fieldset>
        ) : (
          <>
            <p>{race ? GUIDE[board.id].good : '從哪裡滑下去？在山上點編號，或從清單選。拖曳可以轉動。'}</p>
            <ul className="key">
              {LEVELS.map((l) => <li key={l} className={l}><i />{LEVEL_NAMES[l]}</li>)}
              <li><i className="lift" style={{ color: LIFT_COLORS.gondola }} />纜車</li>
              <li><i className="lift" style={{ color: LIFT_COLORS.chair }} />纜椅</li>
              {place.groves.length > 0 && <li><i className="lift" style={{ color: GROVE_COLOR }} />樹林區</li>}
            </ul>
          </>
        )}
        <fieldset className="starts">
          <legend>起點</legend>
          {shown.map((s) => (
            <label key={s.id}>
              <input type="radio" id={s.id} name="start" checked={s === chosen} autoFocus={s === chosen} onChange={() => engine.chooseStart(s.id)} />
              <i>{place.starts.indexOf(s) + 1}</i>
              <b>{s.name}</b>
              <span className="levels">{[...new Set(s.choices.map((r) => r.level))].map((l) => <em key={l} className={l} title={LEVEL_NAMES[l]} />)}</span>
              <small>落差 {s.drop} 公尺</small>
              {slim && s === chosen && (
                <span className="more">{s.choices.filter((r) => r.name).map((r) => r.name).join('、')}<span>最佳 {best ? clock(best) : '還沒有'}</span></span>
              )}
            </label>
          ))}
        </fieldset>
        {slim ? (
          <button className="chosen-kit" ref={change} aria-haspopup="dialog" onClick={() => setKit(true)}>
            <span><small>這趟設定</small>{summary(save).map((t, i, all) => <b key={i}>{t}{i < all.length - 1 && '・'}</b>)}</span><em>更改</em>
          </button>
        ) : (
          <>
            <div className="about">
              <p>{!race && <span className="height">海拔 {number(chosen.height)} 公尺，</span>}{save.crowd === 'empty' ? '清場' : '有人'}{race && `、${board.name}`}的最佳時間 <b>{best ? clock(best) : '還沒有'}</b></p>
              <ul>
                {chosen.choices.filter((r) => r.name).map((r) => <li key={r.id} className={r.level}>{r.name}<small>{LEVEL_NAMES[r.level]}</small></li>)}
              </ul>
            </div>
            <div className="pair">
              <SportPick engine={engine} save={save} />
              <Pick name="handling" legend="操控" options={HANDLINGS} value={save.handling} onPick={engine.setHandling} named />
            </div>
            <p className="manner">{MANNERS[save.handling]}</p>
            {race && <BoardPick engine={engine} save={save} />}
            <div className="pair late">
              <Pick name="sky" legend="天色" options={SKIES} value={save.sky} onPick={engine.setSky} />
              <Pick name="crowd" legend="人潮" options={CROWDS} value={save.crowd} onPick={engine.setCrowd} named />
            </div>
          </>
        )}
        <div className="start">
          <button className="primary" onClick={engine.ride}>出發</button>
          <button className="secondary" onClick={engine.toMenu}>回主畫面</button>
        </div>
      </section>
      <Credits />
      {slim && kit && <Kit engine={engine} save={save} onClose={closeKit} />}
    </main>
  )
}
