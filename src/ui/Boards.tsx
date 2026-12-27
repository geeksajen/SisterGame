import { boardsOf, carveLimit, findBoard, sportOf, type BoardId } from '../game/carve'
import { outcome, weakest, type Challenge } from '../game/challenge'
import { dateOf, dayIn } from '../game/daily'
import type { Engine } from '../game/engine'
import type { GateResult } from '../game/gate-mode'
import { MISS_PENALTY, type Discipline } from '../game/gates'
import { raceKey, type SaveData } from '../game/save'
import { DISCIPLINES, number, SKIES, stopwatch } from './format'
import { Credits } from './About'
import { manner, margin, VERDICTS } from './invite'
import { useReady } from './ready'

/** 每塊雪板適合怎麼滑 */
const ABOUT: Record<BoardId, string> = {
  sl: '最短、轉得最快，小彎很俐落。速度一快就抓不住雪。',
  gs: '轉彎和速度最平衡，沒把握就先選這塊。',
  dh: '最長、最穩，直線最快。轉得慢，要提早壓刃。',
  psl: '硬鞋的競速板，換刃最快，密密的旗門就選這塊。',
  pgs: '最長、最穩的單板，速度快也抓得牢。換刃慢，要提早壓。',
  hh: '板頭是方的，刃最長，能把彎刻得又深又圓。後刃比較弱，換刃也慢。',
  all: '什麼地形都滑得順，沒把握就先選這塊。',
  park: '最短、最靈活，跳得最高。速度一快就抓不住雪。',
  pow: '板頭又寬又翹，在滑道外的鬆雪上浮得起來。壓過的雪道上比較鈍。',
}
/** 每種項目的旗門怎麼擺 */
const SETTING: Record<Discipline, string> = {
  sl: '旗門很密，轉得快的板吃香',
  gs: '轉彎和速度都要顧',
  sg: '旗門離得很遠，速度最快',
}

/** 競速練習：站在起點選賽道和雪板。rival 是接受挑戰後正在比的朋友。 */
export function Boards({ engine, save, rival }: { engine: Engine; save: SaveData; rival: Challenge | null }) {
  const { event, gates, length, start, run } = engine.track!, { streak, today } = engine, board = findBoard(save.board), daily = dayIn(event.id)
  return (
    <main className="map">
      <section className="chooser boards">
        <header>
          <h1>競速練習</h1>
          <button onClick={engine.toMenu}>回主畫面</button>
        </header>
        {rival ? (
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
        <p>
          {daily !== null && rival && `${dateOf(daily)} 的每日賽道，`}{engine.place!.name}的{run.name}，{DISCIPLINES[event.kind]}：{SETTING[event.kind]}。
          {gates.length} 道旗門，長 {number(Math.round(length))} 公尺，落差 {start.drop} 公尺，漏一門加 {MISS_PENALTY} 秒。
        </p>
        <fieldset className="skis">
          <legend>雪板</legend>
          {boardsOf(sportOf(save.board)).map((b) => {
            const best = save.races[raceKey(event.id, b.id)]
            return (
              <label key={b.id}>
                <input type="radio" name="board" checked={save.board === b.id} onChange={() => engine.chooseBoard(b.id)} />
                <b>{b.name}</b>
                <span>{best ? stopwatch(best.time) : '還沒滑過'}</span>
              </label>
            )
          })}
        </fieldset>
        <p>{ABOUT[board.id]}<small className="spec">長 {board.length} 公分，彎的半徑 {board.radius} 公尺，時速 {Math.round(carveLimit(board) * 3.6)} 公里以內抓得最牢</small></p>
        <fieldset className="players sky">
          <legend>天色</legend>
          {SKIES.map(([id, name]) => (
            <label key={id}><input type="radio" name="sky" checked={save.sky === id} onChange={() => engine.setSky(id)} />{name}</label>
          ))}
        </fieldset>
        <div className="start">
          <button className="primary" autoFocus onClick={engine.launch}>出發</button>
          {engine.canShare && !rival && <button className="secondary" onClick={engine.share}>向朋友挑戰</button>}
        </div>
      </section>
      <Credits />
    </main>
  )
}

/** 這一趟最該先改進的地方。 */
function advice({ record, before, isBest, clean, skidded }: GateResult, rival: Challenge | null) {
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
    ['乾淨刻滑', `${Math.round(result.clean * 100)}%`],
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
        <div className="start">{verdict === 'won' ? <>{share}{again}</> : <>{again}{share}</>}</div>
        <div className="start">
          <button disabled={!ready} onClick={engine.openBoards}>換雪板</button>
          <button disabled={!ready} onClick={engine.toMenu}>回主畫面</button>
        </div>
      </section>
    </main>
  )
}
