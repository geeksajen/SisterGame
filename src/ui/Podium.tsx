import { useLayoutEffect, useRef, useState } from 'react'
import { outcome, weakest } from '../game/challenge'
import { AWAY, type DuelState, type End } from '../game/duel'
import type { Engine } from '../game/engine'
import type { GateResult } from '../game/gate-mode'
import { MISS_PENALTY } from '../game/gates'
import { storyOf, type Story } from '../game/report'
import type { Places } from '../game/view/podium'
import { FaceArt } from './faces'
import { stopwatch } from './format'
import { Crown, Icon } from './icons'
import { margin } from './invite'
import { Picture } from './Picture'
import { Bank, Card } from './pit'
import { useReady } from './ready'
import { reportCard, sidesOf, toFile } from './report-card'
import { sendPicture } from './send-picture'
import { useCard } from './use-pit'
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
  const story = match?.mine && match.theirs && storyOf(match.mine, match.theirs, match.n), awarded = !!match?.settled && !!match.mine && match.out !== 'me'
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
      {story?.sulk && places && <Grumble story={story} places={places} />}
      <div className="award-foot">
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
          <div className="start">
            {here && <button className="small" disabled={!awake} onClick={engine.backToRoom}><Icon name="swap" size={26} />{say.common.changeBoard}</button>}
            {here ? <button ref={first} className={ready ? 'primary waiting' : 'primary'} disabled={!awake || !match.settled} aria-pressed={ready} onClick={() => engine.setReady(!ready)}>{ready ? say.podium.wait(friend.name) : say.podium.again}</button>
              : <button ref={first} className="primary" disabled={!awake} onClick={engine.backToRoom}>{say.podium.toRoom}</button>}
            {story && <button className="small" disabled={!awake} onClick={share}><Icon name="send" size={26} />{say.podium.send}</button>}
          </div>
        </Bank>
      </div>
      {card === 'details' && <Details record={record} theirs={theirs} name={name} isBest={result.isBest} onClose={close} />}
      {picture && <Picture url={picture} name={FILE} touch={engine.touch} onClose={() => setPicture(null)} />}
    </main>
  )
}

/** 名牌貼在比分的兩邊；沒有比分時放在正中間。x 是比分的中線。 */
const Name = ({ side, x, name, end, winner = false }: { side: 'left' | 'right' | 'alone'; x: number; name: string; end: End | null; winner?: boolean }) => (
  <div className={`name-tag ${side}${winner ? ' winner' : ''}`} style={{ left: x }}>{winner && <Crown />}<b>{name}</b>{end && <span>{stopwatch(end.time)}</span>}</div>
)

/** 輸的人在雪裡抱怨。 */
const Grumble = ({ story: { words, face }, places: { left, head } }: { story: Story; places: Places }) => (
  <div className="bubble theirs grumble" style={{ left: Math.max(left, 84), top: head }}><span><FaceArt face={face} />{words}</span></div>
)

/** 兩個人每一門過得怎樣，以及輸在哪裡。 */
function Details({ record, theirs, name, isBest, onClose }: { record: End; theirs: End | null; name: string; isBest: boolean; onClose: () => void }) {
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
    </Card>
  )
}
