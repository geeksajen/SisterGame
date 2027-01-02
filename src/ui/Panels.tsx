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
import { say } from '../text'

/**
 * 暫停：沒有面板，人和雪山都看得到。雪堆上是「繼續」和兩個常用的；不常用的首頁和設定放在上面，不會誤按。
 * aside 代表正在坐纜車或在飯店裡，沒有滑道可以回；beginner 是教學的第一趟；rival 是正在比的朋友。
 */
export function PausePanel({ engine, save, account, aside, beginner, rival }: { engine: Engine; save: SaveData; account: AccountState; aside: 'lift' | 'lobby' | null; beginner: boolean; rival: Challenge | null }) {
  const [settings, setSettings] = useState(engine.tuning)
  const go = useRef<HTMLButtonElement>(null), gear = useRef<HTMLButtonElement>(null)
  // 用鍵盤時按 Enter 就繼續。不要 autoFocus：按鈕還在畫面外時，瀏覽器會為了露出它先捲上去
  useEffect(() => { if (!engine.touch) go.current?.focus({ preventScroll: true }) }, [engine])
  const resort = save.mode === 'resort', gates = save.mode === 'gates', strayed = resort && engine.strayed
  // 迷路時先帶回去，不提分享
  const silent = beginner || !resort || strayed, along = !silent && (engine.canInvite || !!engine.recent), run = silent || along ? null : engine.sharedRun
  return (
    <>
      <div className={resort ? 'pit resting resort' : 'pit resting'} role="dialog" aria-label={say.panels.pause}>
        <h1>{say.panels.paused}</h1>
        <button className="edge out" onClick={engine.toMenu}><Icon name="house" size={26} />{say.panels.home}</button>
        <button className="edge" ref={gear} onClick={() => setSettings(true)}><Icon name="gear" size={26} />{say.common.settings}</button>
        <div className="pit-foot">
          {along && <button className="snow-sign" onClick={engine.inviteAlong}><Face>{say.share.together}</Face>{engine.glancing && <Frost />}</button>}
          {run && (
            <button className="snow-sign" onClick={() => sendRun(engine, run)}><Face>{say.share.thisRun(run.name)}</Face>{engine.glancing && <Frost />}</button>
          )}
          <Bank>
            {strayed && <button className="rescue" onClick={engine.backToRun}><Icon name="slope" size={26} />{say.panels.toRun}</button>}
            <div className="start">
              <button className="primary" ref={go} onClick={engine.resume}>{aside === 'lift' ? say.panels.keepSitting : aside ? say.panels.goOn : say.common.keepRiding}</button>
              {resort && !beginner && (!aside || rival) && <button className="small" onClick={engine.restart}><Icon name="again" size={28} />{say.panels.restart}</button>}
              {resort && !rival && <button className="small" onClick={engine.openMap}><Icon name="mountain" size={28} />{say.panels.changeStart}</button>}
              {gates && <button className="small" onClick={engine.launch}><Icon name="again" size={28} />{say.panels.restart}</button>}
              {gates && <button className="small" onClick={engine.openBoards}><Icon name={rival || engine.league ? 'swap' : 'flag'} size={28} />{rival || engine.league ? say.common.changeBoard : say.common.changeCourse}</button>}
            </div>
          </Bank>
        </div>
      </div>
      {settings && (
        <Settings
          engine={engine} save={save} account={account} onClose={() => { setSettings(false); gear.current?.focus({ preventScroll: true }) }}
          help={<Controls jumpMode={save.jumpMode} mode={save.mode} board={save.board} grip={engine.grip} />}
        />
      )}
    </>
  )
}

export function ResultPanel({ engine, result, save }: { engine: Engine; result: Result; save: SaveData }) {
  const rows: [string, string][] = [
    [say.panels.distance, say.common.metersOf(number(result.distance))],
    [say.panels.deliveries, say.common.pieces(result.deliveries)],
    [say.panels.combo, `×${result.bestCombo}`],
    [say.panels.tricks, say.common.laps(result.tricks)],
    [say.panels.coins, number(result.coins)],
  ]
  return (
    <div className="veil result">
      <div className="panel" role="dialog" aria-label={say.panels.result}>
        <h2>{result.isBest ? say.panels.newRecord : say.panels.caught}</h2>
        <p className="total">{number(result.score)}</p>
        <p className="best">{result.isBest ? say.panels.isBest : say.panels.best(number(save.best))}</p>
        <dl className="stats">
          {rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
        </dl>
        <div className="actions">
          <button className="primary" autoFocus onClick={engine.start}>{say.panels.again}</button>
          <button onClick={engine.openCloset}>{say.common.closet}</button>
          <button onClick={engine.toMenu}>{say.common.home}</button>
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
    ? say.panels.fasterBy(Math.abs(a.time - b.time).toFixed(1))
    : say.panels.aheadBy(number(Math.max(a.remaining, b.remaining)))
  const rows: [string, (p: RaceResult['players'][number]) => string][] = [
    [say.panels.time, (p) => (p.time === null ? say.panels.short(number(p.remaining)) : say.panels.seconds(p.time.toFixed(1)))],
    [say.panels.deliveries, (p) => say.common.pieces(p.deliveries)],
    [say.panels.tricks, (p) => say.common.laps(p.tricks)],
    [say.panels.coins, (p) => number(p.coins)],
  ]
  return (
    <div className="veil result">
      <div className="panel race-result" role="dialog" aria-label={say.panels.raceResult} onKeyDown={(e) => { if (e.repeat) e.preventDefault() }}>
        <h2>{winner === null ? say.panels.tied : say.panels.playerWon(winner + 1)}</h2>
        <p className="best">{winner === null ? say.panels.sameTime : margin}</p>
        <table>
          <thead><tr><td />{players.map((_, i) => <th key={i} className={winner === i ? 'won' : ''}>{say.hud.player(i + 1)}</th>)}</tr></thead>
          <tbody>
            {rows.map(([name, value]) => (
              <tr key={name}><th scope="row">{name}</th>{players.map((p, i) => <td key={i}>{value(p)}</td>)}</tr>
            ))}
          </tbody>
        </table>
        <p className="note">{say.panels.coinsKept}</p>
        <div className="actions">
          <button ref={first} className="primary" disabled={!ready} onClick={engine.start}>{say.panels.raceAgain}</button>
          <button disabled={!ready} onClick={engine.toMenu}>{say.common.home}</button>
        </div>
      </div>
    </div>
  )
}
