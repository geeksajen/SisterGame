import type { Engine, Result } from '../game/engine'
import type { SaveData } from '../game/save'
import { Controls } from './Controls'

const number = (n: number) => n.toLocaleString('zh-TW')

export function PausePanel({ engine, muted }: { engine: Engine; muted: boolean }) {
  return (
    <div className="veil">
      <div className="panel" role="dialog" aria-label="暫停">
        <h2>暫停中</h2>
        <Controls />
        <div className="actions">
          <button className="primary" autoFocus onClick={engine.resume}>繼續滑</button>
          <button onClick={engine.toggleMute}>{muted ? '開啟聲音' : '關閉聲音'}</button>
          <button onClick={engine.toMenu}>結束這趟</button>
        </div>
      </div>
    </div>
  )
}

export function ResultPanel({ engine, result, save }: { engine: Engine; result: Result; save: SaveData }) {
  const rows: [string, string][] = [
    ['滑行距離', `${number(result.distance)} 公尺`],
    ['送達包裹', `${result.deliveries} 件`],
    ['最高連送', `×${result.bestCombo}`],
    ['空中特技', `${result.tricks} 圈`],
    ['撿到金幣', number(result.coins)],
  ]
  return (
    <div className="veil result">
      <div className="panel" role="dialog" aria-label="結算">
        <h2>{result.isBest ? '新紀錄！' : '被雪崩追上了'}</h2>
        <p className="total">{number(result.score)}</p>
        <p className="best">{result.isBest ? '這是你目前的最高得分' : `最高得分 ${number(save.best)}`}</p>
        <dl className="stats">
          {rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
        </dl>
        <div className="actions">
          <button className="primary" autoFocus onClick={engine.start}>再滑一趟</button>
          <button onClick={engine.toMenu}>回更衣室</button>
        </div>
      </div>
    </div>
  )
}
