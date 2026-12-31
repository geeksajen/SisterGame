import type { Engine } from '../game/engine'
import { Credits } from './About'
import { SPORTS } from './format'
import { Bank, SportMark } from './pit'
import { say } from '../text'

/** 還沒選過板子的人從朋友分享的雪道進來：兩個人站在入口，按雙板或單板就直接滑出去。選過的人不會看到。name 是誰分享的。 */
export const FirstSport = ({ engine, name }: { engine: Engine; name: string }) => (
  <main className="map pit first-sport">
    <h1>{say.sport.invited(name)}</h1>
    <div className="ask">
      <p>{say.sport.invited(name)}<span>{engine.freeRide!.safe.run.name}</span></p>
      <h2>{say.sport.which}</h2>
    </div>
    <div className="pit-foot">
      <Bank>
        <div className="start">
          {SPORTS.map(([id, label]) => <button key={id} className="primary" onClick={() => engine.startWith(id)}><SportMark sport={id} />{label}</button>)}
        </div>
        <Credits />
      </Bank>
    </div>
  </main>
)
