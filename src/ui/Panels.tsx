import { useEffect, useRef, useState } from 'react'
import type { Engine, RaceResult, Result } from '../game/engine'
import type { RideResult } from '../game/resort-mode'
import type { SaveData } from '../game/save'
import { Controls } from './Controls'
import { clock, number } from './format'
import { Settings } from './Settings'

/** 跳躍鍵剛好也是按鈕的確認鍵，等手離開後才讓按鈕可以用，免得一結束立刻又開始。 */
function useReady() {
  const first = useRef<HTMLButtonElement>(null)
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const id = setTimeout(() => setReady(true), 900)
    return () => clearTimeout(id)
  }, [])
  useEffect(() => { if (ready) first.current?.focus() }, [ready])
  return { first, ready }
}

export function PausePanel({ engine, save }: { engine: Engine; save: SaveData }) {
  const [settings, setSettings] = useState(false)
  if (settings) return <Settings engine={engine} save={save} onClose={() => setSettings(false)} />
  return (
    <div className="veil">
      <div className="panel" role="dialog" aria-label="暫停">
        <h2>暫停中</h2>
        <Controls jumpMode={save.jumpMode} mode={save.mode} />
        <div className="actions">
          <button className="primary" autoFocus onClick={engine.resume}>繼續滑</button>
          <button onClick={() => setSettings(true)}>設定</button>
          {save.mode === 'resort' && <button onClick={engine.backToRun}>回到滑道</button>}
          {save.mode === 'resort' && <button onClick={engine.openMap}>換個起點</button>}
          <button onClick={engine.toMenu}>{save.mode === 'duo' ? '結束比賽' : save.mode === 'resort' ? '回主畫面' : '結束這趟'}</button>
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

export function RaceResultPanel({ engine, result }: { engine: Engine; result: RaceResult }) {
  const { first, ready } = useReady()
  const { winner, players } = result
  const [a, b] = players
  const margin = a.time !== null && b.time !== null
    ? `快了 ${Math.abs(a.time - b.time).toFixed(1)} 秒`
    : `領先 ${number(Math.max(a.remaining, b.remaining))} 公尺`
  const rows: [string, (p: RaceResult['players'][number]) => string][] = [
    ['時間', (p) => (p.time === null ? `還差 ${number(p.remaining)} 公尺` : `${p.time.toFixed(1)} 秒`)],
    ['送達包裹', (p) => `${p.deliveries} 件`],
    ['空中特技', (p) => `${p.tricks} 圈`],
    ['撿到金幣', (p) => number(p.coins)],
  ]
  return (
    <div className="veil result">
      <div className="panel race-result" role="dialog" aria-label="比賽結果" onKeyDown={(e) => { if (e.repeat) e.preventDefault() }}>
        <h2>{winner === null ? '平手！' : `玩家 ${winner + 1} 贏了！`}</h2>
        <p className="best">{winner === null ? '兩個人同時抵達終點' : margin}</p>
        <table>
          <thead><tr><td />{players.map((_, i) => <th key={i} className={winner === i ? 'won' : ''}>玩家 {i + 1}</th>)}</tr></thead>
          <tbody>
            {rows.map(([name, value]) => (
              <tr key={name}><th scope="row">{name}</th>{players.map((p, i) => <td key={i}>{value(p)}</td>)}</tr>
            ))}
          </tbody>
        </table>
        <p className="note">兩個人撿到的金幣都存進更衣室了</p>
        <div className="actions">
          <button ref={first} className="primary" disabled={!ready} onClick={engine.start}>再比一場</button>
          <button disabled={!ready} onClick={engine.toMenu}>回主畫面</button>
        </div>
      </div>
    </div>
  )
}

export function RideResultPanel({ engine, result }: { engine: Engine; result: RideResult }) {
  const { first, ready } = useReady()
  const rows: [string, string][] = [
    ['最高時速', `${result.topSpeed} 公里`],
    ['滑行距離', `${number(result.distance)} 公尺`],
    ['下降高度', `${number(result.drop)} 公尺`],
    ['空中特技', `${result.tricks} 圈`],
  ]
  return (
    <div className="veil result">
      <div className="panel" role="dialog" aria-label="滑行成績" onKeyDown={(e) => { if (e.repeat) e.preventDefault() }}>
        <h2>{result.isBest ? '最佳時間！' : '抵達山腳'}</h2>
        <p className="total">{clock(result.time)}</p>
        <p className="best">從{result.start}出發{result.isBest ? '' : `，最佳時間 ${clock(result.best)}`}</p>
        <dl className="stats">{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
        {result.runs.length > 0 && <p className="route">滑過：{result.runs.join('、')}</p>}
        <div className="actions">
          <button ref={first} className="primary" disabled={!ready} onClick={engine.openMap}>選下一個起點</button>
          <button disabled={!ready} onClick={engine.ride}>同一個起點再滑</button>
          <button disabled={!ready} onClick={engine.toMenu}>回主畫面</button>
        </div>
      </div>
    </div>
  )
}
