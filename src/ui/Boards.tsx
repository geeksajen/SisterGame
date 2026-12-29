import { useRef } from 'react'
import { boardsOf, carveLimit, findBoard } from '../game/carve'
import { outcome, weakest, type Challenge } from '../game/challenge'
import { dateOf, dayIn } from '../game/daily'
import type { DuelScene, Engine } from '../game/engine'
import type { GateResult } from '../game/gate-mode'
import { MISS_PENALTY, NATURAL, type Discipline } from '../game/gates'
import { raceKey, type SaveData } from '../game/save'
import { DISCIPLINES, number, SKIES, stopwatch } from './format'
import { Credits } from './About'
import { DuelStart, Room } from './Duel'
import { GUIDE } from './guide'
import { manner, margin, VERDICTS } from './invite'
import { Pick, SportPick } from './Pick'
import { useReady } from './ready'

/** 每種項目的旗門怎麼擺 */
const SETTING: Record<Discipline, string> = {
  sl: '旗門很密，轉得快的板吃香',
  gs: '轉彎和速度都要顧',
  sg: '旗門離得很遠，速度最快',
}

/** 競速練習：站在起點選賽道和雪板。rival 是接受挑戰後正在比的朋友；brief 是第一次來，先不用選；duel 有值是正在和朋友對戰。 */
export function Boards({ engine, save, rival, duel, brief }: { engine: Engine; save: SaveData; rival: Challenge | null; duel: DuelScene | null; brief: boolean }) {
  const go = useRef<HTMLButtonElement>(null)
  const { event, gates, length, start, run } = engine.track!, { streak, today } = engine, daily = dayIn(event.id)
  const board = findBoard(save.board), { good, weak, skill, match } = GUIDE[board.id], solo = board.sport === 'board', regular = save.stance === 'regular'
  const fastest = (id: typeof save.board) => save.races[raceKey(event.id, id)]?.time
  return (
    <main className="map">
      <section className="chooser boards">
        <header>
          <h1>{duel ? '和朋友對戰' : '競速練習'}</h1>
          <button onClick={duel ? engine.leaveDuel : engine.toMenu}>{duel ? '離開房間' : '回主畫面'}</button>
        </header>
        {brief ? (
          <div className="brief">
            <p>從每一門的兩支旗子中間滑過去，看你幾秒到山下。漏一門加 {MISS_PENALTY} 秒，不用回頭。</p>
            <p>這裡是{engine.place!.name}的{run.name}。這趟用{board.name}{board.id === NATURAL[board.sport][event.kind] && '，最適合這條賽道'}。</p>
          </div>
        ) : duel ? <Room engine={engine} save={save} duel={duel} /> : rival ? (
          <div className="versus">
            <div><span>和{rival.name}比</span><b>{stopwatch(rival.time)}</b><small>{manner(rival)}</small></div>
            <button onClick={engine.decline}>不比了</button>
          </div>
        ) : (
          <fieldset className="courses">
            <legend>賽道</legend>
            {engine.courses.map((c) => {
              const day = dayIn(c.id)
              return (
                <label key={c.id}>
                  <input type="radio" name="course" checked={c.id === event.id} onChange={() => engine.chooseCourse(c.id)} />
                  <b>{day === null ? c.name : day === today ? '今天的賽道' : `${dateOf(day)} 的賽道`}</b>
                  <small>{day === null ? '每天都一樣' : day === today && streak ? `連續滑了 ${streak} 天` : '大家滑同一條'}</small>
                </label>
              )
            })}
          </fieldset>
        )}
        {!brief && <>
          <p>
            {daily !== null && (rival || duel) && `${dateOf(daily)} 的每日賽道，`}{engine.place!.name}的{run.name}，{DISCIPLINES[event.kind]}：{SETTING[event.kind]}。
            <span className="extent">{gates.length} 道旗門，長 {number(Math.round(length))} 公尺，落差 {start.drop} 公尺，漏一門加 {MISS_PENALTY} 秒。</span>
          </p>
          <SportPick engine={engine} save={save} />
          <fieldset className={solo ? 'skis solo' : 'skis'}>
            <legend>雪板</legend>
            {boardsOf(board.sport).map((b) => {
              const best = fastest(b.id)
              return (
                <label key={b.id}>
                  <input type="radio" name="board" checked={b === board} onChange={() => engine.chooseBoard(b.id)} />
                  {b.id === NATURAL[b.sport][event.kind] && <em title="最適合這條賽道">適合</em>}
                  <b>{b.name}</b>
                  <span>{best ? stopwatch(best) : '還沒滑過'}</span>
                </label>
              )
            })}
          </fieldset>
          <div className="guide">
            <p>{good}<span>{weak}</span></p>
            <dl>
              <div><dt>怎麼滑</dt><dd>{skill}</dd></div>
              <div><dt>搭配</dt><dd>{match}</dd></div>
              {solo && (
                <div className="feet">
                  <dt>站法</dt>
                  <dd>{regular ? '左' : '右'}腳在前，往{regular ? '左' : '右'}轉是後刃<button onClick={() => engine.setStance(regular ? 'goofy' : 'regular')}>換腳</button></dd>
                </div>
              )}
            </dl>
            <small>長 {board.length} 公分，彎的半徑 {board.radius} 公尺，時速 {Math.round(carveLimit(board) * 3.6)} 公里以內抓得最牢，高速連續打滑 {board.forgive} 秒會摔倒</small>
          </div>
          <Pick name="sky" legend="天色" options={SKIES} value={save.sky} onPick={engine.setSky} />
        </>}
        <div className="start">
          {duel ? <DuelStart engine={engine} duel={duel} /> : <button className="primary" autoFocus ref={go} onClick={engine.launch}>出發</button>}
          {brief && <button className="secondary" onClick={() => { engine.showChoices(); go.current?.focus() }}>更多選項</button>}
          {engine.duels && !brief && !rival && !duel && <button className="secondary" onClick={engine.openDuel}>和朋友對戰</button>}
          {engine.canShare && !rival && !duel && <button className="secondary" onClick={engine.share}>向朋友挑戰</button>}
        </div>
      </section>
      <Credits />
    </main>
  )
}

/** 這一趟最該先改進的地方。 */
function advice({ record, before, isBest, clean, skidded, falls }: GateResult, rival: Challenge | null) {
  if (falls) return `滑倒了 ${falls} 次。打滑時身體開始晃，就先放開，站穩了再壓；進彎前慢一點，也比較不會打滑。`
  if (record.missed) return '先求每一門都過：過了這一門，馬上看下一門的旗子，提早轉。'
  if (clean < 0.75) return `打滑了 ${skidded.toFixed(1)} 秒。抓地力快到紅線時就放開左右鍵，速度才留得住。`
  const ahead = rival ? (rival.time < record.time ? rival : null) : isBest ? null : before
  const spot = ahead && weakest(record.splits, ahead.splits)
  if (spot) return `第 ${spot.from} 門到${spot.to > record.splits.length - 1 ? '終點' : `第 ${spot.to} 門`}之間慢了 ${spot.seconds.toFixed(2)} 秒，差最多。下一趟看看影子在這裡怎麼走。`
  return '每一門都過，也滑得很乾淨！接下來在比較直的路段多按 ↑ 蹲低，並貼著內側的旗子過。'
}

/** 滑完一趟的成績。和朋友比時，先說輸贏。 */
export function GateResultPanel({ engine, result, save, rival }: { engine: Engine; result: GateResult; save: SaveData; rival: Challenge | null }) {
  const { first, ready } = useReady()
  const { record: { time, missed, marks }, before, isBest } = result, daily = dayIn(engine.track!.event.id) !== null
  const board = findBoard(save.board), verdict = rival && outcome(time, rival.time)
  const gap = before && Math.round((time - before.time) * 100) / 100
  const rows: [string, string][] = [
    ['旗門', missed ? `漏了 ${missed} 門，加 ${missed * MISS_PENALTY} 秒` : '每一門都過了'],
    ['最高時速', `${result.topSpeed} 公里`],
    ['乾淨刻滑', `${Math.round(result.clean * 100)}%${result.falls ? `，滑倒 ${result.falls} 次` : ''}`],
    ...(rival ? [[`${rival.name}的成績`, stopwatch(rival.time)], ['自己的最佳', isBest ? '這一趟！' : stopwatch(before!.time)]] as [string, string][] : [daily ? ['每日賽道', `連續滑了 ${engine.streak} 天`] : ['雪板', board.name]] as [string, string][]),
  ]
  const again = <button ref={first} className={verdict === 'won' ? '' : 'primary'} disabled={!ready} onClick={engine.launch}>{rival ? '再比一次' : '再滑一次'}</button>
  const share = engine.canShare && <button className={verdict === 'won' ? 'primary' : ''} disabled={!ready} onClick={engine.share}>{verdict === 'won' ? '傳回我的成績' : '向朋友挑戰'}</button>
  return (
    <main className="map">
      <section className="chooser finish" aria-label="成績" onKeyDown={(e) => { if (e.repeat) e.preventDefault() }}>
        <h1>{verdict ? VERDICTS[verdict](rival!.name) : before && isBest ? '新紀錄！' : '抵達終點！'}</h1>
        <p className="total">{stopwatch(time)}</p>
        {rival ? <p className={`gap ${verdict === 'won' ? 'faster' : verdict === 'tied' ? '' : 'slower'}`}>{margin(time, rival.time, rival.name)}</p> : (
          <p className={`gap ${gap === null || gap === 0 ? '' : gap < 0 ? 'faster' : 'slower'}`}>
            {gap === null ? `用${board.name}的第一個成績` : gap === 0 ? '和最佳成績一樣快' : gap < 0 ? `比之前的最佳快 ${(-gap).toFixed(2)} 秒` : `比最佳 ${stopwatch(before!.time)} 慢 ${gap.toFixed(2)} 秒`}
          </p>
        )}
        <ol className="marks" aria-label="每一門：綠色是乾淨，黃色是打滑，紅色是漏門">{[...marks].map((m, i) => <li key={i} className={m} />)}</ol>
        <dl className="stats">{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
        <p className="advice">{advice(result, rival)}</p>
        <div className="start">
          {verdict === 'won' ? <>{share}{again}</> : <>{again}{share}</>}
          <button disabled={!ready} onClick={engine.openBoards}>換雪板</button>
          <button disabled={!ready} onClick={engine.toMenu}>回主畫面</button>
        </div>
      </section>
    </main>
  )
}
