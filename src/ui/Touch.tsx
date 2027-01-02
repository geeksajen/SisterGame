import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import type { Engine, GameState } from '../game/engine'
import type { Arriving } from '../game/glide-in'
import type { LessonStep } from '../game/lesson'
import type { Action } from '../game/rider'
import { Fingers, Thumb, type Pad, type Spot, type Target } from '../game/touch'
import { DrawnEdges } from './Edges'
import { DrawnSign, Frost } from './ShareRun'
import { SLOP, still, tapped } from './taps'
import { say } from '../text'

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
      {pad('up', 'right', '↑', up)}{pad('jump', 'right', say.common.jumpKey)}{pad('down', 'right', '↓', down)}
    </div>
  )
}

/** 單手滑時，點了哪個按鈕做什麼 */
const TAPS: Record<Exclude<Target, 'share'>, (engine: Engine) => void> = { pause: (e) => e.pause(), map: (e) => e.toggleAtlas(), home: (e) => e.toMenu(), gear: (e) => e.adjust() }

/** 這麼久沒碰螢幕，才提醒怎麼操作（毫秒） */
const IDLE = 4000
/** 這次打開遊戲以後，滑雪和走路各自碰過螢幕了沒；碰過就不再提醒 */
const tried = { ski: false, walk: false }

/**
 * 單手滑：整個畫面都能按。圓圈只在教學時出現（guide）：平常在下面，按住時移到手指底下。
 * 之後靠手感，畫面上只留加速能量；一直沒碰螢幕才提醒一次怎麼操作。walking 是在飯店裡，remind 是可以提醒。
 */
function OneHand({ engine, up, down, power, teach, guide = false, remind = false, walking = false, sign = false, arriving = null, edged = false }: {
  /** 雪場的左上角有首頁、右上角有設定；競速和雪崩山路沒有 */
  edged?: boolean
  /** 剛從朋友分享的連結滑進來 */
  arriving?: Arriving | null
  /** 分享的路牌出現了 */
  sign?: boolean
  engine: Engine; up?: string; down?: string; power?: number; teach?: LessonStep; guide?: boolean; remind?: boolean; walking?: boolean
}) {
  const [idle, setIdle] = useState(false), place = walking ? 'walk' : 'ski'
  const layer = useRef<HTMLDivElement>(null), ring = useRef<HTMLDivElement>(null), rest = useRef<HTMLDivElement>(null), board = useRef<HTMLDivElement>(null), home = useRef<HTMLDivElement>(null), gear = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = layer.current!, circle = ring.current!, knob = circle.querySelector<HTMLElement>('.knob')!
    const arrows = [...circle.querySelectorAll<HTMLElement>('[data-action]')]
    const thumb = new Thumb(engine.press, engine.lift, walking), free = still(el)
    let sending = false
    const wait = setTimeout(() => setIdle(!tried[place]), IDLE)
    const on = (type: 'pointerdown' | 'pointermove' | 'pointerup' | 'pointercancel', act: (e: globalThis.PointerEvent) => void) => el.addEventListener(type, act)
    const spotOf = ({ clientX: x, clientY: y }: globalThis.PointerEvent): Spot => {
      const { left, top, width, height } = rest.current!.getBoundingClientRect(), box = board.current?.getBoundingClientRect()
      // 暫停鍵還沒出現，那裡只能轉彎
      if (engine.getState().arriving?.shown === 0) return 'open'
      if (box && x > box.left && x < box.right && y > box.top - SLOP && y < box.bottom + SLOP) return 'share'
      const at = [['home', home.current], ['gear', gear.current]] as const
      for (const [name, button] of at) {
        const box = button?.getBoundingClientRect()
        if (box && x > box.left - SLOP && x < box.right + SLOP && y > box.top - SLOP && y < box.bottom + SLOP) return name
      }
      // 小地圖在另一個角落，和暫停鍵一樣只在點一下時才算
      const map = (engine.getState().arriving?.shown ?? 5) > 3 && document.querySelector('.ride > .minimap')
      // 角落的「放大」圓鈕超出地圖一點，按在上面也算
      const on = (el: Element) => {
        const box = el.getBoundingClientRect()
        return Math.hypot(x - box.left - box.width / 2, y - box.top - box.height / 2) < box.width / 2 + SLOP / 2
      }
      if (map && [map, ...map.querySelectorAll(':scope > i')].some(on)) return 'map'
      return Math.hypot(x - left - width / 2, y - top - height / 2) < width / 2 + SLOP ? 'pause' : 'open'
    }
    on('pointerdown', (e) => {
      el.setPointerCapture(e.pointerId)
      tried[place] = true
      clearTimeout(wait)
      setIdle(false)
      thumb.down(e.pointerId, e.clientX, e.clientY, e.timeStamp, spotOf(e))
    })
    on('pointermove', (e) => thumb.move(e.pointerId, e.clientX, e.clientY))
    on('pointerup', (e) => {
      const tap = thumb.up(e.pointerId, e.timeStamp)
      // 分享要等手指真的離開，見 send
      if (tap === 'share') sending = true
      else if (tap) TAPS[tap](engine)
    })
    on('pointercancel', (e) => thumb.cancel(e.pointerId, e.timeStamp))
    // 等手指真的放開才打開分享視窗，同一下才不會點到視窗裡的按鈕；滑鼠沒有 touchend
    const send = () => {
      if (sending) engine.inviteAlong()
      sending = false
    }
    el.addEventListener('touchend', send)
    el.addEventListener('mouseup', send)

    let id = 0, held: Thumb['held'] = null
    const show = () => {
      id = requestAnimationFrame(show)
      if (held !== thumb.held) {
        held = thumb.held
        rest.current!.toggleAttribute('data-held', held === 'pause')
        home.current?.toggleAttribute('data-held', held === 'home')
        gear.current?.toggleAttribute('data-held', held === 'gear')
        document.querySelector('.ride > .minimap')?.toggleAttribute('data-held', held === 'map')
      }
      thumb.tick(performance.now())
      engine.slide(walking ? null : thumb.slide)
      const { spot } = thumb
      circle.toggleAttribute('data-live', !!spot)
      circle.style.left = spot ? `${spot.cx}px` : ''
      circle.style.top = spot ? `${spot.cy}px` : ''
      knob.style.transform = spot ? `translate(${spot.x - spot.cx}px, ${spot.y - spot.cy}px)` : ''
      for (const a of arrows) a.toggleAttribute('data-on', engine.holding(a.dataset.action as Action))
    }
    show()
    return () => {
      cancelAnimationFrame(id)
      clearTimeout(wait)
      free()
      thumb.clear()
      engine.slide(null)
    }
  }, [engine, walking, place])

  const mark = (action: Action, sign: string, label?: string) => (
    <span className={`${action} ${teach && TEACH[teach].includes(action) ? 'teach' : ''}`} data-action={action}><b>{sign}</b>{label && <small>{label}</small>}</span>
  )
  return (
    <div className="pads field" ref={layer} aria-hidden="true">
      {power !== undefined && <i className="fuel" style={{ '--fill': power } as CSSProperties} />}
      {idle && remind && !guide && (
        <p className="nudge">{walking ? say.touch.walk : <>{say.touch.turn}<small>{say.touch.rest(up ?? '', down ?? '')}</small></>}</p>
      )}
      {arriving?.hint && <Finger />}
      {/* 只畫出來，不自己收手指：從這裡開始滑也要能轉彎，點一下才是暫停 */}
      <div className="pause-button" ref={rest}><i /><i />{engine.dotted && <Frost />}</div>
      {edged && <DrawnEdges home={home} gear={gear} />}
      {sign && <DrawnSign ref={board} />}
      <div className="halo" ref={ring} hidden={!guide}>
        {mark('up', '↑', up)}{mark('left', '←')}{mark('right', '→')}{mark('down', '↓', down)}
        <span className={`knob ${teach === 'jump' ? 'teach' : ''}`} data-action="jump"><small>{say.touch.tap}</small><b>{say.common.jumpKey}</b></span>
      </div>
    </div>
  )
}

/** 左右滑動的手指影子，不用文字教。 */
const Finger = () => <div className="finger"><i /><svg viewBox="0 0 48 60"><path d="M17 33V9a5 5 0 0 1 10 0v17l11 3c4 1 6 4 5 8l-3 13c-1 4-3 6-7 6H20c-3 0-5-1-7-4L5 40c-3-5 3-9 7-6z" /></svg></div>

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
export function Touch({ engine, state: { ride, gate, players, sign, arriving } }: { engine: Engine; state: GameState }) {
  if (ride?.ascent) return <Scenery engine={engine} />
  // 正在下車，全部自己動
  if (ride?.alighting) return null
  // 在飯店裡上下是往前走、往後走，不寫加速和煞車
  const thumb = engine.grip === 'thumb'
  if (ride?.lobby) return thumb ? <OneHand engine={engine} key="walk" walking remind edged /> : <Pads engine={engine} />
  const { lesson } = ride ?? {}, carving = !!gate, teach = lesson && !lesson.praised ? lesson.step : arriving?.hint ? 'turn' : undefined
  // 競速第一次滑時另外有說明，不用再提醒
  if (thumb) return (
    <OneHand
      engine={engine} key="ski" up={carving ? say.touch.tuck : say.touch.boost} down={say.touch.brake}
      power={carving ? undefined : ride ? ride.boost : players[0]?.boost} teach={teach} guide={!!lesson} remind={!carving && !arriving} sign={sign} arriving={arriving} edged={!!ride}
    />
  )
  return (
    <Pads
      engine={engine} up={carving ? say.touch.tuck : say.touch.boost} down={say.touch.brake}
      power={gate ? gate.tuck : ride ? ride.boost : players[0]?.boost} teach={teach}
    />
  )
}

/** 暫停。單手滑時由 OneHand 畫在左下角（或右下角），坐纜車和選雪道時才用這一個。 */
export const PauseButton = ({ engine }: { engine: Engine }) => <button className="pause-button" aria-label={say.touch.pause} tabIndex={-1} {...tapped(engine.pause)}><i /><i />{engine.dotted && <Frost />}</button>
