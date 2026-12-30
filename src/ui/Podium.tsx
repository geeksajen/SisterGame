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
import { margin, PHONE } from './invite'
import { Bank, Card } from './pit'
import { useEscape, useReady } from './ready'
import { reportCard, sidesOf, toFile } from './report-card'
import { useCard } from './use-pit'

/** 對戰比完的畫面：兩個人站上頒獎台，標題說這一場怎麼贏的；每一門的細節收在 i 裡。 */

const missedIn = ({ missed }: End) => (missed ? `MISS ${missed}，+${missed * MISS_PENALTY} 秒` : '每一門都過了')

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
  const { match, friend, ready, closed } = room, { record } = result, me = engine.getState().save.name || '你'
  const story = match?.mine && match.theirs && storyOf(match.mine, match.theirs, match.n), awarded = !!match?.settled && !!match.mine && match.out !== 'me'
  const { root, places } = useStage(engine, `${awarded}${story?.title.join('')}`)
  if (!match) return null
  const { friend: { name }, theirs, out } = match, here = friend && !closed
  const sides = awarded ? sidesOf(room, me) : null, times = sides && { left: sides.mine === 'left' ? match.mine : theirs, right: sides.mine === 'right' ? match.mine : theirs }
  const title = out === 'me' ? '這一場算棄權' : story ? story.title.join('') : awarded ? '不戰而勝' : `等${name}滑完`
  const gap = story && Math.abs(match.mine!.time - theirs!.time)
  const small = out === 'me' ? `離開或斷線超過 ${AWAY} 秒` : story ? (gap ? `${sides!.right}贏 ${gap.toFixed(2)} 秒` : '兩個人一樣快') : awarded ? `${name}離開了` : `${name}過了 ${match.passed} 門`
  const middle = places ? (places.left + places.right) / 2 : innerWidth / 2
  const share = async () => {
    const sheet = reportCard(engine, story!, sidesOf(room, engine.getState().save.name || '我'))
    if (!sheet) return
    const { file, url } = toFile(sheet, '雪崩快遞戰報.jpg')
    if (!PHONE || !navigator.canShare?.({ files: [file] })) return setPicture(url)
    try {
      await navigator.share({ files: [file] })
    } catch (error) {
      // 自己關掉分享選單不算失敗
      if ((error as Error).name !== 'AbortError') setPicture(url)
    }
  }
  return (
    <main className="map pit award" ref={root} aria-label="對戰結果" onKeyDown={(e) => { if (e.repeat) e.preventDefault() }}>
      <h1>對戰結果</h1>
      <button className="round pit-top" aria-label="離開" title="離開" disabled={!awake} onClick={engine.toMenu}><Icon name="back" /></button>
      <div className="pit-tools"><button className="round" aria-label="看每一門的成績" title="每一門的成績" aria-expanded={card === 'details'} onClick={() => toggle('details')}><Icon name="info" /></button></div>
      <div className="headline"><p>{small}</p><h2>{title}</h2></div>
      {story?.sulk && places && <Grumble story={story} places={places} />}
      <div className="award-foot">
        <div className="names">
          {sides && places ? (
            <>
              {story && <Name side="left" x={middle} name={sides.left} end={times!.left} />}
              {story && <strong className="tally-score" aria-label={`${sides.left} ${sides.score[0]} 勝，${sides.right} ${sides.score[1]} 勝`} style={{ left: middle }}>
                <span className={sides.score[0] > sides.score[1] ? 'more' : ''}>{sides.score[0]}</span>{' : '}<span className={sides.score[1] > sides.score[0] ? 'more' : ''}>{sides.score[1]}</span>
              </strong>}
              <Name side={story ? 'right' : 'alone'} x={middle} name={sides.right} end={times!.right} winner={sides.crowned} />
            </>
          ) : <Name side="alone" x={middle} name={me} end={record} />}
        </div>
        <Bank>
          {!here ? <p className="news" role="status">{name}離開了房間</p> : friend.ready && !ready && <p className="news" role="status">{friend.name}想再來一場！</p>}
          <div className="start">
            {here && <button className="small" disabled={!awake} onClick={engine.backToRoom}><Icon name="swap" size={26} />換雪板</button>}
            {here ? <button ref={first} className={ready ? 'primary waiting' : 'primary'} disabled={!awake || !match.settled} aria-pressed={ready} onClick={() => engine.setReady(!ready)}>{ready ? `等${friend.name}` : '再來一場'}</button>
              : <button ref={first} className="primary" disabled={!awake} onClick={engine.backToRoom}>回到房間</button>}
            {story && <button className="small" disabled={!awake} onClick={share}><Icon name="send" size={26} />傳戰報</button>}
          </div>
        </Bank>
      </div>
      {card === 'details' && <Details record={record} theirs={theirs} name={name} isBest={result.isBest} onClose={close} />}
      {picture && <Picture url={picture} touch={engine.touch} onClose={() => setPicture(null)} />}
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
    <Card name="about-duel" label="每一門的成績" onClose={onClose}>
      <h2>{theirs ? margin(record.time, theirs.time, name) : '每一門的成績'}</h2>
      <ol className="scores">
        {[{ who: '你', end: record as End | null, mine: true }, { who: name, end: theirs, mine: false }].map(({ who, end, mine }) => end && (
          <li key={mine ? 'me' : 'friend'} className={mine ? 'mine' : ''}>
            <b>{who}</b><strong>{stopwatch(end.time)}</strong><small>{missedIn(end)}</small>
            <span className="marks" aria-hidden="true">{[...end.marks].map((m, i) => <i key={i} className={m} />)}</span>
          </li>
        ))}
      </ol>
      {spot && <p>第 {spot.from} 門到{spot.to > record.splits.length - 1 ? '終點' : `第 ${spot.to} 門`}之間慢了 {spot.seconds.toFixed(2)} 秒，差最多。</p>}
      {isBest && <p>這也是你在這條賽道的新紀錄！</p>}
    </Card>
  )
}

/** 不能直接傳圖的時候，把圖放大，讓玩家自己存或複製。 */
function Picture({ url, touch, onClose }: { url: string; touch: boolean; onClose: () => void }) {
  const [copied, setCopied] = useState<boolean | null>(null)
  useEscape(onClose)
  const copy = async () => {
    try {
      // 剪貼簿只收 PNG；先交出去再慢慢轉，Safari 才會答應
      const png = (async () => {
        const image = new Image(), sheet = document.createElement('canvas')
        image.src = url
        await image.decode()
        Object.assign(sheet, { width: image.width, height: image.height })
        sheet.getContext('2d')!.drawImage(image, 0, 0)
        return new Promise<Blob>((done, fail) => sheet.toBlob((blob) => (blob ? done(blob) : fail(new Error('做不出圖')))))
      })()
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })])
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }
  return (
    <div className="veil">
      <div className="panel picture" role="dialog" aria-label="戰報">
        <img src={url} alt="對戰的戰報" />
        <p role="status">{touch ? '長按圖片，就能儲存或傳給朋友' : copied === false ? '瀏覽器不讓遊戲複製，請改用存成圖片' : '複製後，在聊天室按 Ctrl+V 貼上'}</p>
        <div className="actions">
          {!touch && <button className="primary" autoFocus onClick={copy}>{copied ? '複製好了' : '複製圖片'}</button>}
          {!touch && <a className="save" href={url} download="雪崩快遞戰報.jpg">存成圖片</a>}
          <button autoFocus={touch} onClick={onClose}>關閉</button>
        </div>
      </div>
    </div>
  )
}
