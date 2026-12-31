import { useEffect, useRef, type CSSProperties } from 'react'
import { ALARM, SKID, type CarveRide } from '../game/carve-ride'
import type { Engine } from '../game/engine'
import type { RideState } from '../game/mountain-rider'
import { AHEAD_STEP } from '../game/resort'
import { NAMES, placeNames } from './ahead-names'
import { number } from './format'
import { GUIDE } from './guide'
import { say } from '../text'
import { Rich } from './Rich'

/** 滑行畫面上的儀表。外圈是固定的圖形，數字一更新就由 CSS 補間，看起來才順。 */

const MAX_SPEED = 180
/** 坡度分三級：初級滑道大多在 15 度以下，超過 25 度的多半是高級 */
const STEEP = [
  { name: say.instruments.gentle, from: -90, color: '#ffe9b0' },
  { name: say.instruments.middle, from: 15, color: '#ffb93b' },
  { name: say.instruments.steep, from: 25, color: '#ff6a2b' },
]
const steepness = (degrees: number) => STEEP.findLast((s) => degrees >= s.from)!

const polar = (r: number, degrees: number) => {
  const a = (degrees * Math.PI) / 180
  return `${(r * Math.cos(a)).toFixed(1)} ${(r * Math.sin(a)).toFixed(1)}`
}
const arc = (r: number, from: number, to: number) => `M${polar(r, from)}A${r} ${r} 0 ${Math.abs(to - from) > 180 ? 1 : 0} ${to > from ? 1 : 0} ${polar(r, to)}`
const dial = (speed: number) => 135 + 270 * Math.min(1, speed / MAX_SPEED)
const SPEED_ARC = arc(108, 135, 405), BOOST_ARC = arc(108, 123, 57)
const TICKS = [0, 30, 60, 90, 120, 150, 180]
const fill = (part: number): CSSProperties => ({ strokeDasharray: `${part} 2` })

/** 時速表。下面缺口的黃色是加速能量（競速時是蹲多低），白色刻度是這一趟的最高時速。 */
export function Gauge({ ride, pro, label = say.instruments.boost }: { ride: Pick<RideState, 'speed' | 'topSpeed' | 'boost' | 'boosting'>; pro: boolean; label?: string }) {
  const { speed, topSpeed } = ride
  return (
    <svg className={`gauge ${pro ? 'dark' : ''} ${ride.boosting ? 'boosting' : ''}`} viewBox="-125 -125 250 250" role="img" aria-label={say.instruments.speed(speed)}>
      <circle r="122" className="face" />
      <path d={SPEED_ARC} className="ring back" />
      <path d={SPEED_ARC} className="ring now" pathLength="1" style={fill(Math.min(1, speed / MAX_SPEED))} />
      {pro && topSpeed > 0 && <path d={`M${polar(118, dial(topSpeed))}L${polar(97, dial(topSpeed))}`} className="tick top" />}
      {TICKS.map((v) => <path key={v} d={`M${polar(97, dial(v))}L${polar(92, dial(v))}`} className="tick" />)}
      {pro && TICKS.filter((v) => v % 60 === 0).map((v) => {
        const [x, y] = polar(76, dial(v)).split(' ')
        return <text key={v} x={x} y={Number(y) + 5} className="scale">{v}</text>
      })}
      <text y="16" className="big">{speed}</text>
      <text y="42" className="unit">{say.instruments.perHour}</text>
      <path d={BOOST_ARC} className="ring back" />
      <path d={BOOST_ARC} className="ring energy" pathLength="1" style={fill(ride.boost)} />
      <text y="88" className="unit">{label}</text>
    </svg>
  )
}

/** 用手指玩時的時速，和暫停、時間排成一列。 */
export const Speed = ({ speed }: { speed: number }) => <div className="card speed"><b>{speed}</b>{say.instruments.perHour}</div>

/** 抓地力表的兩端代表用掉幾成；紅線在 1 */
const FULL = 1.2

/** 抓地力用掉多少：往左或往右壓得愈深愈長，過了紅線就會打滑；單板會標出哪一邊是前刃、哪一邊是後刃。反應要快，所以每一幀直接改樣式，不經過 React。 */
export function Grip({ engine }: { engine: Engine }) {
  const card = useRef<HTMLDivElement>(null), word = useRef<HTMLElement>(null), toe = engine.carver?.toe ?? 0
  useEffect(() => {
    let id = 0
    const follow = () => {
      const ride = engine.carver, el = card.current
      if (ride && el) {
        const free = ride.airborne || ride.crash > 0
        el.style.setProperty('--load', free ? '0' : (Math.min(1, ride.load / FULL) * Math.sign(ride.edge)).toFixed(3))
        el.classList.toggle('slipping', !free && Math.abs(ride.slip) > SKID)
        const alarm = !free && ride.wobble > ALARM
        el.classList.toggle('falling', alarm)
        if (word.current) word.current.textContent = alarm ? say.instruments.letGo : say.instruments.skidding
      }
      id = requestAnimationFrame(follow)
    }
    follow()
    return () => cancelAnimationFrame(id)
  }, [engine])
  return (
    <div className={`panel-dark grip ${toe ? 'solo' : ''}`} ref={card} style={{ '--limit': 1 / FULL } as CSSProperties} aria-hidden="true">
      <p>
        {toe !== 0 && <em>{toe > 0 ? say.instruments.heel : say.instruments.toe}</em>}
        <span>{say.common.grip}</span><b ref={word}>{say.instruments.skidding}</b>
        {toe !== 0 && <em>{toe > 0 ? say.instruments.toe : say.instruments.heel}</em>}
      </p>
      <div><i /></div>
    </div>
  )
}

/** 第一次用這塊雪板時，提醒怎麼按、怎麼滑。thumb 是單手滑。 */
export const Coach = ({ ride: { board, toe }, thumb }: { ride: CarveRide; thumb: boolean }) => (
  <div className="card coach">
    <span>{thumb ? say.instruments.thumbTurn : <Rich text={say.instruments.keysTurn} />}</span>
    <span>{say.instruments.redLine}</span>
    {toe !== 0 && <span>{toe > 0 ? say.instruments.heelLeft : say.instruments.heelRight}</span>}
    <span>{thumb ? say.instruments.thumbTuck : <Rich text={say.instruments.keysTuck} />}</span>
    <small>{say.instruments.advice(board.name, GUIDE[board.id].skill)}</small>
  </div>
)

/** 腳下的坡度。右邊是前進方向，所以上坡時線往右上走。 */
export function Slope({ degrees }: { degrees: number }) {
  const W = 118, H = 82, rise = Math.min(H, Math.tan((Math.min(80, Math.abs(degrees)) * Math.PI) / 180) * W)
  const [left, right] = degrees < 0 ? [0, -rise] : [-rise, 0]
  const { name, color } = steepness(degrees)
  return (
    <div className="panel-dark slope">
      <svg viewBox="-6 -84 132 92" aria-hidden="true">
        <path d={`M0 ${left}L${W} ${right}V0H0Z`} fill={color} />
        <path d={`M0 ${left}L${W} ${right}`} className="line" />
      </svg>
      <p><b>{Math.abs(degrees)}°</b>{degrees < 0 ? say.instruments.uphill : say.instruments.slopeOf(name)}</p>
    </div>
  )
}

/** 海拔尺，像飛機的高度表：中間是現在的海拔，刻度跟著捲動。 */
export function Tape({ altitude, drop }: { altitude: number; drop: number }) {
  const first = Math.ceil((altitude - 100) / 10) * 10
  return (
    <svg className="tape" viewBox="0 -252 150 504" role="img" aria-label={say.instruments.altitudeLeft(altitude, drop)}>
      <rect y="-250" width="124" height="500" rx="18" />
      <text x="62" y="-224" className="cap">{say.instruments.altitude}</text>
      {Array.from({ length: 21 }, (_, i) => first + i * 10).filter((a) => a <= altitude + 100).map((a) => {
        const y = (altitude - a) * 2, major = a % 50 === 0
        return (
          <g key={a}>
            <path d={`M0 ${y}h${major ? 22 : 12}`} strokeWidth={major ? 3 : 2} />
            {major && Math.abs(y) > 34 && <text x="32" y={y + 6} className="mark">{number(a)}</text>}
          </g>
        )
      })}
      <path d="M8 0l16 -26h118q8 0 8 8v36q0 8 -8 8h-118z" className="flag" />
      <text x="86" y="10" className="now">{number(altitude)}</text>
      <text x="62" y="236" className="cap">{say.instruments.left(drop)}</text>
    </svg>
  )
}

/** 前方的坡度剖面：左邊是腳下，愈往右愈遠，白線是岔路。 */
export function Ahead({ ahead }: { ahead: RideState['ahead'] }) {
  const W = 560, H = 58, { heights, junctions } = ahead
  if (heights.length < 4) return null
  const degrees = heights.slice(1).map((h, i) => (Math.atan((heights[i] - h) / AHEAD_STEP) * 180) / Math.PI)
  // 前後各看兩格取平均，小起伏才不會讓顏色閃來閃去
  const smooth = degrees.map((_, i) => {
    const near = degrees.slice(Math.max(0, i - 2), i + 3)
    return near.reduce((a, b) => a + b) / near.length
  })
  const high = Math.max(...heights), low = Math.min(...heights), full = 500 / AHEAD_STEP
  // 高低差很小時不要硬拉開，平地才看得出是平的
  const range = Math.max(60, high - low)
  const x = (i: number) => (i / full) * W, y = (h: number) => 6 + ((high - h) / range) * (H - 18)
  const pieces: { color: string; from: number; to: number }[] = []
  smooth.forEach((d, i) => {
    const { color } = steepness(d), last = pieces.at(-1)
    if (last?.color === color) last.to = i + 1
    else pieces.push({ color, from: i, to: i + 1 })
  })
  const posts = junctions.filter((j) => j.far < 500).map((j) => ({ at: (j.far / 500) * W, name: j.run?.name ?? say.common.finish }))
  const places = placeNames(posts, W)
  const top = Math.max(...smooth), where = smooth.indexOf(top) * AHEAD_STEP
  return (
    <div className="panel-dark ahead">
      <p>
        <span>{say.instruments.ahead((heights.length - 1) * AHEAD_STEP)}</span>
        <span className="scale">{STEEP.map((s) => <span key={s.name}><i style={{ background: s.color }} />{s.name}</span>)}</span>
        <span>{say.instruments.steepest(Math.max(0, Math.round(top)), where)}</span>
      </p>
      <svg viewBox={`0 ${-22 - NAMES.row} ${W} ${H + 24 + NAMES.row}`} aria-hidden="true">
        {pieces.map((p) => (
          <path key={p.from} fill={p.color} d={`M${x(p.from)} ${H}${heights.slice(p.from, p.to + 1).map((h, i) => `L${x(p.from + i).toFixed(1)} ${y(h).toFixed(1)}`).join('')}V${H}Z`} />
        ))}
        {posts.map(({ at, name }, i) => {
          const { side, row } = places[i], y = -10 - row * NAMES.row
          return (
            <g key={name} transform={`translate(${at.toFixed(1)} 0)`}>
              <path d={`M0 ${H}V${y}`} className="post" /><circle cy={y} r={NAMES.dot} />
              {side !== 0 && <text x={side * NAMES.gap} y={y + 6} textAnchor={side < 0 ? 'end' : 'start'}>{name}</text>}
            </g>
          )
        })}
        <path d={`M0 -12v${H + 12}`} className="me" />
      </svg>
    </div>
  )
}
