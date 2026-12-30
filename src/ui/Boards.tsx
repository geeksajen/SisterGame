import { useRef } from 'react'
import { boardsOf, findBoard } from '../game/carve'
import type { Challenge } from '../game/challenge'
import type { CourseInvite } from '../game/course-link'
import { dateOf, dayIn } from '../game/daily'
import type { DuelScene, Engine } from '../game/engine'
import { MISS_PENALTY, NATURAL, type RaceEvent } from '../game/gates'
import { raceKey, type SaveData } from '../game/save'
import { BoardArt } from './board-art'
import { sketch, TALL, traceTrack, WIDE, type CourseLine } from './course-line'
import { DISCIPLINES, number, SKIES, stopwatch } from './format'
import { Credits } from './About'
import { DuelStart, Room } from './Duel'
import { GUIDE, traits } from './guide'
import { Flame, Icon, Star, Through } from './icons'
import { manner } from './invite'
import { Bank, Card, SportSwitch } from './pit'
import { useCard, usePit } from './use-pit'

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
        <em>MISS +{MISS_PENALTY} 秒</em>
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

/** 即時對戰和競速練習：站在起點選賽道和雪板。主要的按鈕是找朋友對戰，自己練習是旁邊的小按鈕；沒有設定對戰，或正在接受挑戰時，主要的按鈕是出發。畫面主要留給雪山，說明點 i 才出現。rival 是接受挑戰後正在比的朋友；goal 是朋友分享了這條賽道，要超過他的成績；brief 是第一次來，先不用選；duel 有值是正在和朋友對戰。 */
export function Boards({ engine, save, rival, goal, duel, brief }: { engine: Engine; save: SaveData; rival: Challenge | null; goal: CourseInvite | null; duel: DuelScene | null; brief: boolean }) {
  const go = useRef<HTMLButtonElement>(null)
  const { card, setCard, toggle, close } = useCard<'course' | 'board'>()
  const { event } = engine.track!, { streak, today } = engine
  const board = findBoard(save.board), natural = NATURAL[board.sport][event.kind], best = save.races[raceKey(event.id, board.id)]
  const root = usePit(engine, `${event.id} ${brief} ${!!duel} ${!!rival} ${!!goal}`)
  const versus = engine.duels && !rival && !goal && !duel
  /** 連不上，或房間關了：留在原地也要有事可以做 */
  const stuck = duel?.phase === 'trouble' || (duel?.phase === 'room' && duel.room.closed)
  const alone = () => {
    engine.leaveDuel()
    engine.launch()
  }
  const sky = SKIES.findIndex(([id]) => id === save.sky)
  return (
    <main className={`map pit${brief ? ' first' : ''}${duel ? ' dueling' : ''}`} ref={root}>
      <h1>{duel ? '和朋友對戰' : versus ? '即時對戰' : '競速練習'}</h1>
      <button className="round pit-top" aria-label={duel ? '離開房間' : '回主畫面'} title={duel ? '離開房間' : '回主畫面'} onClick={duel ? engine.leaveDuel : engine.toMenu}><Icon name="back" /></button>
      <div className="pit-tools">
        {!brief && <button className="round" aria-label={`天色：${SKIES[sky][1]}`} title={`天色：${SKIES[sky][1]}`} onClick={() => engine.setSky(SKIES[(sky + 1) % SKIES.length][0])}><Icon name={save.sky} /></button>}
        <button className="round" aria-label="賽道說明" title="賽道說明" aria-expanded={card === 'course'} onClick={() => toggle('course')}><Icon name="info" size={30} /></button>
      </div>
      {rival ? (
        <div className="versus">
          <b>{rival.name}</b><strong>{stopwatch(rival.time)}</strong><small title={manner(rival)}>{rival.missed ? `MISS ${rival.missed} 門` : '每一門都過了'}</small>
          <button onClick={engine.decline}>不比了</button>
        </div>
      ) : goal && !duel ? (
        <div className="versus">
          <b>{goal.name}邀你來滑</b><strong>{stopwatch(goal.time)}</strong><small>超過這個成績！</small>
          {!brief && <button onClick={engine.pickCourse}>換賽道</button>}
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
            <SportSwitch engine={engine} sport={board.sport} />
          )}
        </div>
        {brief ? <p className="brief"><Through /><span>從兩支旗子中間滑過去<small>MISS +{MISS_PENALTY} 秒，不用回頭</small></span></p> : (
          <fieldset className="rack">
            <legend>雪板</legend>
            {boardsOf(board.sport).map((b) => (
              <label key={b.id} title={b.name}>
                <input type="radio" name="board" aria-label={`${b.name}${b.id === natural ? '，適合這條賽道' : ''}`} checked={b === board} onClick={() => { if (b === board) toggle('board') }} onChange={() => engine.chooseBoard(b.id)} />
                <span><BoardArt id={b.id} />{b.id === natural && <em><Star /></em>}</span>
              </label>
            ))}
          </fieldset>
        )}
        <Bank>
          <div className="start">
            {stuck ? <button className="primary" onClick={() => { engine.leaveDuel(); engine.openDuel() }}>{duel.phase === 'trouble' && duel.trouble === 'offline' && !engine.visiting ? '再試一次' : '自己開房間'}</button> : duel ? <DuelStart engine={engine} duel={duel} /> : versus ? <button className="primary" autoFocus ref={go} onClick={() => { setCard(null); engine.openDuel() }}>找朋友對戰</button> : <button className="primary" autoFocus ref={go} onClick={engine.launch}>出發</button>}
            {(versus || stuck) && <button className="small" aria-label="自己練習" onClick={stuck ? alone : engine.launch}><Icon name="flag" size={26} />練習</button>}
            {brief && <button className="small" aria-label="更多選項" onClick={() => { setCard(null); engine.showChoices(); go.current?.focus() }}><Icon name="more" size={26} />更多</button>}
            {engine.canShare && !rival && !goal && !duel && <button className="small" aria-label="向朋友挑戰" onClick={engine.share}><Icon name="send" size={26} />挑戰</button>}
          </div>
          <Credits />
        </Bank>
      </div>
      {card === 'course' && <CourseCard engine={engine} onClose={close} />}
      {card === 'board' && <BoardCard engine={engine} save={save} onClose={close} />}
    </main>
  )
}
