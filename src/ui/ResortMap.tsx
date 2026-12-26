import { useEffect, useRef, type PointerEvent } from 'react'
import { BOARDS, findBoard } from '../game/carve'
import type { Engine } from '../game/engine'
import { recordKey, type SaveData } from '../game/save'
import { LIFT_COLORS } from '../game/view/mountain'
import { clock, CROWDS, HANDLINGS, LEVEL_NAMES, number, SKIES } from './format'

/** 地圖資料來源。這是授權要求，每種用到雪場的玩法都要看得到。 */
export const Credits = () => (
  <p className="credits">
    地形：国土地理院 標高タイルを加工，滑道與建築：© OpenStreetMap contributors，樹林：© ESA WorldCover 2021（Copernicus Sentinel data）
  </p>
)

/** 立體地圖：在山上或清單裡選一個纜車站當起點。 */
export function ResortMap({ engine, save }: { engine: Engine; save: SaveData }) {
  const place = engine.place!
  const panel = useRef<HTMLElement>(null)
  const pins = useRef(new Map<string, HTMLLabelElement>())
  const drag = useRef<number | null>(null)
  const chosen = place.starts.find((s) => s.id === save.start) ?? place.starts[0]
  const race = save.handling === 'race'
  const best = save.times[recordKey(chosen.id, save.crowd !== 'empty', race ? save.board : null)]

  // 標籤每一幀跟著山移動，直接改樣式，不經過 React
  useEffect(() => {
    let id = 0
    const follow = () => {
      const box = panel.current?.getBoundingClientRect()
      // 窄視窗的面板放在下面，其他時候在左邊
      if (box && box.top > 40) engine.coverMap(0, innerHeight - box.top)
      else if (box) engine.coverMap(box.right, 0)
      for (const [start, el] of pins.current) {
        const p = engine.projectStart(start)
        if (p) el.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`
      }
      id = requestAnimationFrame(follow)
    }
    follow()
    return () => cancelAnimationFrame(id)
  }, [engine])

  // 在山上點編號，或清單的高度跟著操控改變時，捲到選好的那一項
  useEffect(() => { document.getElementById(chosen.id)?.parentElement?.scrollIntoView({ block: 'nearest' }) }, [chosen.id, race])

  const move = (e: PointerEvent) => {
    if (drag.current === null) return
    engine.turnMap((e.clientX - drag.current) * 0.004)
    drag.current = e.clientX
  }
  const drop = () => { drag.current = null }

  return (
    <main className="map">
      <div
        className="mountain"
        onPointerDown={(e) => { drag.current = e.clientX; e.currentTarget.setPointerCapture(e.pointerId) }}
        onPointerMove={move} onPointerUp={drop} onPointerCancel={drop}
      />
      {place.starts.map((s, i) => (
        <label
          key={s.id} htmlFor={s.id} className={`pin ${s === chosen ? 'chosen' : ''}`}
          ref={(el) => { if (el) pins.current.set(s.id, el); else pins.current.delete(s.id) }}
        >
          <b>{i + 1}</b><span>{s.name}</span>
        </label>
      ))}

      <section className="chooser" ref={panel}>
        <header>
          <h1>{place.name}</h1>
          <button onClick={engine.openResorts}>換雪場</button>
        </header>
        <p>{race ? '競速操控：按住左右壓刃轉彎，壓過頭會打滑；↑ 是蹲低。成績和輕鬆分開記。' : '從哪裡滑下去？在山上點編號，或從清單選。拖曳可以轉動。'}</p>
        <ul className="key">
          {(['easy', 'intermediate', 'advanced'] as const).map((l) => <li key={l} className={l}><i />{LEVEL_NAMES[l]}</li>)}
          <li><i className="lift" style={{ color: LIFT_COLORS.gondola }} />纜車</li>
          <li><i className="lift" style={{ color: LIFT_COLORS.chair }} />纜椅</li>
        </ul>
        <fieldset className="starts">
          <legend>起點</legend>
          {place.starts.map((s, i) => (
            <label key={s.id}>
              <input type="radio" id={s.id} name="start" checked={s === chosen} autoFocus={s === chosen} onChange={() => engine.chooseStart(s.id)} />
              <i>{i + 1}</i>
              <b>{s.name}</b>
              <span className="levels">{[...new Set(s.choices.map((r) => r.level))].map((l) => <em key={l} className={l} title={LEVEL_NAMES[l]} />)}</span>
              <small>落差 {s.drop} 公尺</small>
            </label>
          ))}
        </fieldset>
        <div className="about">
          <p><span className="height">海拔 {number(chosen.height)} 公尺，</span>{save.crowd === 'empty' ? '清場' : '有人'}{race && `、${findBoard(save.board).name}`}的最佳時間 <b>{best ? clock(best) : '還沒有'}</b></p>
          <ul>
            {chosen.choices.filter((r) => r.name).map((r) => <li key={r.id} className={r.level}>{r.name}<small>{LEVEL_NAMES[r.level]}</small></li>)}
          </ul>
        </div>
        <fieldset className="players sky named" data-name="操控">
          <legend>操控</legend>
          {HANDLINGS.map(([id, name]) => (
            <label key={id}><input type="radio" name="handling" checked={save.handling === id} onChange={() => engine.setHandling(id)} />{name}</label>
          ))}
        </fieldset>
        {race && (
          <fieldset className="players sky named" data-name="雪板">
            <legend>雪板</legend>
            {BOARDS.map((b) => (
              <label key={b.id}><input type="radio" name="board" checked={save.board === b.id} onChange={() => engine.chooseBoard(b.id)} />{b.name}</label>
            ))}
          </fieldset>
        )}
        <fieldset className="players sky">
          <legend>天色</legend>
          {SKIES.map(([id, name]) => (
            <label key={id}><input type="radio" name="sky" checked={save.sky === id} onChange={() => engine.setSky(id)} />{name}</label>
          ))}
        </fieldset>
        <fieldset className="players sky named" data-name="人潮">
          <legend>人潮</legend>
          {CROWDS.map(([id, name]) => (
            <label key={id}><input type="radio" name="crowd" checked={save.crowd === id} onChange={() => engine.setCrowd(id)} />{name}</label>
          ))}
        </fieldset>
        <div className="start">
          <button className="primary" onClick={engine.ride}>出發</button>
          <button className="secondary" onClick={engine.toMenu}>回主畫面</button>
        </div>
      </section>
      <Credits />
    </main>
  )
}
