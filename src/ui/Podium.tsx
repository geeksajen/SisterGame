import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { warm } from '../depot'
import { outcome, weakest, type Challenge } from '../game/challenge'
import { AWAY, type DuelState, type End } from '../game/duel'
import type { Engine } from '../game/engine'
import type { GateResult } from '../game/gate-mode'
import { MISS_PENALTY } from '../game/gates'
import { findOutfit } from '../game/outfits'
import { storyOf, type Story } from '../game/report'
import type { Places } from '../game/view/podium'
import { FaceArt } from './faces'
import { number, stopwatch } from './format'
import { Crown, Icon } from './icons'
import { address, darePage, margin, messageFor, PHONE, sendToLine } from './invite'
import { Picture } from './Picture'
import { Bank, Card } from './pit'
import { useReady } from './ready'
import { reportCard, sidesAgainst, sidesOf, toFile } from './report-card'
import { sendPicture } from './send-picture'
import { useCard } from './use-pit'
import { useShort } from './use-short'
import { say } from '../text'

/** 對戰比完的畫面：兩個人站上頒獎台，標題說這一場怎麼贏的；每一門的細節收在 i 裡。 */

const FILE = say.podium.file
const missedIn = ({ missed }: End) => (missed ? say.common.missedTime(missed, missed * MISS_PENALTY) : say.common.clean)

/** 量好標題和名牌之間剩下哪裡，把頒獎台放進去；名牌再站到兩個人的腳下。 */
function useStage(engine: Engine, layout: string) {
  const root = useRef<HTMLElement>(null), [places, setPlaces] = useState<Places | null>(null)
  useLayoutEffect(() => {
    const measure = () => {
      const box = (name: string) => root.current!.querySelector(name)!.getBoundingClientRect()
      const head = box('.headline'), names = box('.names')
      // 橫拿手機很矮，標題放在左邊，人站在它的右邊
      const beside = matchMedia('(orientation: landscape) and (max-height: 430px)').matches
      setPlaces(engine.frameStage({ left: beside ? head.right + 8 : 8, right: innerWidth - 8, top: beside ? 2 : head.bottom + 4, bottom: names.top - 2, width: innerWidth, height: innerHeight }))
    }
    measure()
    const watch = new ResizeObserver(measure)
    watch.observe(root.current!)
    for (const part of root.current!.querySelectorAll('.headline, .award-foot')) watch.observe(part)
    return () => watch.disconnect()
  }, [engine, layout])
  return { root, places }
}

export function DuelResultPanel({ engine, result, room }: { engine: Engine; result: GateResult; room: DuelState }) {
  const { first, ready: awake } = useReady(), { card, toggle, close } = useCard<'details'>(), [picture, setPicture] = useState<string | null>(null)
  const { match, friend, ready, closed } = room, { record } = result, me = engine.getState().save.name || say.podium.you
  const story = match?.mine && match.theirs && storyOf(match.mine, match.theirs, match.n), awarded = !!match?.settled && !!match.mine && match.out !== 'me', { fitting } = engine.getState()
  const { root, places } = useStage(engine, `${awarded}${story?.title.join('')}`)
  if (!match) return null
  const { friend: { name }, theirs, out } = match, here = friend && !closed
  const sides = awarded ? sidesOf(room, me) : null, times = sides && { left: sides.mine === 'left' ? match.mine : theirs, right: sides.mine === 'right' ? match.mine : theirs }
  const title = out === 'me' ? say.podium.forfeited : story ? say.story.whole(...story.title) : awarded ? say.podium.walkover : say.podium.waitFor(name)
  const gap = story && Math.abs(match.mine!.time - theirs!.time)
  const small = out === 'me' ? say.podium.awayTooLong(AWAY) : story ? (gap ? say.podium.wonBy(sides!.right, gap.toFixed(2)) : say.podium.bothSame) : awarded ? say.podium.left(name) : say.podium.passed(name, match.passed)
  const middle = places ? (places.left + places.right) / 2 : innerWidth / 2
  const share = async () => {
    const sheet = reportCard(engine, story!, sidesOf(room, engine.getState().save.name || say.podium.i))
    if (!sheet) return
    await sendPicture(toFile(sheet, FILE), setPicture)
  }
  return (
    <main className="map pit award" ref={root} aria-label={say.podium.title} onKeyDown={(e) => { if (e.repeat) e.preventDefault() }}>
      <h1>{say.podium.title}</h1>
      <button className="round pit-top" aria-label={say.podium.leave} title={say.podium.leave} disabled={!awake} onClick={engine.toMenu}><Icon name="back" /></button>
      <div className="pit-tools"><button className="round" aria-label={say.podium.seeRecords} title={say.common.records} aria-expanded={card === 'details'} onClick={() => toggle('details')}><Icon name="info" /></button></div>
      <div className="headline"><p>{small}</p><h2>{title}</h2></div>
      {story?.sulk && places && !fitting && <Grumble story={story} places={places} />}
      <div className="award-foot">
        {story && sides && places && <Borrow engine={engine} crowned={sides.mine === 'left' && sides.crowned} x={places[sides.mine === 'left' ? 'right' : 'left']} name={name} outfit={match.friend.outfit} ready={awake} />}
        <div className="names">
          {sides && places ? (
            <>
              {story && <Name side="left" x={middle} name={sides.left} end={times!.left} />}
              {story && <strong className="tally-score" aria-label={say.podium.score(sides.left, sides.score[0], sides.right, sides.score[1])} style={{ left: middle }}>
                <span className={sides.score[0] > sides.score[1] ? 'more' : ''}>{sides.score[0]}</span>{' : '}<span className={sides.score[1] > sides.score[0] ? 'more' : ''}>{sides.score[1]}</span>
              </strong>}
              <Name side={story ? 'right' : 'alone'} x={middle} name={sides.right} end={times!.right} winner={sides.crowned} />
            </>
          ) : <Name side="alone" x={middle} name={me} end={record} />}
        </div>
        <Bank>
          {!here ? <p className="news" role="status">{say.podium.leftRoom(name)}</p> : friend.ready && !ready && <p className="news" role="status">{say.podium.wantsMore(friend.name)}</p>}
          {fitting ? <Fitting engine={engine} outfit={fitting} /> : <div className="start">
            {here && <button className="small" disabled={!awake} onClick={engine.backToRoom}><Icon name="swap" size={26} />{say.common.changeBoard}</button>}
            {here ? <button ref={first} className={ready ? 'primary waiting' : 'primary'} disabled={!awake || !match.settled} aria-pressed={ready} onClick={() => engine.setReady(!ready)}>{ready ? say.podium.wait(friend.name) : say.podium.again}</button>
              : <button ref={first} className="primary" disabled={!awake} onClick={engine.backToRoom}>{say.podium.toRoom}</button>}
            {story && <button className="small" disabled={!awake} onClick={share}><Icon name="send" size={26} />{say.podium.send}</button>}
          </div>}
        </Bank>
      </div>
      {card === 'details' && <Details record={record} theirs={theirs} name={name} isBest={result.isBest} coins={result.coins} onClose={close} />}
      {picture && <Picture url={picture} name={FILE} touch={engine.touch} onClose={() => setPicture(null)} />}
    </main>
  )
}

/** 和朋友留下的紀錄比完：朋友不在線上，所以沒有房間，贏了就把這一趟傳回去換他挑戰。tries 是第幾次挑戰，以前就贏過是 null。 */
export function RivalResultPanel({ engine, result: { record, isBest, coins }, rival, tries }: { engine: Engine; result: GateResult; rival: Challenge; tries: number | null }) {
  const { first, ready: awake } = useReady(), { card, toggle, close } = useCard<'details'>(), [picture, setPicture] = useState<string | null>(null)
  const { fitting, save: { name } } = engine.getState(), verdict = outcome(record.time, rival.time), won = verdict === 'won', run = engine.thisRun
  // 贏了就先存好；第一次用的人還沒取名字，打開分享視窗才存
  const { short } = useShort(won && name && PHONE ? run : null)
  useEffect(warm, [])
  const story = storyOf(record, rival, tries ?? 0), label = tries === null ? 'VS' : won ? say.podium.wonOn(tries) : say.podium.attempt(tries)
  const sides = sidesAgainst(name || say.podium.you, rival.name, record.time, rival.time, label)
  const { root, places } = useStage(engine, story.title.join('')), middle = places ? (places.left + places.right) / 2 : innerWidth / 2
  const gap = Math.abs(record.time - rival.time)
  const share = async () => {
    const sheet = reportCard(engine, story, sidesAgainst(name || say.podium.i, rival.name, record.time, rival.time, label))
    if (sheet) await sendPicture(toFile(sheet, FILE), setPicture)
  }
  // 有名字的話按一下就打開 LINE；電腦，或還沒取名字，先打開分享視窗
  const answer = () => {
    const site = address(darePage(run!, rival))
    if (!name || !PHONE || !site) return engine.shareThisRun()
    const { words, tail } = messageFor(run!, { site, short, beaten: rival })
    sendToLine(`${words}\n${tail}`)
  }
  const back = won && !!run
  return (
    <main className="map pit award rival" ref={root} aria-label={say.podium.title} onKeyDown={(e) => { if (e.repeat) e.preventDefault() }}>
      <h1>{say.podium.title}</h1>
      <button className="round pit-top" aria-label={say.common.home} title={say.common.home} disabled={!awake} onClick={engine.toMenu}><Icon name="back" /></button>
      <div className="pit-tools"><button className="round" aria-label={say.podium.seeRecords} title={say.common.records} aria-expanded={card === 'details'} onClick={() => toggle('details')}><Icon name="info" /></button></div>
      <div className="headline"><p>{gap ? say.podium.wonBy(sides.right, gap.toFixed(2)) : say.podium.bothSame}</p><h2>{say.story.whole(...story.title)}</h2></div>
      {story.sulk && places && !fitting && <Grumble story={story} places={places} />}
      <div className="award-foot">
        {places && <Borrow engine={engine} crowned={sides.mine === 'left' && sides.crowned} x={places[sides.mine === 'left' ? 'right' : 'left']} name={rival.name} outfit={rival.outfit} ready={awake} />}
        <div className="names">
          <Name side="left" x={middle} name={sides.left} end={sides.mine === 'left' ? record : rival} />
          <strong className="tally-score words" style={{ left: middle }}>{label}</strong>
          <Name side="right" x={middle} name={sides.right} end={sides.mine === 'right' ? record : rival} winner={sides.crowned} />
        </div>
        <Bank>
          {fitting ? <Fitting engine={engine} outfit={fitting} /> : <div className="start">
            {back ? <button className="small" disabled={!awake} onClick={engine.launch}><Icon name="flag" size={26} />{say.practice.againShort}</button>
              : <button className="small" disabled={!awake} onClick={engine.openBoards}><Icon name="swap" size={26} />{say.common.changeBoard}</button>}
            <button ref={first} className="primary" disabled={!awake} onClick={back ? answer : engine.launch}>{back ? say.podium.dareBack(rival.name) : say.practice.rematch}</button>
            <button className="small" disabled={!awake} onClick={share}><Icon name="send" size={26} />{say.podium.send}</button>
          </div>}
        </Bank>
      </div>
      {card === 'details' && <Details record={record} theirs={rival} name={rival.name} isBest={isBest} coins={coins} onClose={close} />}
      {picture && <Picture url={picture} name={FILE} touch={engine.touch} onClose={() => setPicture(null)} />}
    </main>
  )
}

/** 名牌貼在比分的兩邊；沒有比分時放在正中間。x 是比分的中線。 */
const Name = ({ side, x, name, end, winner = false }: { side: 'left' | 'right' | 'alone'; x: number; name: string; end: End | null; winner?: boolean }) => (
  <div className={`name-tag ${side}${winner ? ' winner' : ''}`} style={{ left: x }}>{winner && <Crown />}<b>{name}</b>{end && <span>{stopwatch(end.time)}</span>}</div>
)

/** 朋友腳邊的「試穿」：穿的和自己不同才有。點朋友的人也一樣，鍵盤用按鈕就好。 */
function Borrow({ engine, crowned, x, name, outfit, ready }: { engine: Engine; crowned: boolean; x: number; name: string; outfit: string; ready: boolean }) {
  const { save, fitting } = engine.getState(), { id, name: title } = findOutfit(outfit), pick = () => engine.tryHere(id)
  if (fitting || id === save.outfit) return null
  return (
    <div className={crowned ? 'borrow crowned' : 'borrow'} style={{ left: x }}>
      <button className="who" tabIndex={-1} aria-hidden="true" disabled={!ready} onClick={pick} />
      <button className="try" aria-label={say.podium.tryTheirs(name, title)} title={title} disabled={!ready} onClick={pick}><Icon name="hanger" size={22} />{say.podium.tryOn}</button>
    </div>
  )
}

/** 正在台上試穿：換掉下面那排按鈕，決定要不要就穿這一套。 */
function Fitting({ engine, outfit }: { engine: Engine; outfit: string }) {
  const { save: { owned, coins } } = engine.getState(), { name, price } = findOutfit(outfit), mine = owned.includes(outfit), short = mine ? 0 : price - coins
  const back = () => engine.tryHere(null)
  return (
    <>
      <p className="news" role="status">{name}<small>{short > 0 ? say.closet.short(number(short)) : say.closet.trying}</small></p>
      <div className="start">
        {short > 0 ? <button className="primary" autoFocus onClick={back}>{say.podium.changeBack}</button> : (
          <>
            <button className="small" onClick={back}><Icon name="swap" size={26} />{say.podium.changeBack}</button>
            <button className="primary" autoFocus onClick={engine.keepHere}>{mine ? say.closet.done : <><i className="coin" />{say.closet.buy(number(price))}</>}</button>
          </>
        )}
      </div>
    </>
  )
}

/** 輸的人在雪裡抱怨。 */
const Grumble = ({ story: { words, face }, places: { left, head } }: { story: Story; places: Places }) => (
  <div className="bubble theirs grumble" style={{ left: Math.max(left, 84), top: head }}><span><FaceArt face={face} />{words}</span></div>
)

/** 兩個人每一門過得怎樣，以及輸在哪裡。 */
function Details({ record, theirs, name, isBest, coins, onClose }: { record: End; theirs: End | null; name: string; isBest: boolean; coins: number; onClose: () => void }) {
  const behind = theirs && ['lost', 'close'].includes(outcome(record.time, theirs.time)), spot = behind && weakest(record.splits, theirs.splits)
  return (
    <Card name="about-duel" label={say.common.records} onClose={onClose}>
      <h2>{theirs ? margin(record.time, theirs.time, name) : say.common.records}</h2>
      <ol className="scores">
        {[{ who: say.podium.you, end: record as End | null, mine: true }, { who: name, end: theirs, mine: false }].map(({ who, end, mine }) => end && (
          <li key={mine ? 'me' : 'friend'} className={mine ? 'mine' : ''}>
            <b>{who}</b><strong>{stopwatch(end.time)}</strong><small>{missedIn(end)}</small>
            <span className="marks" aria-hidden="true">{[...end.marks].map((m, i) => <i key={i} className={m} />)}</span>
          </li>
        ))}
      </ol>
      {spot && <p>{say.common.gateRange(spot.from, spot.to > record.splits.length - 1 ? null : spot.to, spot.seconds.toFixed(2))}</p>}
      {isBest && <p>{say.podium.newRecord}</p>}
      <p className="earned"><i className="coin" />{say.common.earned(coins)}</p>
    </Card>
  )
}
