import { useEffect, useRef, type CSSProperties, type PointerEvent } from 'react'
import type { Engine, GameState } from '../game/engine'
import type { LessonStep } from '../game/lesson'
import type { Action } from '../game/rider'
import { Fingers, type Pad } from '../game/touch'
import { still, tapped } from './taps'

/** 坐纜車時，手指滑過一像素轉多少（弧度） */
const GAZE = 0.006

/** 教學正在教的那一招要按哪幾個 */
const TEACH: Record<LessonStep, Action[]> = { turn: ['left', 'right'], brake: ['down'], jump: ['jump'], free: ['up'] }

/** 按鈕：左手轉彎，右手由上到下是加速、跳、煞車。up 和 down 是按鈕上的字，power 是加速能量，teach 是正在教的那一招。 */
function Pads({ engine, up, down, power = 0, teach }: { engine: Engine; up?: string; down?: string; power?: number; teach?: LessonStep }) {
  const layer = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = layer.current!, buttons = [...el.querySelectorAll<HTMLElement>('.pad')]
    const actionOf = (b: HTMLElement) => b.dataset.action as Action
    const fingers = new Fingers(engine.press, engine.lift), free = still(el)
    // 手機會轉向，所以每次都重新量按鈕在哪裡
    const pads = () => buttons.map((b): Pad => {
      const { left, top, right, bottom } = b.getBoundingClientRect()
      return { action: actionOf(b), hand: b.dataset.hand as Pad['hand'], left, top, right, bottom }
    })
    const on = (type: 'pointerdown' | 'pointermove' | 'pointerup' | 'pointercancel', act: (e: globalThis.PointerEvent) => void) => el.addEventListener(type, act)
    on('pointerdown', (e) => {
      el.setPointerCapture(e.pointerId)
      fingers.down(e.pointerId, e.clientX, e.clientY, pads())
    })
    on('pointermove', (e) => fingers.move(e.pointerId, e.clientX, e.clientY, pads()))
    on('pointerup', (e) => fingers.up(e.pointerId))
    on('pointercancel', (e) => fingers.up(e.pointerId))

    // 暫停、上車、過門時按著的都不算了，所以亮不亮看引擎，不看手指
    let id = 0
    const show = () => {
      id = requestAnimationFrame(show)
      for (const b of buttons) b.toggleAttribute('data-on', engine.holding(actionOf(b)))
    }
    show()
    return () => {
      cancelAnimationFrame(id)
      free()
      fingers.clear()
    }
  }, [engine])

  const pad = (action: Action, hand: Pad['hand'], sign: string, label?: string) => (
    <div className={`pad ${action} ${teach && TEACH[teach].includes(action) ? 'teach' : ''}`} data-action={action} data-hand={hand}>
      {action === 'up' && <i style={{ '--fill': power } as CSSProperties} />}
      <b>{sign}</b>{label && <small>{label}</small>}
    </div>
  )
  return (
    <div className="pads" ref={layer} aria-hidden="true">
      {pad('left', 'left', '←')}{pad('right', 'left', '→')}
      {pad('up', 'right', '↑', up)}{pad('jump', 'right', '跳')}{pad('down', 'right', '↓', down)}
    </div>
  )
}

/** 坐在纜車上沒有東西要按，拖曳畫面就能轉頭看風景。 */
function Scenery({ engine }: { engine: Engine }) {
  const from = useRef<number | null>(null)
  const drop = () => { from.current = null }
  return (
    <div
      className="pads" ref={still} aria-hidden="true"
      onPointerDown={(e: PointerEvent<HTMLElement>) => { from.current = e.clientX; e.currentTarget.setPointerCapture(e.pointerId) }}
      onPointerMove={(e) => {
        if (from.current === null) return
        engine.gaze((from.current - e.clientX) * GAZE)
        from.current = e.clientX
      }}
      onPointerUp={drop} onPointerCancel={drop}
    />
  )
}

/** 用手指玩的時候，滑行畫面底下的那一層按鈕。 */
export function Touch({ engine, state: { ride, gate, players } }: { engine: Engine; state: GameState }) {
  if (ride?.ascent) return <Scenery engine={engine} />
  // 在飯店裡上下是往前走、往後走，不寫加速和煞車
  if (ride?.lobby) return <Pads engine={engine} />
  const { lesson } = ride ?? {}
  return (
    <Pads
      engine={engine} up={gate || ride?.board ? '蹲低' : '加速'} down="煞車"
      power={gate ? gate.tuck : ride ? ride.boost : players[0]?.boost} teach={lesson && !lesson.praised ? lesson.step : undefined}
    />
  )
}

/** 左上角的暫停。 */
export const PauseButton = ({ engine }: { engine: Engine }) => <button className="pause-button" aria-label="暫停" tabIndex={-1} {...tapped(engine.pause)}><i /><i /></button>
