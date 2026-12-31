import type { Banter } from '../game/banter'
import type { DuelScene, Engine } from '../game/engine'
import type { GateState } from '../game/gate-rider'
import { stopwatch } from './format'
import { BanterBubbles, DuelLine, Passing } from './Duel'
import { GhostTag, Toasts } from './Hud'
import { Angle, Dial } from './Dial'
import { Coach, Gauge, Grip, Speed } from './Instruments'
import { Streak } from './Streak'
import { tapped } from './taps'
import { say } from '../text'
import { Rich } from './Rich'

/** 競速滑行中。pro 是直拿單手滑時換成專業儀表；coach 是第一次用這塊雪板，出發時提醒怎麼操作；rival 是正在比的朋友叫什麼；room 有值是兩個人正在對戰；banter 是剛剛有人超車。 */
export function GateHud({ engine, gate, pro, coach, rival, room, banter }: { engine: Engine; gate: GateState; pro: boolean; coach: boolean; rival: string | null; room: Extract<DuelScene, { phase: 'room' }> | null; banter: Banter | null }) {
  const { beats, time, behind, missed, finished } = gate
  const gap = behind === null ? null : Math.round(behind * 100) / 100, { touch } = engine, lost = gate.hint === 'stuck' ? say.gateHud.stuck : say.gateHud.far
  const back = room ? say.gateHud.toCourse : say.gateHud.restart, waiting = room && engine.gateRide!.waiting
  return (
    <div className="hud ride race">
      <Streak engine={engine} />
      <GhostTag engine={engine} />
      <div className="flash" key={`cut${gate.cut}`} />
      <div className="card timer count">
        <span>{say.gateHud.gates}</span><b>{gate.passed}<small>{say.common.slash}{gate.total}</small></b>
        {missed > 0 && <em className="slower">MISS {missed}</em>}
      </div>
      <div className="card timer">
        <span>{say.gateHud.time}</span><b>{stopwatch(time)}</b>
        {gap !== null && <em className={gap > 0 ? 'slower' : 'faster'} key={gate.passed}>{rival && !room && <Rich text={say.gateHud.versus} with={{ name: <span className="who">{rival}</span> }} />}{gap > 0 ? say.gateHud.slower(gap.toFixed(2)) : say.gateHud.faster((-gap).toFixed(2))}</em>}
      </div>
      {touch ? <Speed speed={gate.speed} /> : <Gauge ride={{ speed: gate.speed, topSpeed: gate.topSpeed, boost: gate.tuck, boosting: gate.tuck > 0.6 }} pro label={say.gateHud.tuck} />}
      {!finished && <Grip engine={engine} />}
      {pro && touch && !finished && <Dial engine={engine} ride={gate} race />}
      <Angle engine={engine} />
      {room && <DuelLine engine={engine} room={room} passed={gate.passed} total={gate.total} finished={finished} />}
      {!touch && !room && <div className="again"><kbd>R</kbd> {say.gateHud.restart}</div>}
      <Toasts toasts={gate.toasts} />
      {waiting ? <div className="shout launch">{say.gateHud.ready}</div> : beats > 0 ? <div className="shout number" key={`beat${beats}`}>{beats}</div>
        : finished ? <div className="shout arrived">{say.gateHud.arrived}</div>
          : time < 0.8 && <div className="shout launch">{say.gateHud.go}</div>}
      {gate.hint ? (touch ? <button className="card tip board back" {...tapped(room ? engine.unstick : engine.launch)}>{lost}{back}</button> : <div className="card tip">{lost}<Rich text={say.gateHud.press} with={{ way: back }} /></div>)
        : coach && !finished && gate.passed < 3 && <Coach ride={engine.carver!} thumb={engine.grip === 'thumb'} />}
      {!room && rival && banter && !finished && <Passing banter={banter} name={rival} />}
      {banter && !finished && <BanterBubbles key={banter.gate} engine={engine} banter={banter} />}
    </div>
  )
}
