import { useState } from 'react'
import type { Challenge } from '../game/challenge'
import type { Engine, RaceResult, Result } from '../game/engine'
import type { SaveData } from '../game/save'
import type { AccountState } from '../game/keeper'
import { Controls } from './Controls'
import { number } from './format'
import { Icon } from './icons'
import { useReady } from './ready'
import { sendRun } from './send-run'
import { Settings } from './Settings'
import { Frost } from './ShareRun'

const LEAVE = { solo: '結束這趟', duo: '結束比賽', resort: '回主畫面', gates: '回主畫面' }

/** aside 代表正在坐纜車或在飯店裡，沒有滑道可以回；beginner 是教學的第一趟，一律是輕鬆操控；rival 是正在比的朋友，操控照對方的。 */
export function PausePanel({ engine, save, account, aside, beginner, rival }: { engine: Engine; save: SaveData; account: AccountState; aside: boolean; beginner: boolean; rival: Challenge | null }) {
  const [settings, setSettings] = useState(false)
  const [help, setHelp] = useState(false)
  if (settings) return <Settings engine={engine} save={save} account={account} onClose={() => setSettings(false)} />
  const controls = <Controls jumpMode={save.jumpMode} mode={save.mode} handling={beginner ? 'easy' : rival ? (rival.board ? 'race' : 'easy') : save.handling} board={(save.mode === 'resort' && rival?.board) || save.board} grip={engine.grip} />
  // 單手滑：選單從下面升上來，愈常用的愈下面，拇指不用移動就按得到
  const run = beginner || save.mode !== 'resort' ? null : engine.sharedRun
  const share = run && <button className="wide send" onClick={() => sendRun(engine, run)}><Icon name="send" size={20} />分享雪道<small>{run.name}</small>{engine.glancing && <Frost />}</button>
  const again = save.mode === 'resort' && !aside && !beginner
  if (engine.grip === 'thumb') return (
    <div className="veil low">
      <div className="panel pause sheet" role="dialog" aria-label="暫停">
        <h2>暫停中</h2>
        {help && controls}
        <div className="actions">
          <button className="minor" onClick={() => setSettings(true)}>設定</button>
          <button className="minor" aria-expanded={help} onClick={() => setHelp(!help)}>{help ? '收起說明' : '怎麼操作'}</button>
          <button className="minor" onClick={engine.toMenu}>{LEAVE[save.mode]}</button>
          {share}
          {save.mode === 'resort' && !aside && <button className="wide" onClick={engine.backToRun}>回到滑道</button>}
          {save.mode === 'resort' && !rival && <button className={again ? '' : 'wide'} onClick={engine.openMap}>換個起點</button>}
          {again && <button className={rival ? 'wide' : ''} onClick={engine.restart}>{rival ? '重新出發' : '從起點重滑'}</button>}
          {save.mode === 'gates' && <button onClick={engine.launch}>重新出發</button>}
          {save.mode === 'gates' && <button onClick={engine.openBoards}>{rival ? '換雪板' : '換賽道、雪板'}</button>}
          {/* 不要 autoFocus：選單還在畫面外時，瀏覽器會為了露出這個按鈕先捲上去，選單就會飛過頭 */}
          <button className="primary" onClick={engine.resume}>{aside ? '繼續' : '繼續滑'}</button>
        </div>
      </div>
    </div>
  )
  return (
    <div className="veil">
      <div className="panel pause" role="dialog" aria-label="暫停">
        <h2>暫停中</h2>
        {controls}
        <div className="actions">
          <button className="primary" autoFocus onClick={engine.resume}>{aside ? '繼續' : '繼續滑'}</button>
          <button onClick={() => setSettings(true)}>設定</button>
          {save.mode === 'resort' && !aside && <button onClick={engine.backToRun}>回到滑道</button>}
          {save.mode === 'resort' && (rival ? <button onClick={engine.rematch}>重新出發</button> : <button onClick={engine.openMap}>換個起點</button>)}
          {again && !rival && <button onClick={engine.restart}>從起點重滑</button>}
          {save.mode === 'gates' && <button onClick={engine.launch}>重新出發</button>}
          {save.mode === 'gates' && <button onClick={engine.openBoards}>{rival ? '換雪板' : '換賽道、雪板'}</button>}
          {share}
          <button onClick={engine.toMenu}>{LEAVE[save.mode]}</button>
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
          <button onClick={engine.openCloset}>更衣室</button>
          <button onClick={engine.toMenu}>回主畫面</button>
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
