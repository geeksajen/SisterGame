import type { Challenge } from '../game/challenge'
import type { Engine } from '../game/engine'
import type { GateState } from '../game/gate-rider'
import { MISS_PENALTY } from '../game/gates'
import { stopwatch } from './format'
import { GhostTag, Toasts } from './Hud'
import { Coach, Gauge, Grip, Speed } from './Instruments'
import { tapped } from './taps'

/** 競速滑行中。coach 是第一次用這塊雪板，出發時提醒怎麼操作；rival 是正在比的朋友。 */
export function GateHud({ engine, gate, coach, rival }: { engine: Engine; gate: GateState; coach: boolean; rival: Challenge | null }) {
  const { beats, time, behind, missed, finished } = gate
  const gap = behind === null ? null : Math.round(behind * 100) / 100, { touch } = engine, lost = gate.hint === 'stuck' ? '卡住了嗎？' : '離賽道有點遠了，'
  return (
    <div className="hud ride race">
      <GhostTag engine={engine} />
      <div className="flash" key={`cut${gate.cut}`} />
      <div className="card timer count">
        <span>旗門</span><b>{gate.passed}<small>／{gate.total}</small></b>
        {missed > 0 && <em className="slower">漏 {missed} 門，加 {missed * MISS_PENALTY} 秒</em>}
      </div>
      <div className="card timer">
        <span>時間</span><b>{stopwatch(time)}</b>
        {gap !== null && <em className={gap > 0 ? 'slower' : 'faster'} key={gate.passed}>{rival && <>比<span className="who">{rival.name}</span></>}{gap > 0 ? `慢 ${gap.toFixed(2)}` : `快 ${(-gap).toFixed(2)}`} 秒</em>}
      </div>
      {touch ? <Speed speed={gate.speed} /> : <Gauge ride={{ speed: gate.speed, topSpeed: gate.topSpeed, boost: gate.tuck, boosting: gate.tuck > 0.6 }} pro label="蹲低 ↑" />}
      {!finished && <Grip engine={engine} />}
      {!touch && <div className="again"><kbd>R</kbd> 重新出發</div>}
      <Toasts toasts={gate.toasts} />
      {beats > 0 ? <div className="shout number" key={`beat${beats}`}>{beats}</div>
        : finished ? <div className="shout arrived">抵達終點！</div>
          : time < 0.8 && <div className="shout launch">出發！</div>}
      {gate.hint ? (touch ? <button className="card tip board back" {...tapped(engine.launch)}>{lost}重新出發</button> : <div className="card tip">{lost}按 <kbd>R</kbd> 重新出發</div>)
        : coach && !finished && gate.passed < 3 && <Coach ride={engine.carver!} falls thumb={engine.grip === 'thumb'} />}
    </div>
  )
}
