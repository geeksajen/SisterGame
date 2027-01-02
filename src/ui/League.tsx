import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { boardsOf, findBoard } from '../game/carve'
import { NAME_LENGTH, type Challenge } from '../game/challenge'
import type { Engine, League, LeagueScene } from '../game/engine'
import type { GateResult } from '../game/gate-mode'
import { NATURAL } from '../game/gates'
import { placeOf, prizes, targetOf, type Member } from '../game/league'
import type { Week } from '../game/league-link'
import { findOutfit } from '../game/outfits'
import { storyOf } from '../game/report'
import type { SaveData } from '../game/save'
import { Credits } from './About'
import { BoardArt } from './board-art'
import { CourseCard, Waiting } from './Boards'
import { NameField } from './Duel'
import { FaceArt } from './faces'
import { stopwatch } from './format'
import { Crown, Icon, Star } from './icons'
import { copyText } from '../copy'
import { address, leagueMessage, PHONE, sendToLine } from './invite'
import { Picture } from './Picture'
import { Back, Bank, Card, SportSwitch } from './pit'
import { Details, Grumble, Name } from './Podium'
import { useReady } from './ready'
import { reportCard, sidesAgainst, toFile } from './report-card'
import { sendPicture } from './send-picture'
import { useCard, usePit, useStage } from './use-pit'
import { say } from '../text'
import { share as track } from '../track'

/** 朋友群組每週排名：起點的排名表、滑完名次怎麼變，以及一週結束的頒獎。大家不用同時在線上，追的是前一名的影子。 */

/** 手機直接打開 LINE；電腦是複製，done 是複製好了，按不了複製時 stuck 是要自己選的訊息。 */
function useSend(message: string) {
  const [done, setDone] = useState(false), [stuck, setStuck] = useState(false)
  useEffect(() => {
    if (!done) return
    const id = setTimeout(() => setDone(false), 2500)
    return () => clearTimeout(id)
  }, [done])
  const send = () => {
    const line = PHONE && address()
    track('league', line ? 'line' : 'copy')
    if (line) return sendToLine(message)
    void copyText(message).then((ok) => (ok ? setDone(true) : setStuck(true)))
  }
  return { send, icon: done ? 'check' as const : 'send' as const, label: (text: string) => (done ? say.duel.ok : text), spare: stuck && <input className="to-copy" readOnly value={message} aria-label={say.league.send} autoFocus onFocus={(e) => e.target.select()} /> }
}

/** 名字旁邊的小臉，帽子是他那套造型的顏色。 */
const Head = ({ outfit }: { outfit: string }) => {
  const { jacket, hat } = findOutfit(outfit)
  return <i className="head" style={{ '--hat': hat === '#ffffff' ? jacket : hat } as CSSProperties}><FaceArt face="laugh" /></i>
}

/** 排名表，只能看。自己那一列是金色的，一打開就捲到看得見。 */
function Table({ rows, me }: { rows: readonly Member[]; me: string }) {
  const list = useRef<HTMLOListElement>(null), mine = placeOf(rows, me)
  useEffect(() => {
    // 還沒滑過的人先追最後一名
    const own = list.current?.querySelector<HTMLElement>('.mine') ?? list.current?.querySelector<HTMLElement>('li:last-child')
    if (own) list.current!.scrollTop = own.offsetTop - (list.current!.clientHeight - own.offsetHeight) / 2
  }, [mine, rows.length])
  return rows.length ? (
    <ol ref={list} tabIndex={0} aria-label={say.league.ranking}>
      {rows.map(({ uid, run }, i) => (
        <li key={uid} className={uid === me ? 'mine' : ''}>
          <b className={i ? '' : 'top'} aria-label={say.league.place(i + 1)}>{i + 1}</b><Head outfit={run.outfit} /><span>{run.name}</span><strong>{stopwatch(run.time)}</strong>
        </li>
      ))}
    </ol>
  ) : <p>{say.league.empty}<small>{say.league.nobody}</small></p>
}
const Standings = ({ league, left }: { league: League; left: number }) => (
  <section className="standings" aria-label={say.league.title}>
    <h2><span>{league.group.name}</span><small>{say.league.week(league.week - league.group.made + 1)}{say.common.dot}{say.league.left(left)}</small></h2>
    <Table rows={league.rows} me={league.me} />
  </section>
)

/** 去過的群組，以及開一個新的。 */
const Groups = ({ engine, save, now, onClose }: { engine: Engine; save: SaveData; now: string | null; onClose: () => void }) => (
  <Card name="groups" label={say.league.mine} onClose={onClose}>
    <h2>{say.league.mine}</h2>
    {save.groups.map(({ id, name }) => <button key={id} aria-current={id === now} onClick={() => { onClose(); if (id !== now) void engine.enterLeague(id) }}><span>{name}</span>{id === now && <Icon name="check" size={24} />}</button>)}
    <button className="more" onClick={() => { onClose(); engine.newLeague() }}>{say.league.create}</button>
  </Card>
)

/** 開群組：取名字，第一次來的人順便寫自己的。 */
function Founding({ engine, save, failed }: { engine: Engine; save: SaveData; failed: boolean }) {
  const [name, setName] = useState(''), field = useRef<HTMLInputElement>(null), [nameless] = useState(!save.name), own = useRef<HTMLDivElement>(null)
  const make = () => {
    if (!name.trim()) return field.current!.focus()
    if (!save.name) return own.current!.querySelector<HTMLInputElement>('.name + .name input')!.focus()
    void engine.createLeague(name)
  }
  return (
    <div className="pit-foot" onKeyDown={(e) => e.stopPropagation()}>
      <div className="founding" ref={own}>
        <label className="name">
          <span>{say.league.groupName}</span>
          <input ref={field} value={name} maxLength={NAME_LENGTH * 2} placeholder={say.league.groupHint} autoComplete="off" onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) make() }} />
        </label>
        {nameless && <NameField engine={engine} name={save.name} />}
        <p role={failed ? 'alert' : undefined}>{failed ? say.league.unreached : say.league.how}</p>
      </div>
      <Bank>
        <div className="start"><button className="primary" onClick={make}>{say.league.make}</button></div>
        <Credits />
      </Bank>
    </div>
  )
}

/** 站在這一週的起點：排名、要追的人，以及出發。 */
export function LeagueBoards({ engine, save, scene, rival }: { engine: Engine; save: SaveData; scene: LeagueScene; rival: Challenge | null }) {
  const league = scene.phase === 'open' ? scene : null
  return league?.crowned ? <Ceremony engine={engine} league={league} rows={league.crowned} /> : <Lineup engine={engine} save={save} scene={scene} league={league} rival={rival} />
}

function Lineup({ engine, save, scene, league, rival }: { engine: Engine; save: SaveData; scene: LeagueScene; league: League | null; rival: Challenge | null }) {
  const { card, toggle, close } = useCard<'course' | 'groups'>(), [picking, setPicking] = useState(false), [nameless] = useState(!save.name), field = useRef<HTMLDivElement>(null)
  const root = usePit(engine, `${scene.phase} ${picking} ${!!rival}`)
  const { send, icon, label, spare } = useSend(league ? leagueMessage(say.league.call(league.group.name), league.group.id) : '')
  const board = findBoard(save.board), natural = NATURAL[board.sport][engine.track!.event.kind]
  const go = () => {
    if (!save.name) return field.current!.querySelector('input')!.focus()
    engine.launch()
  }
  return (
    <main className="map pit league" ref={root}>
      <h1>{say.league.title}</h1>
      <Back engine={engine} />
      <div className="pit-tools">
        <button className="round" aria-label={say.boards.about} title={say.boards.about} aria-expanded={card === 'course'} onClick={() => toggle('course')}><Icon name="info" size={30} /></button>
        {save.groups.length > 0 && <button className="round" aria-label={say.league.mine} title={say.league.mine} aria-expanded={card === 'groups'} onClick={() => toggle('groups')}><Icon name="friends" /></button>}
      </div>
      {rival && <Waiting engine={engine} rival={rival} />}
      {scene.phase === 'new' ? <Founding engine={engine} save={save} failed={scene.failed} /> : (
        <div className="pit-foot">
          {league && nameless && !picking && <div className="naming" ref={field} onKeyDown={(e) => e.stopPropagation()}><NameField engine={engine} name={save.name} /></div>}
          {league && !picking && <Standings league={league} left={engine.daysLeft} />}
          {league && picking && <>
            <div className="which"><p className="named-board"><b>{board.name}</b>{board.id === natural && <Star />}</p><SportSwitch engine={engine} sport={board.sport} /></div>
            <fieldset className="rack">
              <legend>{say.boards.board}</legend>
              {boardsOf(board.sport).map((b) => (
                <label key={b.id} title={b.name}>
                  <input type="radio" name="board" aria-label={say.boards.option(b.name, b.id === natural)} checked={b === board} onChange={() => engine.chooseBoard(b.id)} />
                  <span><BoardArt id={b.id} />{b.id === natural && <em><Star /></em>}</span>
                </label>
              ))}
            </fieldset>
          </>}
          {scene.phase === 'reading' && <p className="standings" role="status">{say.duel.connecting}</p>}
          {scene.phase === 'lost' && <p className="standings" role="alert">{scene.missing ? say.league.missing : say.league.unreached}</p>}
          <Bank>
            {spare}
            <div className="start">
              {league && <button className="small" aria-pressed={picking} onClick={() => setPicking(!picking)}><Icon name={picking ? 'friends' : 'swap'} size={26} />{picking ? say.league.ranking : say.common.changeBoard}</button>}
              {league && <button className="primary" autoFocus={!nameless} onClick={go}>{rival ? say.league.chase(rival.name) : say.common.go}</button>}
              {league && <button className="small" onClick={send}><Icon name={icon} size={26} />{label(say.league.invite)}</button>}
              {scene.phase === 'lost' && <button className="primary" autoFocus onClick={() => (scene.missing ? engine.newLeague() : void engine.enterLeague(scene.id))}>{scene.missing ? say.league.create : say.common.again}</button>}
            </div>
            <Credits />
          </Bank>
        </div>
      )}
      {card === 'course' && <CourseCard engine={engine} onClose={close} />}
      {card === 'groups' && <Groups engine={engine} save={save} now={league?.group.id ?? null} onClose={close} />}
    </main>
  )
}

/** 滑完一趟：名次怎麼變、和追的那個人站上頒獎台，接著追下一個。沒有人可以追時自己站上台。 */
export function LeagueResultPanel({ engine, result: { record, isBest, coins }, league, rival }: { engine: Engine; result: GateResult; league: League; rival: Challenge | null }) {
  const { first, ready: awake } = useReady(), { card, toggle, close } = useCard<'details' | 'ranking'>(), [picture, setPicture] = useState<string | null>(null)
  const { rows, me, climb, group, saved } = league, { name } = engine.getState().save, place = placeOf(rows, me), own = place && rows[place - 1], next = targetOf(rows, me)
  const story = rival && storyOf(record, rival, 0), behind = place ? rows[place] : null
  /** 名字前面寫現在第幾名 */
  const ranked = (who: string, n: number | null) => (n ? `${n} ${who}` : who), theirs = rival && rows.findIndex((m) => m.uid !== me && m.run.name === rival.name && m.run.time === rival.time) + 1
  const sides = rival && sidesAgainst(ranked(name || say.podium.you, place), ranked(rival.name, theirs), record.time, rival.time, 'VS')
  const gap = (a: number, b: number) => Math.abs(a - b).toFixed(2)
  const why = climb?.passed ? say.league.passed(climb.passed) : !own ? '' : next ? say.league.behind(next.run.name, gap(own.run.time, next.run.time)) : behind ? say.league.ahead(behind.run.name, gap(own.run.time, behind.run.time)) : say.league.first
  const titled = (lead: () => [string, string]) => (!climb ? ['', stopwatch(record.time)] as [string, string] : climb.to === 1 ? lead() : climb.from === null ? say.league.entered(climb.to) : climb.to < climb.from ? say.league.up(climb.to) : say.league.same(climb.to)), title = titled(say.league.lead)
  const { root, places } = useStage(engine, title.join('')), middle = places ? (places.left + places.right) / 2 : innerWidth / 2
  const { send, icon, label, spare } = useSend(own ? leagueMessage(say.league.told(group.name, place, stopwatch(own.run.time), climb?.passed ?? null), group.id) : leagueMessage(say.league.call(group.name), group.id))
  const share = async () => {
    const mine = name || say.podium.i
    const sheet = reportCard(engine, { title: titled(say.league.leadPicture), why }, rival ? sidesAgainst(mine, rival.name, record.time, rival.time, 'VS') : { left: '', right: mine, score: [0, 0], crowned: place === 1, label: ' ' })
    if (sheet) await sendPicture(toFile(sheet, say.league.file), setPicture)
  }
  const wide = (text: string, act: () => void) => <button ref={first} className="primary" disabled={!awake} onClick={act}>{text}</button>
  return (
    <main className="map pit award rival climbed" ref={root} aria-label={say.league.title} onKeyDown={(e) => { if (e.repeat) e.preventDefault() }}>
      <h1>{say.league.title}</h1>
      <button className="round pit-top" aria-label={say.common.home} title={say.common.home} disabled={!awake} onClick={engine.toMenu}><Icon name="back" /></button>
      <div className="pit-tools">
        <button className="round" aria-label={say.league.ranking} title={say.league.ranking} aria-expanded={card === 'ranking'} onClick={() => toggle('ranking')}><Icon name="friends" /></button>
        <button className="round" aria-label={say.podium.seeRecords} title={say.common.records} aria-expanded={card === 'details'} onClick={() => toggle('details')}><Icon name="info" /></button>
      </div>
      <div className="headline"><p>{why}</p><h2>{title[0] ? say.story.whole(...title) : title[1]}</h2></div>
      {story?.sulk && places && <Grumble story={story} places={places} />}
      <div className="award-foot">
        <div className="names">
          {sides && rival ? <>
            <Name side="left" x={middle} name={sides.left} end={sides.mine === 'left' ? record : rival} />
            <strong className="tally-score" style={{ left: middle }}>VS</strong>
            <Name side="right" x={middle} name={sides.right} end={sides.mine === 'right' ? record : rival} winner={sides.crowned} />
          </> : <Name side="alone" x={middle} name={ranked(name || say.podium.you, place)} end={record} winner={place === 1} />}
        </div>
        <Bank>
          {saved === 'failed' && <p className="news" role="alert">{say.league.unsaved}<button onClick={engine.repost}>{say.common.again}</button></p>}
          {spare}
          <div className="start">
            {next ? <button className="small" disabled={!awake} onClick={send}><Icon name={icon} size={26} />{label(say.league.send)}</button>
              : <button className="small" disabled={!awake} onClick={engine.launch}><Icon name="flag" size={26} />{say.practice.againShort}</button>}
            {next ? wide(say.league.chase(next.run.name), engine.launch) : wide(label(say.league.send), send)}
            <button className="small" disabled={!awake} onClick={share}><Icon name="camera" size={26} />{say.podium.send}</button>
          </div>
        </Bank>
      </div>
      {card === 'details' && <Details record={record} theirs={rival} name={rival?.name ?? ''} isBest={isBest} coins={coins} onClose={close} />}
      {card === 'ranking' && <RankingCard rows={rows} me={me} title={group.name} onClose={close} />}
      {picture && <Picture url={picture} name={say.league.file} touch={engine.touch} onClose={() => setPicture(null)} />}
    </main>
  )
}

const RankingCard = ({ rows, me, title, onClose }: { rows: readonly Member[]; me: string; title: string; onClose: () => void }) => (
  <Card name="ranking" label={say.league.ranking} onClose={onClose}><h2>{title}</h2><div className="standings"><Table rows={rows} me={me} /></div></Card>
)

/** 一週結束：前三名上台，下面是兩個小獎，按下去就滑新的賽道。 */
function Ceremony({ engine, league: { group, week, me }, rows }: { engine: Engine; league: League; rows: Member[] }) {
  const { first, ready: awake } = useReady(), { card, toggle, close } = useCard<'ranking'>(), { root, places } = useStage(engine, 'crown'), [top, second, third] = rows, { gain, runs } = prizes(rows)
  const { send, icon, label, spare } = useSend(leagueMessage(say.league.crowned(group.name, top.run.name, stopwatch(top.run.time)), group.id)), last: Week = week - 1
  return (
    <main className="map pit award rival ceremony" ref={root} aria-label={say.league.title} onKeyDown={(e) => { if (e.repeat) e.preventDefault() }}>
      <h1>{say.league.title}</h1>
      <Back engine={engine} />
      <div className="pit-tools"><button className="round" aria-label={say.league.ranking} title={say.league.ranking} aria-expanded={card === 'ranking'} onClick={() => toggle('ranking')}><Icon name="friends" /></button></div>
      <div className="headline"><p>{group.name}{say.common.dot}{say.league.wasWeek(last - group.made + 1)}</p><h2>{say.league.champion(top.run.name)}</h2></div>
      <div className="award-foot">
        <div className="names">
          {places && [[second, places.left], [top, places.middle!], [third, places.right]].map((spot, i) => {
            const [who, x] = spot as [Member | undefined, number]
            return who && <div key={who.uid} className={who === top ? 'name-tag alone winner' : 'name-tag alone'} style={{ left: x }}>{who === top && <Crown />}<b>{who.run.name}</b><span>{stopwatch(who.run.time)}</span><i className="sr">{say.league.place([2, 1, 3][i])}</i></div>
          })}
        </div>
        <Bank>
          {(gain || runs) && <dl className="prizes">
            {gain && <div><dt>{say.league.gain}</dt><dd>{gain.name}<small>{say.league.gainBy(gain.score.toFixed(2))}</small></dd></div>}
            {runs && <div><dt>{say.league.most}</dt><dd>{runs.name}<small>{say.league.runs(runs.score)}</small></dd></div>}
          </dl>}
          {spare}
          <div className="start">
            <button ref={first} className="primary" disabled={!awake} onClick={engine.leaveCrown}>{say.league.next}</button>
            <button className="small" disabled={!awake} onClick={send}><Icon name={icon} size={26} />{label(say.league.send)}</button>
          </div>
        </Bank>
      </div>
      {card === 'ranking' && <RankingCard rows={rows} me={me} title={say.league.wasWeek(last - group.made + 1)} onClose={close} />}
    </main>
  )
}
