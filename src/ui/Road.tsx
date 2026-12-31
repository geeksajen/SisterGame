import type { Engine } from '../game/engine'
import type { SaveData } from '../game/save'
import { Controls } from './Controls'
import { number } from './format'
import { Hoop, Icon } from './icons'
import { Back, Bank, Card } from './pit'
import { useCard, usePit } from './use-pit'
import { say } from '../text'

const WAYS = [
  { mode: 'solo', name: say.road.solo, icon: 'person', go: say.road.soloGo, goal: say.road.soloGoal, warn: say.road.soloWarn },
  { mode: 'duo', name: say.road.duo, icon: 'friends', go: say.road.duoGo, goal: say.road.duoGoal, warn: say.road.duoWarn },
] as const

/** 雪崩山路的入口：雪崩就在背後。兩個人比賽要用鍵盤，用手指玩時不列出來。 */
export function Road({ engine, save }: { engine: Engine; save: SaveData }) {
  const way = WAYS.find((w) => w.mode === save.mode) ?? WAYS[0], { touch } = engine, record = way.mode === 'solo' && save.best > 0
  const { card, setCard, toggle, close } = useCard<'how'>(), root = usePit(engine, `${way.mode} ${record}`)
  return (
    <main className="map pit" ref={root}>
      <h1>{say.common.road}</h1>
      <Back engine={engine} />
      <div className="pit-tools">
        <button className="round" aria-label={say.road.how} title={say.road.how} aria-expanded={card === 'how'} onClick={() => toggle('how')}><Icon name="info" size={30} /></button>
      </div>
      {!touch && (
        <fieldset className="courses ways">
          <legend>{say.road.ways}</legend>
          {WAYS.map((w) => (
            <label key={w.mode}>
              <input type="radio" name="mode" checked={w === way} onChange={() => { setCard(null); engine.setMode(w.mode) }} />
              <Icon name={w.icon} size={44} />
              <b>{w.name}</b>
            </label>
          ))}
        </fieldset>
      )}
      <div className="pit-foot">
        {record ? (
          <dl className="which record">
            <div><dt>{say.road.best}</dt><dd>{number(save.best)}</dd></div>
            <div><dt>{say.road.farthest}</dt><dd>{number(save.bestDistance)}<small>{say.common.meters}</small></dd></div>
          </dl>
        ) : <p className="brief">{way.mode === 'solo' ? <Hoop /> : <Icon name="flag" size={44} />}<span>{way.goal}<small>{way.warn}</small></span></p>}
        <Bank>
          <div className="start"><button className="primary" autoFocus onClick={engine.start}>{way.go}</button></div>
        </Bank>
      </div>
      {card && (
        <Card name="about-road" label={say.road.how} onClose={close}>
          <h2>{way.goal}<small>{way.warn}</small></h2>
          <Controls jumpMode={save.jumpMode} mode={way.mode} board={save.board} grip={engine.grip} />
        </Card>
      )}
    </main>
  )
}
