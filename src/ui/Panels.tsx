import { useEffect, useRef, useState } from 'react'
import type { Challenge } from '../game/challenge'
import type { Engine, RaceResult, Result } from '../game/engine'
import type { SaveData } from '../game/save'
import type { AccountState } from '../game/keeper'
import { Controls } from './Controls'
import { number } from './format'
import { Icon } from './icons'
import { Bank } from './pit'
import { useReady } from './ready'
import { sendRun } from './send-run'
import { Settings } from './Settings'
import { Face, Frost } from './ShareRun'

/**
 * 暫停：沒有面板，人和雪山都看得到。雪堆上是「繼續」和兩個常用的；不常用的首頁和設定放在上面，不會誤按。
 * aside 代表正在坐纜車或在飯店裡，沒有滑道可以回；beginner 是教學的第一趟，一律是輕鬆操控；rival 是正在比的朋友，操控照對方的。
 */
export function PausePanel({ engine, save, account, aside, beginner, rival }: { engine: Engine; save: SaveData; account: AccountState; aside: 'lift' | 'lobby' | null; beginner: boolean; rival: Challenge | null }) {
  const [settings, setSettings] = useState(false)
  const go = useRef<HTMLButtonElement>(null), gear = useRef<HTMLButtonElement>(null)
  // 用鍵盤時按 Enter 就繼續。不要 autoFocus：按鈕還在畫面外時，瀏覽器會為了露出它先捲上去
  useEffect(() => { if (!engine.touch) go.current?.focus({ preventScroll: true }) }, [engine])
  const resort = save.mode === 'resort', gates = save.mode === 'gates', strayed = resort && engine.strayed
  // 迷路時先帶回去，不提分享
  const run = beginner || !resort || strayed ? null : engine.sharedRun
  return (
    <>
      <div className="pit resting" role="dialog" aria-label="暫停">
        <h1>暫停中</h1>
        <button className="corner leave" onClick={engine.toMenu}><Icon name="house" size={26} />首頁</button>
        <button className="corner" ref={gear} onClick={() => setSettings(true)}><Icon name="gear" size={26} />設定</button>
        <div className="pit-foot">
          {run && (
            <button className="snow-sign" onClick={() => sendRun(engine, run)}><Face>分享{run.name}</Face>{engine.glancing && <Frost />}</button>
          )}
          <Bank>
            {strayed && <button className="rescue" onClick={engine.backToRun}><Icon name="slope" size={26} />回到滑道</button>}
            <div className="start">
              <button className="primary" ref={go} onClick={engine.resume}>{aside === 'lift' ? '繼續搭車' : aside ? '繼續' : '繼續滑'}</button>
              {resort && !beginner && (!aside || rival) && <button className="small" onClick={engine.restart}><Icon name="again" size={28} />從頭滑</button>}
              {resort && !rival && <button className="small" onClick={engine.openMap}><Icon name="mountain" size={28} />換起點</button>}
              {gates && <button className="small" onClick={engine.launch}><Icon name="again" size={28} />從頭滑</button>}
              {gates && <button className="small" onClick={engine.openBoards}><Icon name={rival ? 'swap' : 'flag'} size={28} />{rival ? '換雪板' : '換賽道'}</button>}
            </div>
          </Bank>
        </div>
      </div>
      {settings && (
        <Settings
          engine={engine} save={save} account={account} onClose={() => { setSettings(false); gear.current?.focus({ preventScroll: true }) }}
          help={<Controls jumpMode={save.jumpMode} mode={save.mode} handling={beginner ? 'easy' : rival ? (rival.board ? 'race' : 'easy') : save.handling} board={(resort && rival?.board) || save.board} grip={engine.grip} />}
        />
      )}
    </>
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
