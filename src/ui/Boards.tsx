import { useLayoutEffect, useMemo, useRef } from 'react'
import { boardsOf, findBoard } from '../game/carve'
import type { Challenge } from '../game/challenge'
import type { CourseInvite } from '../game/course-link'
import { dateOf, dayIn } from '../game/daily'
import type { DuelScene, Engine } from '../game/engine'
import { MISS_PENALTY, NATURAL } from '../game/gates'
import { keptRaces } from '../game/records'
import { raceKey, type SaveData } from '../game/save'
import { BoardArt } from './board-art'
import { lineOf } from './course-line'
import { CourseMap } from './course-map'
import { DISCIPLINES, number, SKIES, stopwatch } from './format'
import { Credits } from './About'
import { DuelStart, Room } from './Duel'
import { GUIDE, traits } from './guide'
import { Flame, Icon, Star, Through } from './icons'
import { manner } from './invite'
import { Bank, Card, SportSwitch } from './pit'
import { useCard, usePit } from './use-pit'
import { Records } from './Records'
import { say } from '../text'

export function CourseCard({ engine, onClose }: { engine: Engine; onClose: () => void }) {
  const { event, gates, length, start, run } = engine.track!
  return (
    <Card name="about-course" label={say.boards.about} onClose={onClose}>
      <CourseMap line={lineOf(engine, event)} />
      <div>
        <h2>{run.name}<small>{engine.place!.name}{say.common.dot}{DISCIPLINES[event.kind]}</small></h2>
        <dl>
          <div><dt><Icon name="flag" size={28} /><span>{say.boards.gates}</span></dt><dd>{gates.length}<small>{say.boards.gateUnit}</small></dd></div>
          <div><dt><Icon name="length" size={28} /><span>{say.boards.length}</span></dt><dd>{number(Math.round(length))}<small>{say.common.meters}</small></dd></div>
          <div><dt><Icon name="drop" size={28} /><span>{say.boards.drop}</span></dt><dd>{start.drop}<small>{say.common.meters}</small></dd></div>
        </dl>
        <em>{say.common.missPenalty(MISS_PENALTY)}</em>
      </div>
    </Card>
  )
}

function BoardCard({ engine, save, onClose }: { engine: Engine; save: SaveData; onClose: () => void }) {
  const board = findBoard(save.board), { good, weak, skill } = GUIDE[board.id], regular = save.stance === 'regular'
  return (
    <Card name="about-board" label={say.boards.aboutBoard(board.name)} onClose={onClose}>
      <h2>{good}{weak && <small>{weak}</small>}</h2>
      <dl>
        {traits(board).map(([name, level]) => (
          <div key={name}><dt>{name}</dt><dd aria-label={say.boards.outOf5(level)}>{[1, 2, 3, 4, 5].map((n) => <i key={n} className={n <= level ? 'full' : ''} />)}</dd></div>
        ))}
      </dl>
      <p>{skill}</p>
      {board.sport === 'board' && <button onClick={() => engine.setStance(regular ? 'goofy' : 'regular')}><Icon name="swap" size={22} />{regular ? say.boards.left : say.boards.right}</button>}
    </Card>
  )
}

/** 要挑戰的朋友站在旁邊：頭上是他說的話，腳下是名字和成績。 */
export function Waiting({ engine, rival }: { engine: Engine; rival: Challenge }) {
  const words = useRef<HTMLParagraphElement>(null), tag = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    let id = 0
    const place = () => {
      id = requestAnimationFrame(place)
      const at = engine.ghostTag, foot = innerWidth > innerHeight && document.querySelector('.pit-foot > :is(.rack, .brief, .standings)')
      // 橫的畫面，左下角是雪板架，名字不能蓋住它
      const taken = foot ? foot.getBoundingClientRect().right : 0
      // 矮的畫面，也不能蓋住雪堆上的按鈕
      const floor = innerWidth > innerHeight ? document.querySelector('.pit-bank')!.getBoundingClientRect().top - 8 : Infinity
      for (const [el, y] of [[words.current!, at?.y], [tag.current!, at?.foot]] as const) {
        el.style.visibility = at ? '' : 'hidden'
        if (!at) continue
        const half = el.offsetWidth / 2 + 8
        el.style.transform = `translate(${Math.min(Math.max(at.x, half + (el === tag.current ? taken : 0)), innerWidth - half).toFixed(1)}px, ${(el === tag.current ? Math.min(y! + 6, floor - el.offsetHeight) : y!).toFixed(1)}px) translateX(-50%)`
      }
    }
    place()
    return () => cancelAnimationFrame(id)
  }, [engine])
  return (
    <div className="waiting-friend">
      <p ref={words}><span>{say.boards.yourTurn}</span></p>
      <div ref={tag} title={manner(rival)}><b>{rival.name}</b><strong>{stopwatch(rival.time)}</strong>{rival.missed > 0 && <small>{say.common.missedGates(rival.missed)}</small>}</div>
    </div>
  )
}

/** 即時對戰和競速練習：站在起點選賽道和雪板。主要的按鈕是找朋友對戰，自己練習是旁邊的小按鈕；沒有設定對戰，或正在接受挑戰時，主要的按鈕是出發。畫面主要留給雪山，說明點 i 才出現。rival 是接受挑戰後正在比的朋友；goal 是朋友分享了這條賽道，要超過他的成績；brief 是第一次來，先不用選；duel 有值是正在和朋友對戰。 */
export function Boards({ engine, save, rival, goal, duel, brief }: { engine: Engine; save: SaveData; rival: Challenge | null; goal: CourseInvite | null; duel: DuelScene | null; brief: boolean }) {
  const go = useRef<HTMLButtonElement>(null)
  const { card, setCard, toggle, close } = useCard<'course' | 'board' | 'records'>()
  const { event } = engine.track!, { streak, today } = engine
  const board = findBoard(save.board), natural = NATURAL[board.sport][event.kind], best = save.races[raceKey(event.id, board.id)]
  const races = useMemo(() => keptRaces(save, event.id), [save, event.id])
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
    <>
    <main className={`map pit${brief ? ' first' : ''}${duel ? ' dueling' : ''}`} ref={root}>
      <h1>{duel ? say.boards.withFriend : versus ? say.common.duel : say.common.race}</h1>
      <button className="round pit-top" aria-label={duel ? say.boards.leaveRoom : say.common.home} title={duel ? say.boards.leaveRoom : say.common.home} onClick={duel ? engine.leaveDuel : engine.toMenu}><Icon name="back" /></button>
      <div className="pit-tools">
        {!brief && <button className="round" aria-label={say.boards.sky(SKIES[sky][1])} title={say.boards.sky(SKIES[sky][1])} onClick={() => engine.setSky(SKIES[(sky + 1) % SKIES.length][0])}><Icon name={save.sky} /></button>}
        <button className="round" aria-label={say.boards.about} title={say.boards.about} aria-expanded={card === 'course'} onClick={() => toggle('course')}><Icon name="info" size={30} /></button>
      </div>
      {rival ? <Waiting engine={engine} rival={rival} /> : goal && !duel ? (
        <div className="versus">
          <b>{say.boards.invited(goal.name)}</b><strong>{stopwatch(goal.time)}</strong><small>{say.boards.beatThis}</small>
          {!brief && <button onClick={engine.pickCourse}>{say.common.changeCourse}</button>}
        </div>
      ) : !brief && !duel && (
        <fieldset className="courses">
          <legend>{say.boards.course}</legend>
          {engine.courses.map((c) => {
            const day = dayIn(c.id), name = day === null ? say.names.shortEvents[c.id as 'naeba-gs'] : day === today ? say.boards.today : dateOf(day)
            return (
              <label key={c.id}>
                <input type="radio" name="course" aria-label={day === null ? c.name : say.boards.courseOn(name)} checked={c.id === event.id} onChange={() => { setCard(null); engine.chooseCourse(c.id) }} />
                <CourseMap line={lineOf(engine, c)} />
                <b>{name}</b>
                {day === today && streak > 0 && <em aria-label={say.common.streakDays(streak)} title={say.common.streakDays(streak)}><Flame />{streak}</em>}
              </label>
            )
          })}
          {engine.duels && <button className="club" onClick={engine.openLeague}><Icon name="friends" size={26} />{say.league.title}</button>}
        </fieldset>
      )}
      <div className="pit-foot">
        {duel && <Room engine={engine} save={save} duel={duel} />}
        <div className="which">
          <button className="named-board" aria-label={say.boards.chosen(board.name, board.id === natural)} aria-expanded={card === 'board'} onClick={() => toggle('board')}>
            <span><b>{board.name}</b>{best && <small aria-label={say.boards.best}>{stopwatch(best.time)}</small>}</span>
            {board.id === natural && <Star />}
            <i><Icon name="info" size={20} /></i>
          </button>
          {!brief && (
            <SportSwitch engine={engine} sport={board.sport} />
          )}
        </div>
        {brief ? <p className="brief"><Through /><span>{say.boards.between}<small>{say.boards.noNeedToTurnBack(MISS_PENALTY)}</small></span></p> : (
          <fieldset className="rack">
            <legend>{say.boards.board}</legend>
            {boardsOf(board.sport).map((b) => (
              <label key={b.id} title={b.name}>
                <input type="radio" name="board" aria-label={say.boards.option(b.name, b.id === natural)} checked={b === board} onClick={() => { if (b === board) toggle('board') }} onChange={() => engine.chooseBoard(b.id)} />
                <span><BoardArt id={b.id} />{b.id === natural && <em><Star /></em>}</span>
              </label>
            ))}
          </fieldset>
        )}
        <Bank>
          <div className="start">
            {stuck ? <button className="primary" onClick={() => { engine.leaveDuel(); engine.openDuel() }}>{duel.phase === 'trouble' && duel.trouble === 'offline' && !engine.visiting ? say.common.again : say.boards.ownRoom}</button> : duel ? <DuelStart engine={engine} duel={duel} onRecords={races.length ? () => toggle('records') : null} /> : versus ? <button className="primary" autoFocus ref={go} onClick={() => { setCard(null); engine.openDuel() }}>{say.common.findFriend}</button> : <button className="primary" autoFocus ref={go} onClick={engine.launch}>{say.common.go}</button>}
            {(versus || stuck) && <button className="small" aria-label={say.boards.practiseAlone} onClick={stuck ? alone : engine.launch}><Icon name="flag" size={26} />{say.boards.practise}</button>}
            {rival && !brief && <button className="small" onClick={engine.decline}><Icon name="close" size={26} />{say.home.giveUp}</button>}
            {brief && <button className="small" aria-label={say.boards.moreOptions} onClick={() => { setCard(null); engine.showChoices(); go.current?.focus() }}><Icon name="more" size={26} />{say.boards.more}</button>}
            {races.length > 0 && !rival && !goal && !duel && <button className="small" aria-label={say.records.title} aria-haspopup="dialog" onClick={() => toggle('records')}><Icon name="watch" size={26} />{say.records.short}</button>}
          </div>
          <Credits />
        </Bank>
      </div>
      {card === 'course' && <CourseCard engine={engine} onClose={close} />}
      {card === 'board' && <BoardCard engine={engine} save={save} onClose={close} />}
    </main>
    {/* 朋友進房間了就收起來，才看得到「準備好了」 */}
    {card === 'records' && races.length > 0 && !(duel?.phase === 'room' && duel.room.friend) && <Records engine={engine} races={races} name={save.name} onClose={close} />}
    </>
  )
}
