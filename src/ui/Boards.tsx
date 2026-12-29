import { useCallback, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { boardsOf, findBoard } from '../game/carve'
import { outcome, weakest, type Challenge } from '../game/challenge'
import { dateOf, dayIn } from '../game/daily'
import type { DuelScene, Engine } from '../game/engine'
import type { GateResult } from '../game/gate-mode'
import { MISS_PENALTY, NATURAL, type RaceEvent } from '../game/gates'
import { raceKey, type SaveData } from '../game/save'
import { BoardArt } from './board-art'
import { sketch, TALL, traceTrack, WIDE, type CourseLine } from './course-line'
import { DISCIPLINES, number, SKIES, SPORTS, stopwatch } from './format'
import { Credits } from './About'
import { DuelStart, Room } from './Duel'
import { GUIDE, traits } from './guide'
import { Flame, Icon, Star, Through } from './icons'
import { manner, margin, VERDICTS } from './invite'
import { useEscape, useReady } from './ready'

/** 去過的賽道畫真正的樣子，換到別條時還留著 */
const TRACED = new Map<string, CourseLine>()
function lineOf(engine: Engine, event: RaceEvent) {
  const { track } = engine
  if (track?.event.id === event.id && !TRACED.has(event.id)) TRACED.set(event.id, traceTrack(track))
  return TRACED.get(event.id) ?? sketch(event)
}
const CourseMap = ({ line: { line, red, blue } }: { line: CourseLine }) => (
  <svg className="course-map" aria-hidden="true" viewBox={`0 0 ${WIDE} ${TALL}`}><path className="way" d={line} /><path className="red" d={red} /><path className="blue" d={blue} /></svg>
)

/** 點 i 才出現的說明。 */
function Card({ name, label, onClose, children }: { name: string; label: string; onClose: () => void; children: ReactNode }) {
  useEscape(onClose)
  return (
    <section className={`pit-card ${name}`} role="dialog" aria-label={label}>
      {children}
      <button className="shut" aria-label="關閉" autoFocus onClick={onClose}><Icon name="close" /></button>
    </section>
  )
}

function CourseCard({ engine, onClose }: { engine: Engine; onClose: () => void }) {
  const { event, gates, length, start, run } = engine.track!
  return (
    <Card name="about-course" label="賽道說明" onClose={onClose}>
      <CourseMap line={lineOf(engine, event)} />
      <div>
        <h2>{run.name}<small>{engine.place!.name}・{DISCIPLINES[event.kind]}</small></h2>
        <dl>
          <div><dt><Icon name="flag" size={28} /><span>旗門</span></dt><dd>{gates.length}<small>門</small></dd></div>
          <div><dt><Icon name="length" size={28} /><span>長度</span></dt><dd>{number(Math.round(length))}<small>公尺</small></dd></div>
          <div><dt><Icon name="drop" size={28} /><span>落差</span></dt><dd>{start.drop}<small>公尺</small></dd></div>
        </dl>
        <em>漏一門 +{MISS_PENALTY} 秒</em>
      </div>
    </Card>
  )
}

function BoardCard({ engine, save, onClose }: { engine: Engine; save: SaveData; onClose: () => void }) {
  const board = findBoard(save.board), { good, weak, skill } = GUIDE[board.id], regular = save.stance === 'regular'
  return (
    <Card name="about-board" label={`${board.name}的說明`} onClose={onClose}>
      <h2>{good}{weak && <small>{weak}</small>}</h2>
      <dl>
        {traits(board).map(([name, level]) => (
          <div key={name}><dt>{name}</dt><dd aria-label={`${level}，滿分 5`}>{[1, 2, 3, 4, 5].map((n) => <i key={n} className={n <= level ? 'full' : ''} />)}</dd></div>
        ))}
      </dl>
      <p>{skill}</p>
      {board.sport === 'board' && <button onClick={() => engine.setStance(regular ? 'goofy' : 'regular')}><Icon name="swap" size={22} />{regular ? '左' : '右'}腳在前</button>}
    </Card>
  )
}

/** 把拱門和人放進按鈕、雪板架沒有蓋住的地方。layout 變了就重新量。 */
function usePit(engine: Engine, layout: string) {
  const root = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const measure = () => {
      const box = (name: string) => root.current?.querySelector(name)?.getBoundingClientRect()
      const back = box('.pit-top'), foot = box('.pit-foot'), bank = box('.pit-bank'), rack = box('.pit-foot > .rack, .pit-foot > .brief')
      if (!root.current || !back || !foot || !bank) return
      const upright = innerWidth < innerHeight, room = innerWidth - 2 * (back.width + 14)
      const arch = engine.framePit({
        top: upright ? Math.max(4, back.top - 6) : 4, bottom: upright ? foot.top - 14 : bank.top - 8,
        // 橫的小視窗，人站在雪板架的右邊
        left: upright || innerWidth > 1000 ? 0 : Math.max(0, (rack?.right ?? 0) - 40), right: innerWidth, widest: upright ? room : innerWidth * 0.34,
      })
      root.current.style.setProperty('--foot', `${Math.round(innerHeight - foot.top)}px`)
      root.current.style.setProperty('--bank', `${Math.round(bank.height)}px`)
      root.current.style.setProperty('--arch', `${Math.round(arch)}px`)
    }
    measure()
    const watch = new ResizeObserver(measure)
    watch.observe(root.current!)
    for (const part of root.current!.querySelectorAll('.pit-foot')) watch.observe(part)
    return () => watch.disconnect()
  }, [engine, layout])
  return root
}

/** 競速練習：站在起點選賽道和雪板。畫面主要留給雪山，說明點 i 才出現。rival 是接受挑戰後正在比的朋友；brief 是第一次來，先不用選；duel 有值是正在和朋友對戰。 */
export function Boards({ engine, save, rival, duel, brief }: { engine: Engine; save: SaveData; rival: Challenge | null; duel: DuelScene | null; brief: boolean }) {
  const go = useRef<HTMLButtonElement>(null), opener = useRef<HTMLElement | null>(null)
  const [card, setCard] = useState<'course' | 'board' | null>(null)
  const { event } = engine.track!, { streak, today } = engine
  const board = findBoard(save.board), natural = NATURAL[board.sport][event.kind], best = save.races[raceKey(event.id, board.id)]
  const root = usePit(engine, `${event.id} ${brief} ${!!duel} ${!!rival}`)
  const toggle = (next: 'course' | 'board') => {
    opener.current = document.activeElement as HTMLElement | null
    setCard(card === next ? null : next)
  }
  const close = useCallback(() => {
    setCard(null)
    opener.current?.focus()
  }, [])
  const sky = SKIES.findIndex(([id]) => id === save.sky)
  return (
    <main className={`map pit${brief ? ' first' : ''}${duel ? ' dueling' : ''}`} ref={root}>
      <h1>{duel ? '和朋友對戰' : '競速練習'}</h1>
      <button className="round pit-top" aria-label={duel ? '離開房間' : '回主畫面'} title={duel ? '離開房間' : '回主畫面'} onClick={duel ? engine.leaveDuel : engine.toMenu}><Icon name="back" /></button>
      <div className="pit-tools">
        {!brief && <button className="round" aria-label={`天色：${SKIES[sky][1]}`} title={`天色：${SKIES[sky][1]}`} onClick={() => engine.setSky(SKIES[(sky + 1) % SKIES.length][0])}><Icon name={save.sky} /></button>}
        <button className="round" aria-label="賽道說明" title="賽道說明" aria-expanded={card === 'course'} onClick={() => toggle('course')}><Icon name="info" size={30} /></button>
      </div>
      {rival ? (
        <div className="versus">
          <b>{rival.name}</b><strong>{stopwatch(rival.time)}</strong><small title={manner(rival)}>{rival.missed ? `漏了 ${rival.missed} 門` : '每一門都過了'}</small>
          <button onClick={engine.decline}>不比了</button>
        </div>
      ) : !brief && !duel && (
        <fieldset className="courses">
          <legend>賽道</legend>
          {engine.courses.map((c) => {
            const day = dayIn(c.id), name = day === null ? c.name : day === today ? '今天' : dateOf(day)
            return (
              <label key={c.id}>
                <input type="radio" name="course" aria-label={day === null ? c.name : `${name}的賽道`} checked={c.id === event.id} onChange={() => { setCard(null); engine.chooseCourse(c.id) }} />
                <CourseMap line={lineOf(engine, c)} />
                <b>{name}</b>
                {day === today && streak > 0 && <em aria-label={`連續滑了 ${streak} 天`} title={`連續滑了 ${streak} 天`}><Flame />{streak}</em>}
              </label>
            )
          })}
        </fieldset>
      )}
      <div className="pit-foot">
        {duel && <Room engine={engine} save={save} duel={duel} />}
        <div className="which">
          <button className="named-board" aria-label={`${board.name}${board.id === natural ? '，適合這條賽道' : ''}，看說明`} aria-expanded={card === 'board'} onClick={() => toggle('board')}>
            <span><b>{board.name}</b>{best && <small aria-label="最佳成績">{stopwatch(best.time)}</small>}</span>
            {board.id === natural && <Star />}
            <i><Icon name="info" size={20} /></i>
          </button>
          {!brief && (
            <fieldset className="sports">
              <legend>滑什麼</legend>
              {SPORTS.map(([id, name]) => (
                <label key={id} title={name}>
                  <input type="radio" name="sport" aria-label={name} checked={board.sport === id} onChange={() => { setCard(null); engine.setSport(id) }} />
                  <svg aria-hidden="true" width="28" height="28" viewBox="0 0 28 28">
                    {id === 'ski' ? <path className="stroke" d="M5 24L20 5c1-1.3 2.5-1.5 3.5-1M10 26L25 9" /> : <><rect x="9.5" y="1" width="9" height="26" rx="4.5" transform="rotate(40 14 14)" /><path className="gap" d="M8.5 15.5l4 4M15.5 8.5l4 4" /></>}
                  </svg>
                </label>
              ))}
            </fieldset>
          )}
        </div>
        {brief ? <p className="brief"><Through /><span>從兩支旗子中間滑過去<small>漏一門 +{MISS_PENALTY} 秒，不用回頭</small></span></p> : (
          <fieldset className="rack">
            <legend>雪板</legend>
            {boardsOf(board.sport).map((b) => (
              <label key={b.id} title={b.name}>
                <input type="radio" name="board" aria-label={`${b.name}${b.id === natural ? '，適合這條賽道' : ''}`} checked={b === board} onClick={() => { if (b === board) toggle('board') }} onChange={() => { setCard(null); engine.chooseBoard(b.id) }} />
                <span><BoardArt id={b.id} />{b.id === natural && <em><Star /></em>}</span>
              </label>
            ))}
          </fieldset>
        )}
        <div className="pit-bank">
          <svg className="snow" aria-hidden="true" viewBox="0 0 402 22" preserveAspectRatio="none"><path d="M0 18C40 4 78 2 120 10S200 20 250 9S350 2 402 16V22H0Z" /></svg>
          <div className="start">
            {duel ? <DuelStart engine={engine} duel={duel} /> : <button className="primary" autoFocus ref={go} onClick={engine.launch}>出發</button>}
            {brief && <button className="secondary" onClick={() => { setCard(null); engine.showChoices(); go.current?.focus() }}>更多選項</button>}
            {engine.duels && !brief && !rival && !duel && <button className="small" aria-label="和朋友對戰" onClick={engine.openDuel}><Icon name="friends" size={28} />對戰</button>}
            {engine.canShare && !rival && !duel && <button className="small" aria-label="向朋友挑戰" onClick={engine.share}><Icon name="send" size={26} />挑戰</button>}
          </div>
          <Credits />
        </div>
      </div>
      {card === 'course' && <CourseCard engine={engine} onClose={close} />}
      {card === 'board' && <BoardCard engine={engine} save={save} onClose={close} />}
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
