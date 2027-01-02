import { useEffect, useRef, type CSSProperties } from 'react'
import { ALARM, SKID } from '../game/carve-ride'
import type { FreeRide } from '../game/freeride'
import type { Engine } from '../game/engine'
import { clock, number } from './format'
import { Icon } from './icons'
import type { RideState } from '../game/mountain-rider'
import { KEPT, Turns } from '../game/turns'
import { say } from '../text'
import { Rich } from './Rich'

/** 手機直拿的專業儀表。競速的弧是抓地力，下面是每一彎的品質；放鬆的弧是加速能量，兩側是坡度和剩餘落差。直接寫在人下面的雪地上，沒有底板。反應要快，所以每一幀直接改，不經過 React。 */

/** 弧的兩端是抓地力用掉幾成；紅線在 1 */
const FULL = 1.2
/** 弧的半徑，以及左右各彎多少度 */
const R = 172, WIDE = 50, TOP = 16
const at = (part: number, r = R) => {
  const a = (part * WIDE * Math.PI) / 180
  return `${(150 + r * Math.sin(a)).toFixed(1)} ${(TOP + R - r * Math.cos(a)).toFixed(1)}`
}
const arc = (from: number, to: number) => `M${at(from)}A${R} ${R} 0 0 ${to > from ? 1 : 0} ${at(to)}`
const RED = 1 / FULL
const GRADES = { clean: say.instruments.clean, fair: say.instruments.fair, skid: say.instruments.skid }

/** plain 是「簡單」，只有時速和加速能量。 */
export function Dial({ engine, ride, race = false, plain = false }: { engine: Engine; ride: Pick<RideState, 'slope' | 'drop'>; race?: boolean; plain?: boolean }) {
  const root = useRef<HTMLDivElement>(null), road = useRef(ride)
  useEffect(() => { road.current = ride }, [ride])
  useEffect(() => {
    const el = root.current!, find = <T extends Element>(name: string) => el.querySelector<T>(`[data-is=${name}]`)!
    const left = find('left'), right = find('right'), speed = find('speed'), one = find('one'), oneName = find('one-name'), two = find('two'), twoName = find('two-name'), verdict = el.querySelector<HTMLElement>('[data-is=verdict]')
    const bars = [...el.querySelectorAll<HTMLElement>('.turns i')]
    const write = (node: Element, text: string) => { if (node.textContent !== text) node.textContent = text }
    let id = 0, sim: FreeRide | null = engine.gateRide ?? engine.freeRide, turns = new Turns(), time = sim?.time ?? 0, seen = 0, text = 0
    const follow = () => {
      id = requestAnimationFrame(follow)
      const ride = engine.gateRide ?? engine.freeRide, carve = race ? engine.carver : null
      if (!ride) return
      if (ride !== sim || ride.time < time) { sim = ride; turns = new Turns(); time = ride.time; seen = -1 }
      const dt = Math.min(0.1, ride.time - time)
      time = ride.time
      if (dt > 0 && carve) turns.update(dt, carve)
      const free = ride.airborne || ride.crash > 0, load = free || !carve ? 0 : Math.min(1, carve.load / FULL), slipping = !free && !!carve && Math.abs(carve.slip) > SKID
      if (carve) {
        left.setAttribute('stroke-dasharray', `${carve.edge < 0 ? load : 0} 2`)
        right.setAttribute('stroke-dasharray', `${carve.edge > 0 ? load : 0} 2`)
      } else right.setAttribute('stroke-dasharray', `${ride.boost} 2`)
      el.classList.toggle('slipping', slipping || (!free && !!carve && carve.wobble > ALARM))
      // 正在打滑時先說這件事，上一彎的成績等一下再寫回來
      if (slipping && verdict) { write(verdict, say.instruments.skidding); verdict.className = 'skid'; seen = -1 }
      // 數字一秒換十次左右，太快會看不清楚
      if ((text += dt) > 0.09) {
        text = 0
        write(speed, String(Math.round(ride.speed * 3.6)))
        const up = ride.airborne && ride.airTime > 0.25
        write(one, up ? Math.max(0, ride.y - ride.resort.heightAt(ride.x, ride.z)).toFixed(1) : carve ? `${Math.round(turns.angle)}°` : `${Math.abs(road.current.slope)}°`)
        write(oneName, up ? say.instruments.airHeight : carve ? say.instruments.edge : road.current.slope < 0 ? say.instruments.uphill : say.instruments.slope)
        write(two, up ? ride.airTime.toFixed(1) : carve ? turns.g.toFixed(1) : String(road.current.drop))
        write(twoName, up ? say.instruments.airSeconds : carve ? say.instruments.force : say.instruments.metersLeft)
      }
      if (!verdict || slipping || turns.count === seen) return
      seen = turns.count
      bars.forEach((bar, i) => {
        const turn = turns.last[i]
        bar.className = turn?.grade ?? ''
        bar.style.setProperty('--tall', turn ? String(Math.min(1, turn.angle / 70)) : '0')
      })
      const turn = turns.last.at(-1)
      write(verdict, turn ? `${Math.round(turn.angle)}° ${GRADES[turn.grade]}` : '')
      verdict.className = turn?.grade ?? ''
      verdict.getAnimations().forEach((a) => a.cancel())
      if (turn) verdict.animate([{ scale: 1.35 }, { scale: 1 }], { duration: 180, easing: 'ease-out' })
    }
    follow()
    return () => cancelAnimationFrame(id)
  }, [engine, race])
  return (
    <div className={race ? 'dial' : plain ? 'dial easy plain' : 'dial easy'} ref={root} aria-hidden="true">
      <svg viewBox="0 0 300 136">
        <path d={arc(-1, 1)} className="rim" />
        {race ? <>
          <path d={arc(-RED, RED)} className="safe" />
          <path d={arc(-1, -RED)} className="red" /><path d={arc(RED, 1)} className="red" />
        </> : <path d={arc(-1, 1)} className="safe" />}
        <path d={arc(0, -1)} className="now" pathLength="1" data-is="left" strokeDasharray="0 2" />
        <path d={race ? arc(0, 1) : arc(-1, 1)} className="now" pathLength="1" data-is="right" strokeDasharray="0 2" />
        {race && <path d={`M${at(0, R + 9)}L${at(0, R - 9)}`} className="mid" />}
        <text x="150" y="84" className="speed-now" data-is="speed">0</text><text x="150" y="104" className="name">{say.instruments.perHour}</text>
        <text x="50" y="112" className="side" data-is="one">0°</text><text x="50" y="130" className="name" data-is="one-name">{say.instruments.edge}</text>
        <text x="250" y="112" className="side" data-is="two">1.0</text><text x="250" y="130" className="name" data-is="two-name">{say.instruments.force}</text>
      </svg>
      {race && <div className="turns" style={{ '--n': KEPT } as CSSProperties}>
        <span><Rich text={ride.slope < 0 ? say.instruments.uphillNow : say.instruments.slopeNow} with={{ degrees: `${Math.abs(ride.slope)}°` }} /></span>
        <div><p data-is="verdict" /><div>{Array.from({ length: KEPT }, (_, i) => <i key={i} />)}</div></div>
        <span><Rich text={say.instruments.leftNow} with={{ drop: ride.drop }} /></span>
      </div>}
    </div>
  )
}

/** 現在的海拔，小小的放在儀表的左上，和右上的時間對稱。 */
export const Altitude = ({ altitude }: { altitude: number }) => (
  <div className="altitude" role="img" aria-label={say.instruments.altitudeOf(altitude)}><Icon name="mountain" size={15} />{number(altitude)}</div>
)
/** 滑了多久，小小的放在儀表的右上。note 是和最佳紀錄（或朋友）差多少，只有要比的時候才有。 */
export const Watch = ({ elapsed, note }: { elapsed: number; note: { text: string; tone: string } | null }) => (
  <div className="watch" aria-label={`${say.ride.time} ${clock(elapsed)}`}><span><Icon name="watch" size={15} />{clock(elapsed)}</span>{note && <em className={note.tone}>{note.text}</em>}</div>
)

/** 剛才落地怎麼樣 */
const REMARKS = { sweet: say.instruments.sweet, plain: '', crooked: say.instruments.crooked, flat: say.instruments.flat }

/** 在空中轉了幾度；落地後寫落得好不好。寫在人的旁邊，不擋住動作；每一幀直接改。兩人比賽時 player 是第幾位。 */
export function Angle({ engine, player = 0 }: { engine: Engine; player?: number }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let id = 0
    const show = () => {
      id = requestAnimationFrame(show)
      const sim = engine.skaterOf(player), turned = sim.airborne ? Math.round(Math.abs((sim.spin * 180) / Math.PI) / 5) * 5 : 0, el = ref.current!
      const word = turned >= 10 ? `${turned}°` : sim.airborne || !sim.remark ? '' : REMARKS[sim.remark]
      el.style.opacity = word ? '1' : '0'
      if (!word) return
      el.classList.toggle('word', turned < 10)
      el.classList.toggle('bad', turned < 10 && sim.remark !== 'sweet')
      el.textContent = word
    }
    show()
    return () => cancelAnimationFrame(id)
  }, [engine, player])
  return <div className="angle" ref={ref} aria-hidden="true" />
}
