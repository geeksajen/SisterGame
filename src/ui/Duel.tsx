import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { copyText } from '../copy'
import type { Banter, Line } from '../game/banter'
import type { BoardId } from '../game/carve'
import { NAME_LENGTH, outcome, weakest } from '../game/challenge'
import { dateOf, dayIn } from '../game/daily'
import { AWAY, HOLD, ROOM_LINK, type DuelState, type DuelTrouble, type End } from '../game/duel'
import type { DuelScene, Engine } from '../game/engine'
import type { GateResult } from '../game/gate-mode'
import { MISS_PENALTY, type RaceEvent } from '../game/gates'
import { RESORTS } from '../game/resorts'
import type { SaveData } from '../game/save'
import { BoardArt } from './board-art'
import { FaceArt } from './faces'
import { DISCIPLINES, gear, stopwatch } from './format'
import { Crown, Icon } from './icons'
import { address, inLine, lineShare, margin, PHONE, VERDICTS } from './invite'
import { useReady } from './ready'
import { tapped } from './taps'

/** 雙人即時對戰的畫面：收到邀請、房間、比賽中和結果。 */

type InRoom = Extract<DuelScene, { phase: 'room' }>

const TROUBLES: Record<DuelTrouble, string> = {
  offline: '連不上對戰的房間。請檢查網路，再試一次。',
  gone: '這個房間已經關掉了。要再比的話，重新開一間。',
  full: '房間裡已經有兩個人了。',
  version: '你和朋友的遊戲版本不一樣。兩個人都重新整理網頁，再開一間新的房間。',
}

function courseOf(event: RaceEvent) {
  const { name } = RESORTS.find((r) => r.id === event.resort)!, day = dayIn(event.id)
  return `${day === null ? '' : `${dateOf(day)} 的每日賽道，`}${name}的${event.run}，${DISCIPLINES[event.kind]}`
}

/** 首頁：打開了朋友的房間連結。 */
export function DuelInvitation({ duel }: { duel: DuelScene }) {
  if (duel.phase === 'trouble') return <p role="alert">{TROUBLES[duel.trouble]}</p>
  if (duel.phase !== 'invited') return <p role="status">正在找朋友的房間</p>
  return (
    <>
      <h2>{duel.from.name}找你對戰！</h2>
      <p>{courseOf(duel.event)}<small>兩個人同時出發，看誰先到。雪板可以自己選。</small></p>
    </>
  )
}

/** 寫自己的名字；離開輸入框時讓房間裡的人看到。 */
export function NameField({ engine, name }: { engine: Engine; name: string }) {
  const [typed, setTyped] = useState(name)
  return (
    <label className="name">
      <span>你的名字</span>
      <input
        value={typed} maxLength={NAME_LENGTH * 2} placeholder="朋友會看到這個名字" autoComplete="off"
        onChange={(e) => { setTyped(e.target.value); engine.setName(e.target.value) }} onBlur={engine.tellName}
        onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) e.currentTarget.blur() }}
      />
    </label>
  )
}

/** 傳連結給朋友：手機直接打開 LINE 選人，電腦版的 LINE 不支援，所以用複製的。 */
function Invite({ code }: { code: string }) {
  const [copied, setCopied] = useState<'yes' | 'failed' | null>(null)
  const site = address(), link = `${site}${ROOM_LINK}${code}`
  const message = site ? `來《雪崩快遞》和我對戰！兩個人同時出發，看誰先到。\n${link}` : `來《雪崩快遞》和我對戰！打開遊戲，在主畫面按 Ctrl+V 貼上這段訊息。${link}`
  const line = PHONE && site, copy = async () => setCopied(await copyText(message) ? 'yes' : 'failed')
  return (
    <>
      {line ? (
        <>
          {/* 沒有裝 LINE 時會打開網頁，開在新分頁才不會離開房間 */}
          <button className="primary" onClick={() => { if (inLine) location.href = lineShare(message); else window.open(lineShare(message), '_blank', 'noopener') }}>傳到 LINE</button>
          <button className="small" aria-label="複製邀請連結" onClick={copy}><Icon name={copied === 'yes' ? 'check' : 'copy'} size={26} />{copied === 'yes' ? '好了' : '複製'}</button>
        </>
      ) : <button className="primary" onClick={copy}>{copied === 'yes' ? '複製好了，貼給朋友吧' : '複製邀請連結'}</button>}
      {copied === 'failed' && <input readOnly value={link} aria-label="邀請連結" autoFocus onFocus={(e) => e.target.select()} />}
    </>
  )
}

const countdown = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`

/** 房間裡的兩個人面對面，以及現在在等什麼。 */
export function Room({ engine, save, duel }: { engine: Engine; save: SaveData; duel: DuelScene }) {
  if (duel.phase === 'trouble') return <p className="room" role="alert">{TROUBLES[duel.trouble]}</p>
  if (duel.phase !== 'room') return <p className="room" role="status">正在連線</p>
  const { room } = duel, { friend, ready } = room
  if (room.closed) return <p className="room" role="alert">房間關掉了。要再比的話，請重新開一間。</p>
  return (
    <div className="room">
      <Side ready={ready} board={save.board} state={ready ? '準備好了' : '還沒準備'}><NameField engine={engine} name={save.name} /></Side>
      <strong aria-hidden="true">VS</strong>
      {friend ? <Side ready={friend.ready && !friend.gone} board={friend.board} state={room.holding !== null ? `等房主回來 ${countdown(room.holding)}` : friend.gone ? '暫時斷線' : friend.ready ? '準備好了' : '還沒準備'}><b>{friend.name}</b></Side>
        : <div className="side empty" role="status"><i>?</i><div><b>等朋友加入</b><small>離開後留 {HOLD / 60} 分鐘</small></div></div>}
      {!room.online && <p role="status">網路斷了，正在重新連線</p>}
    </div>
  )
}
/** 其中一個人：名字、用哪塊雪板、準備好了沒。 */
function Side({ ready, board, state, children }: { ready: boolean; board: BoardId; state: string; children: ReactNode }) {
  return (
    <div className={ready ? 'side ready' : 'side'}>
      <i title={gear(board)}><BoardArt id={board} /></i>
      <div>{children}<small>{ready && <Icon name="check" size={16} />}{state}</small></div>
    </div>
  )
}

/** 房間裡最主要的按鈕：先邀請朋友，再按準備好。 */
export function DuelStart({ engine, duel }: { engine: Engine; duel: DuelScene }) {
  if (duel.phase !== 'room' || duel.room.closed) return null
  const { code, friend, ready } = duel.room
  if (!friend) return <Invite code={code} />
  return <button className={ready ? '' : 'primary'} aria-pressed={ready} onClick={() => engine.setReady(!ready)}>{ready ? `等${friend.name}準備，按這裡取消` : '準備好了'}</button>
}

/** 滑行中：對方滑到第幾門；自己先到時等對方。 */
export function DuelLine({ engine, room: { room, banter }, passed, total, finished }: { engine: Engine; room: InRoom; passed: number; total: number; finished: boolean }) {
  const { match, online } = room
  if (!match) return null
  const { friend: { name }, out } = match, theirs = Math.min(match.passed, total)
  const news = out === 'me' ? '你離開太久，這一場算棄權' : out === 'friend' ? `${name}離開了，你可以滑完` : !online ? '網路斷了，正在重新連線' : null
  if (banter && !news && !finished) return <div className={`card duel-line ${banter.mine ? 'passing' : 'passed'}`} role="status">{banter.mine ? `你超過${name}了！` : `${name}超過你了！`}</div>
  return (
    <div className="card duel-line">
      {news ?? (match.theirs ? `${name}抵達終點了！` : `${name}過了 ${theirs}／${total} 門${!finished && theirs !== passed ? (theirs > passed ? '，領先' : '，落後') : ''}`)}
      {finished && !match.settled && <button {...tapped(engine.stopWaiting)}>先看我的成績</button>}
    </div>
  )
}

/** 超車時兩個人各說一句：自己的在頭旁邊，對方的在影子頭上；看不到影子就放在上面。 */
export function BanterBubbles({ engine, banter }: { engine: Engine; banter: Banter }) {
  const mine = useRef<HTMLDivElement>(null), theirs = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    let id = 0, x = 0, y = 0, followed = false
    const place = () => {
      id = requestAnimationFrame(place)
      const head = engine.headSpot, tag = engine.ghostTag, half = theirs.current!.offsetWidth / 2 + 8
      mine.current!.style.transform = `translate(${Math.min(head.x + 42, innerWidth - mine.current!.offsetWidth - 8).toFixed(1)}px, ${head.y.toFixed(1)}px) translateY(-50%)`
      if (tag && !followed) theirs.current!.classList.toggle('follow', followed = true)
      // 影子跑出畫面時，留在最後看到的地方
      if (tag) [x, y] = [Math.min(Math.max(tag.x, half), innerWidth - half), tag.y]
      if (followed) theirs.current!.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, calc(-100% - 38px))`
    }
    place()
    return () => cancelAnimationFrame(id)
  }, [engine])
  const say = ({ face, words }: Line) => <span><FaceArt face={face} />{words}</span>
  return (
    <>
      <div className="bubble theirs" ref={theirs}>{say(banter.friend)}</div>
      <div className="bubble mine" ref={mine}>{say(banter.me)}</div>
    </>
  )
}

/** 比賽中的選單：比賽不會停。 */
export function DuelPause({ engine, room: { match } }: { engine: Engine; room: DuelState }) {
  return (
    <div className={engine.grip === 'thumb' ? 'veil low' : 'veil'}>
      <div className={engine.grip === 'thumb' ? 'panel pause sheet' : 'panel pause'} role="dialog" aria-label="比賽中">
        <h2>比賽還在進行</h2>
        <p>時間不會停。離開或斷線超過 {AWAY} 秒，也算棄權。</p>
        <div className="actions">
          {!match?.mine && <button className={engine.grip === 'thumb' ? 'wide' : ''} onClick={engine.giveUp}>放棄這一場</button>}
          <button className="primary" onClick={engine.resume}>繼續滑</button>
        </div>
      </div>
    </div>
  )
}

const missedIn = ({ missed }: End) => (missed ? `MISS ${missed}，+${missed * MISS_PENALTY} 秒` : '每一門都過了')

/** 比完了：誰贏、差多少、差在哪裡。 */
export function DuelResultPanel({ engine, result, room }: { engine: Engine; result: GateResult; room: DuelState }) {
  const { first, ready: awake } = useReady()
  const { record } = result, { match, friend, ready, closed } = room
  if (!match) return null
  const { friend: { name }, theirs, out } = match, verdict = theirs && outcome(record.time, theirs.time)
  const spot = verdict && (verdict === 'lost' || verdict === 'close') ? weakest(record.splits, theirs!.splits) : null
  const here = friend && !closed
  return (
    <main className="map">
      <section className="chooser finish duel" aria-label="對戰結果" onKeyDown={(e) => { if (e.repeat) e.preventDefault() }}>
        <h1>{out === 'me' ? '這一場算棄權' : out === 'friend' ? `${name}離開了` : verdict ? VERDICTS[verdict](name) : `等${name}滑完`}</h1>
        {verdict ? <p className={`gap ${verdict === 'won' ? 'faster' : verdict === 'tied' ? '' : 'slower'}`}>{margin(record.time, theirs!.time, name)}</p>
          : <p className="gap">{out === 'me' ? `離開或斷線超過 ${AWAY} 秒` : out === 'friend' ? '你滑完了，成績有存下來' : `${name}過了 ${match.passed} 門`}</p>}
        {!here && <p className="news" role="status">{name}離開了房間。</p>}
        {here && friend.ready && !ready && <p className="news" role="status">{friend.name}想再來一場！</p>}
        <ol className="scores">
          {[{ who: '你', end: record as End, mine: true }, { who: name, end: theirs, mine: false }].map(({ who, end, mine }) => (
            <li key={mine ? 'me' : 'friend'} className={`${mine ? 'mine' : ''}${verdict && verdict !== 'tied' && (verdict === 'won') === mine ? ' winner' : ''}`}>
              {verdict && verdict !== 'tied' && (verdict === 'won') === mine && <Crown />}
              <b>{who}</b><strong>{end ? stopwatch(end.time) : out === 'friend' ? '沒有滑完' : '還在滑'}</strong>
              {end && <small>{missedIn(end)}</small>}
              {end && <span className="marks" aria-hidden="true">{[...end.marks].map((m, i) => <i key={i} className={m} />)}</span>}
            </li>
          ))}
        </ol>
        {spot && <p className="advice">第 {spot.from} 門到{spot.to > record.splits.length - 1 ? '終點' : `第 ${spot.to} 門`}之間慢了 {spot.seconds.toFixed(2)} 秒，差最多。</p>}
        {result.isBest && <p className="advice">這也是你在這條賽道的新紀錄！</p>}
        <div className="start">
          {here && <button ref={first} className="primary" disabled={!awake || !match.settled} aria-pressed={ready} onClick={() => engine.setReady(!ready)}>{ready ? `等${friend.name}，按這裡取消` : '再來一場'}</button>}
          <button disabled={!awake} onClick={engine.backToRoom}>{here ? '換雪板' : '回到房間'}</button>
          <button disabled={!awake} onClick={engine.toMenu}>離開</button>
        </div>
      </section>
    </main>
  )
}
