import type { CSSProperties } from 'react'
import type { Engine, GameState } from '../game/engine'
import { RACE_DISTANCE } from '../game/race'
import type { PlayerState } from '../game/road-rider'
import { Angle } from './Dial'
import { number } from './format'
import { Bar, Toasts } from './Hud'
import { Streak } from './Streak'
import { say } from '../text'

/** 差距在這以內算並駕齊驅，名次才不會一直跳 */
const EVEN = 1

function Rank({ me, other }: { me: PlayerState; other: PlayerState }) {
  const lead = me.distance - other.distance
  const even = Math.abs(lead) <= EVEN
  return (
    <div className={`card rank ${!even && lead > 0 ? 'first' : ''}`}>
      <b>{even ? say.hud.even : lead > 0 ? say.hud.first : say.hud.second}</b>
      {even ? say.hud.left(number(Math.max(0, RACE_DISTANCE - me.distance))) : (lead > 0 ? say.hud.ahead : say.hud.behind)(number(Math.abs(lead)))}
    </div>
  )
}

function Half({ engine, state, index }: { engine: Engine; state: GameState; index: 0 | 1 }) {
  const me = state.players[index]
  const other = state.players[1 - index]
  const close = !me.finished && !me.buried && me.gap < 28
  return (
    <section className={`half ${index ? 'right' : 'left'}`} aria-label={say.hud.player(index + 1)}>
      {!me.finished && <div className="whiteout" style={{ opacity: Math.max(0, 1 - me.gap / 24) * 0.85 }} />}
      {me.buried && <div className="buried"><b>{say.hud.buried}</b>{say.hud.diggingOut}</div>}
      {me.finished ? (
        <div className="shout">{state.winner === index ? say.hud.youWon : state.winner === null ? say.hud.tied : say.hud.arrived}</div>
      ) : (
        <>
          <Streak engine={engine} player={index} />
          <Rank me={me} other={other} />
          {close && <div className="card alarm">{say.hud.avalancheClose}</div>}
          <Angle engine={engine} player={index} />
          <Toasts toasts={me.toasts} />
          <div className={`card boost ${me.boosting ? 'active' : ''}`}>
            <span>{say.hud.boost} <kbd>{index ? '↑' : 'W'}</kbd></span>
            <Bar fill={me.boost} />
          </div>
        </>
      )}
      {!!state.countdown && <div className="shout number" key={state.countdown}>{state.countdown}</div>}
      {state.countdown === 0 && state.elapsed < 0.9 && <div className="shout">{say.hud.go}</div>}
    </section>
  )
}

export function RaceHud({ engine, state }: { engine: Engine; state: GameState }) {
  return (
    <div className="hud">
      <Half engine={engine} state={state} index={0} />
      <Half engine={engine} state={state} index={1} />
      <div className="divider" />
      <div className="progress">
        <span className="goal">{say.common.finish}</span>
        {state.players.map((p, i) => (
          <i
            key={i} className={`marker ${i ? 'two' : 'one'}`}
            style={{ '--at': Math.min(1, p.distance / RACE_DISTANCE), '--color': p.color } as CSSProperties}
          >
            {i + 1}
          </i>
        ))}
      </div>
    </div>
  )
}
