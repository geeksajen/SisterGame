import { useEffect, useRef, type CSSProperties } from 'react'
import type { Engine } from '../game/engine'
import type { Toast } from '../game/rider'
import type { PlayerState } from '../game/road-rider'
import { Angle } from './Dial'
import { number } from './format'
import { Streak } from './Streak'
import { say } from '../text'

export const Bar = ({ fill }: { fill: number }) => <div className="bar"><i style={{ '--fill': fill } as CSSProperties} /></div>

export function Toasts({ toasts }: { toasts: Toast[] }) {
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast ${t.tone}`}>
          {t.text}
          {t.points !== undefined && <b>+{number(t.points)}</b>}
          {t.badge && <em>{t.badge}</em>}
        </div>
      ))}
    </div>
  )
}

/** 影子頭上的名牌，每一幀跟著影子移動。 */
export function GhostTag({ engine }: { engine: Engine }) {
  const tag = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let id = 0
    const place = () => {
      id = requestAnimationFrame(place)
      const el = tag.current!, at = engine.ghostTag
      el.hidden = !at
      if (!at) return
      if (el.textContent !== at.name) el.textContent = at.name
      el.style.transform = `translate(-50%, -100%) translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px)`
      el.style.opacity = at.clear.toFixed(2)
    }
    place()
    return () => cancelAnimationFrame(id)
  }, [engine])
  return <div className="ghost-tag" ref={tag} hidden />
}

export function Hud({ engine, player: state }: { engine: Engine; player: PlayerState }) {
  const { gap } = state
  const danger = Math.max(0, Math.min(1, 1 - gap / 95))
  const close = gap < 28
  return (
    <div className="hud">
      <Streak engine={engine} />
      <div className="whiteout" style={{ opacity: Math.max(0, 1 - gap / 24) * 0.85 }} />

      <div className="card score">
        <span>{say.hud.score}</span>
        <b>{number(state.score)}</b>
        <span className="sub">{say.common.metersOf(number(state.distance))}</span>
        <span className="sub coins"><i className="coin" />{state.coins}</span>
      </div>

      <div className={`card avalanche ${close ? 'close' : ''}`}>
        <span>{close ? say.hud.avalancheClose : say.hud.avalancheGap} {say.common.metersOf(gap)}</span>
        <Bar fill={danger} />
      </div>

      <div className="card combo" key={state.combo}>
        <span>{say.hud.combo}</span>
        <b>×{state.combo}</b>
      </div>

      <Angle engine={engine} />
      <Toasts toasts={state.toasts} />

      <div className={`card boost ${state.boosting ? 'active' : ''}`}>
        <span>{say.hud.boost} <kbd>↑</kbd></span>
        <Bar fill={state.boost} />
      </div>
    </div>
  )
}
