import { BOARDS, carveLimit, type BoardId } from '../game/carve'
import type { Engine } from '../game/engine'
import type { GateResult } from '../game/gate-mode'
import { MISS_PENALTY } from '../game/gate-ride'
import { raceKey, type SaveData } from '../game/save'
import { number, SKIES, stopwatch } from './format'
import { useReady } from './ready'
import { Credits } from './ResortMap'

/** 每塊雪板適合怎麼滑 */
const ABOUT: Record<BoardId, string> = {
  sl: '最短、轉得最快，小彎很俐落。速度一快就抓不住雪。',
  gs: '轉彎和速度最平衡，沒把握就先選這塊。',
  dh: '最長、最穩，直線最快。轉得慢，要提早壓刃。',
}

/** 競速練習：站在起點選雪板。 */
export function Boards({ engine, save }: { engine: Engine; save: SaveData }) {
  const { event, gates, length, start } = engine.track!
  return (
    <main className="map">
      <section className="chooser boards">
        <header>
          <h1>競速練習</h1>
          <button onClick={engine.toMenu}>回主畫面</button>
        </header>
        <p>{engine.place!.name}的{event.name}賽道：{gates.length} 道旗門，長 {number(Math.round(length))} 公尺，落差 {start.drop} 公尺。每一門都要從兩支旗子中間過，漏一門加 {MISS_PENALTY} 秒。</p>
        <fieldset className="skis">
          <legend>雪板</legend>
          {BOARDS.map((b) => {
            const best = save.races[raceKey(event.id, b.id)]
            return (
              <label key={b.id}>
                <input type="radio" name="board" checked={save.board === b.id} onChange={() => engine.chooseBoard(b.id)} />
                <b>{b.name}</b>
                <span>{best ? stopwatch(best.time) : '還沒滑過'}</span>
                <small>{ABOUT[b.id]}</small>
                <small className="spec">長 {b.length} 公分，彎的半徑 {b.radius} 公尺，時速 {Math.round(carveLimit(b) * 3.6)} 公里以內抓得最牢</small>
              </label>
            )
          })}
        </fieldset>
        <fieldset className="players sky">
          <legend>天色</legend>
          {SKIES.map(([id, name]) => (
            <label key={id}><input type="radio" name="sky" checked={save.sky === id} onChange={() => engine.setSky(id)} />{name}</label>
          ))}
        </fieldset>
        <div className="start">
          <button className="primary" autoFocus onClick={engine.launch}>出發</button>
        </div>
      </section>
      <Credits />
    </main>
  )
}

/** 這一趟最該先改進的地方。 */
function advice({ record, clean, skidded }: GateResult) {
  if (record.missed) return '先求每一門都過：過了這一門，馬上看下一門的旗子，提早轉。'
  if (clean < 0.75) return `打滑了 ${skidded.toFixed(1)} 秒。抓地力快到紅線時就放開左右鍵，速度才留得住。`
  return '每一門都過，也滑得很乾淨！接下來在比較直的路段多按 ↑ 蹲低，並貼著內側的旗子過。'
}

/** 滑完一趟的成績。 */
export function GateResultPanel({ engine, result, save }: { engine: Engine; result: GateResult; save: SaveData }) {
  const { first, ready } = useReady()
  const { record: { time, missed }, before, isBest } = result
  const board = BOARDS.find((b) => b.id === save.board)!
  const gap = before && Math.round((time - before.time) * 100) / 100
  const rows: [string, string][] = [
    ['旗門', missed ? `漏了 ${missed} 門，加 ${missed * MISS_PENALTY} 秒` : '每一門都過了'],
    ['最高時速', `${result.topSpeed} 公里`],
    ['乾淨刻滑', `${Math.round(result.clean * 100)}%`],
    ['雪板', board.name],
  ]
  return (
    <main className="map">
      <section className="chooser finish" aria-label="成績" onKeyDown={(e) => { if (e.repeat) e.preventDefault() }}>
        <h1>{before && isBest ? '新紀錄！' : '抵達終點！'}</h1>
        <p className="total">{stopwatch(time)}</p>
        <p className={`gap ${gap === null || gap === 0 ? '' : gap < 0 ? 'faster' : 'slower'}`}>
          {gap === null ? `用${board.name}的第一個成績` : gap === 0 ? '和最佳成績一樣快' : gap < 0 ? `比之前的最佳快 ${(-gap).toFixed(2)} 秒` : `比最佳 ${stopwatch(before!.time)} 慢 ${gap.toFixed(2)} 秒`}
        </p>
        <dl className="stats">{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
        <p className="advice">{advice(result)}</p>
        <div className="start">
          <button ref={first} className="primary" disabled={!ready} onClick={engine.launch}>再滑一次</button>
        </div>
        <div className="start">
          <button disabled={!ready} onClick={engine.openBoards}>換雪板</button>
          <button disabled={!ready} onClick={engine.toMenu}>回主畫面</button>
        </div>
      </section>
    </main>
  )
}
