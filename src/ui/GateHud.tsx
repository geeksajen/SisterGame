import { useEffect, useRef } from 'react'
import type { Engine } from '../game/engine'
import { MISS_PENALTY, SKID } from '../game/gate-ride'
import type { GateState } from '../game/gate-rider'
import { stopwatch } from './format'
import { Toasts } from './Hud'
import { Gauge } from './Instruments'

/** 抓地力表的兩端代表用掉幾成；紅線在 1 */
const FULL = 1.2

/** 抓地力用掉多少：往左或往右壓得愈深愈長，過了紅線就會打滑。反應要快，所以每一幀直接改樣式，不經過 React。 */
function Grip({ engine }: { engine: Engine }) {
  const card = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let id = 0
    const follow = () => {
      const ride = engine.gateRide, el = card.current
      if (ride && el) {
        const free = ride.airborne || ride.crash > 0
        el.style.setProperty('--load', free ? '0' : (Math.min(1, ride.load / FULL) * Math.sign(ride.edge)).toFixed(3))
        el.classList.toggle('slipping', !free && Math.abs(ride.slip) > SKID)
      }
      id = requestAnimationFrame(follow)
    }
    follow()
    return () => cancelAnimationFrame(id)
  }, [engine])
  return (
    <div className="panel-dark grip" ref={card} style={{ '--limit': 1 / FULL } as React.CSSProperties} aria-hidden="true">
      <p><span>抓地力</span><b>打滑！</b></p>
      <div><i /></div>
    </div>
  )
}

/** 競速滑行中。coach 是第一次用這塊雪板，出發時提醒怎麼操作。 */
export function GateHud({ engine, gate, coach }: { engine: Engine; gate: GateState; coach: boolean }) {
  const { beats, time, behind, missed, finished } = gate
  const gap = behind === null ? null : Math.round(behind * 100) / 100
  return (
    <div className="hud ride race">
      <div className="flash" key={`cut${gate.cut}`} />
      <div className="card timer count">
        <span>旗門</span><b>{gate.passed}<small>／{gate.total}</small></b>
        {missed > 0 && <em className="slower">漏 {missed} 門，加 {missed * MISS_PENALTY} 秒</em>}
      </div>
      <div className="card timer">
        <span>時間</span><b>{stopwatch(time)}</b>
        {gap !== null && <em className={gap > 0 ? 'slower' : 'faster'} key={gate.passed}>{gap > 0 ? `慢 ${gap.toFixed(2)}` : `快 ${(-gap).toFixed(2)}`} 秒</em>}
      </div>
      <Gauge ride={{ speed: gate.speed, topSpeed: gate.topSpeed, boost: gate.tuck, boosting: gate.tuck > 0.6 }} pro label="蹲低 ↑" />
      {!finished && <Grip engine={engine} />}
      <div className="again"><kbd>R</kbd> 重新出發</div>
      <Toasts toasts={gate.toasts} />
      {beats > 0 ? <div className="shout number" key={`beat${beats}`}>{beats}</div>
        : finished ? <div className="shout arrived">抵達終點！</div>
          : time < 0.8 && <div className="shout launch">出發！</div>}
      {gate.hint ? <div className="card tip">{gate.hint === 'stuck' ? '卡住了嗎？' : '離賽道有點遠了，'}按 <kbd>R</kbd> 重新出發</div>
        : coach && !finished && gate.passed < 3 && (
          <div className="card coach">
            <span>按住 <kbd>←</kbd> <kbd>→</kbd> 壓刃轉彎</span>
            <span>快到紅線就放開</span>
            <span>直線按 <kbd>↑</kbd> 蹲低更快</span>
          </div>
        )}
    </div>
  )
}
