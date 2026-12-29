import type { Engine } from '../game/engine'
import type { SaveData } from '../game/save'
import { Controls } from './Controls'
import { number } from './format'
import { Hoop, Icon } from './icons'
import { Back, Bank, Card } from './pit'
import { useCard, usePit } from './use-pit'

const WAYS = [
  { mode: 'solo', name: '1 人送貨', icon: 'person', go: '出發送貨', goal: '穿過金色投遞圈送貨', warn: '別被後面的雪牆追上' },
  { mode: 'duo', name: '2 人比賽', icon: 'friends', go: '開始比賽', goal: '先滑到 2000 公尺的人贏', warn: '左右各一個畫面，別被雪崩埋住' },
] as const

/** 雪崩山路的入口：雪崩就在背後。兩個人比賽要用鍵盤，用手指玩時不列出來。 */
export function Road({ engine, save }: { engine: Engine; save: SaveData }) {
  const way = WAYS.find((w) => w.mode === save.mode) ?? WAYS[0], { touch } = engine, record = way.mode === 'solo' && save.best > 0
  const { card, setCard, toggle, close } = useCard<'how'>(), root = usePit(engine, `${way.mode} ${record}`)
  return (
    <main className="map pit" ref={root}>
      <h1>雪崩山路</h1>
      <Back engine={engine} />
      <div className="pit-tools">
        <button className="round" aria-label="怎麼玩" title="怎麼玩" aria-expanded={card === 'how'} onClick={() => toggle('how')}><Icon name="info" size={30} /></button>
      </div>
      {!touch && (
        <fieldset className="courses ways">
          <legend>玩法</legend>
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
            <div><dt>最高分</dt><dd>{number(save.best)}</dd></div>
            <div><dt>最遠</dt><dd>{number(save.bestDistance)}<small>公尺</small></dd></div>
          </dl>
        ) : <p className="brief">{way.mode === 'solo' ? <Hoop /> : <Icon name="flag" size={44} />}<span>{way.goal}<small>{way.warn}</small></span></p>}
        <Bank>
          <div className="start"><button className="primary" autoFocus onClick={engine.start}>{way.go}</button></div>
        </Bank>
      </div>
      {card && (
        <Card name="about-road" label="怎麼玩" onClose={close}>
          <h2>{way.goal}<small>{way.warn}</small></h2>
          <Controls jumpMode={save.jumpMode} mode={way.mode} handling="easy" board={save.board} grip={engine.grip} />
        </Card>
      )}
    </main>
  )
}
