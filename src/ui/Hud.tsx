import type { CSSProperties } from 'react'
import type { Toast } from '../game/rider'
import type { PlayerState } from '../game/road-rider'
import { number } from './format'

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

export function Hud({ player: state }: { player: PlayerState }) {
  const { gap } = state
  const danger = Math.max(0, Math.min(1, 1 - gap / 95))
  const close = gap < 28
  return (
    <div className="hud">
      <div className="whiteout" style={{ opacity: Math.max(0, 1 - gap / 24) * 0.85 }} />

      <div className="card score">
        <span>得分</span>
        <b>{number(state.score)}</b>
        <span className="sub">{number(state.distance)} 公尺</span>
        <span className="sub coins"><i className="coin" />{state.coins}</span>
      </div>

      <div className={`card avalanche ${close ? 'close' : ''}`}>
        <span>{close ? '雪崩快追上了！' : '雪崩距離'} {gap} 公尺</span>
        <Bar fill={danger} />
      </div>

      <div className="card combo" key={state.combo}>
        <span>連續送達</span>
        <b>×{state.combo}</b>
      </div>

      <Toasts toasts={state.toasts} />

      <div className={`card boost ${state.boosting ? 'active' : ''}`}>
        <span>加速 <kbd>↑</kbd></span>
        <Bar fill={state.boost} />
      </div>
    </div>
  )
}
