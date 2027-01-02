import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { copyText } from '../copy'
import type { Banter, Line } from '../game/banter'
import type { BoardId } from '../game/carve'
import { NAME_LENGTH } from '../game/challenge'
import { dateOf, dayIn } from '../game/daily'
import { AWAY, HOLD, ROOM_LINK, type DuelState, type DuelTrouble } from '../game/duel'
import type { DuelScene, Engine } from '../game/engine'
import type { RaceEvent } from '../game/gates'
import { RESORTS } from '../game/resorts'
import type { SaveData } from '../game/save'
import { BoardArt } from './board-art'
import { FaceArt } from './faces'
import { DISCIPLINES, gear } from './format'
import { Icon } from './icons'
import { address, duelMessage, PHONE, sendToLine } from './invite'
import { tapped } from './taps'
import { placeName, say } from '../text'
import { share } from '../track'

/** 雙人即時對戰的畫面：收到邀請、房間、比賽中。結果在 Podium.tsx。 */

type InRoom = Extract<DuelScene, { phase: 'room' }>

const TROUBLES: Record<DuelTrouble, string> = {
  offline: say.duel.offline,
  gone: say.duel.gone,
  full: say.duel.full,
  version: say.duel.version,
}

function courseOf(event: RaceEvent) {
  const { name } = RESORTS.find((r) => r.id === event.resort)!, day = dayIn(event.id)
  return day === null ? say.common.courseIn(name, placeName(event.run), DISCIPLINES[event.kind]) : say.common.dailyCourse(dateOf(day), name, placeName(event.run), DISCIPLINES[event.kind])
}

/** 首頁：打開了朋友的房間連結。 */
export function DuelInvitation({ duel }: { duel: DuelScene }) {
  if (duel.phase === 'trouble') return <p role="alert">{TROUBLES[duel.trouble]}</p>
  if (duel.phase !== 'invited') return <p role="status">{say.duel.looking}</p>
  return (
    <>
      <h2>{say.duel.invited(duel.from.name)}</h2>
      <p>{courseOf(duel.event)}<small>{say.duel.how}</small></p>
    </>
  )
}

/** 寫自己的名字；離開輸入框時讓房間裡的人看到。 */
export function NameField({ engine, name }: { engine: Engine; name: string }) {
  const [typed, setTyped] = useState(name)
  return (
    <label className="name">
      <span>{say.common.yourName}</span>
      <input
        value={typed} maxLength={NAME_LENGTH * 2} placeholder={say.common.friendsSee} autoComplete="off"
        onChange={(e) => { setTyped(e.target.value); engine.setName(e.target.value) }} onBlur={engine.tellName}
        onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) e.currentTarget.blur() }}
      />
    </label>
  )
}

/** 傳連結給朋友：手機直接打開 LINE 選人，電腦版的 LINE 不支援，所以用複製的。 */
function Invite({ engine, code }: { engine: Engine; code: string }) {
  const [copied, setCopied] = useState<'yes' | 'failed' | null>(null)
  const site = address('duel'), link = `${site}${ROOM_LINK}${code}`
  const message = duelMessage(engine.track!.event.id, `${ROOM_LINK}${code}`, site)
  const line = PHONE && site, copy = async () => {
    share('duel', 'copy')
    setCopied(await copyText(message) ? 'yes' : 'failed')
  }
  return (
    <>
      {line ? (
        <>
          <button className="primary" onClick={() => { share('duel', 'line'); sendToLine(message) }}>{say.common.toLine}</button>
          <button className="small" aria-label={say.duel.copyInvite} onClick={copy}><Icon name={copied === 'yes' ? 'check' : 'copy'} size={26} />{copied === 'yes' ? say.duel.ok : say.duel.copy}</button>
        </>
      ) : <button className="primary" onClick={copy}>{copied === 'yes' ? say.common.copiedToFriend : say.duel.copyInvite}</button>}
      {copied === 'failed' && <input readOnly value={link} aria-label={say.duel.link} autoFocus onFocus={(e) => e.target.select()} />}
    </>
  )
}

const countdown = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`

/** 房間裡的兩個人面對面，以及現在在等什麼。 */
export function Room({ engine, save, duel }: { engine: Engine; save: SaveData; duel: DuelScene }) {
  if (duel.phase === 'trouble') return <p className="room" role="alert">{TROUBLES[duel.trouble]}</p>
  if (duel.phase !== 'room') return <p className="room" role="status">{say.duel.connecting}</p>
  const { room } = duel, { friend, ready } = room
  if (room.closed) return <p className="room" role="alert">{say.duel.closed}</p>
  return (
    <div className="room">
      <Side ready={ready} board={save.board} state={ready ? say.duel.ready : say.duel.notReady}><NameField engine={engine} name={save.name} /></Side>
      <strong aria-hidden="true">VS</strong>
      {friend ? <Side ready={friend.ready && !friend.gone} board={friend.board} state={room.holding !== null ? say.duel.hostBack(countdown(room.holding)) : friend.gone ? say.duel.dropped : friend.ready ? say.duel.ready : say.duel.notReady}><b>{friend.name}</b></Side>
        : <div className="side empty" role="status"><i>?</i><div><b>{say.duel.waiting}</b><small>{say.duel.kept(HOLD / 60)}</small></div></div>}
      {!room.online && <p role="status">{say.common.offline}</p>}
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
export function DuelStart({ engine, duel, onRecords }: { engine: Engine; duel: DuelScene; /** 打開「我的紀錄」；還沒有紀錄是 null */ onRecords: (() => void) | null }) {
  if (duel.phase !== 'room' || duel.room.closed) return null
  const { code, friend, ready } = duel.room
  if (!friend) return (
    <>
      <Invite engine={engine} code={code} />
      {!engine.visiting && (onRecords ? <button className="small" aria-haspopup="dialog" onClick={onRecords}><Icon name="watch" size={26} />{say.records.send}</button>
        : <button className="small" aria-label={say.duel.goAhead} title={say.duel.goAhead} onClick={engine.goAhead}><Icon name="flag" size={26} />{say.duel.goFirst}</button>)}
    </>
  )
  return <button className={ready ? '' : 'primary'} aria-pressed={ready} onClick={() => engine.setReady(!ready)}>{ready ? say.duel.waitReady(friend.name) : say.duel.ready}</button>
}

/** 剛剛誰超過誰。 */
export const Passing = ({ banter: { mine }, name }: { banter: Banter; name: string }) => <div className={`card duel-line ${mine ? 'passing' : 'passed'}`} role="status">{mine ? say.duel.youPassed(name) : say.duel.passedYou(name)}</div>

/** 滑行中：對方滑到第幾門；自己先到時等對方。 */
export function DuelLine({ engine, room: { room, banter }, passed, total, finished }: { engine: Engine; room: InRoom; passed: number; total: number; finished: boolean }) {
  const { match, online } = room
  if (!match) return null
  const { friend: { name }, out } = match, theirs = Math.min(match.passed, total)
  const news = out === 'me' ? say.duel.forfeited : out === 'friend' ? say.duel.friendLeft(name) : !online ? say.common.offline : null
  if (banter && !news && !finished) return <Passing banter={banter} name={name} />
  return (
    <div className="card duel-line">
      {news ?? (match.theirs ? say.duel.friendArrived(name) : say.duel.friendAt(name, theirs, total, !finished && theirs !== passed ? theirs > passed : null))}
      {finished && !match.settled && <button {...tapped(engine.stopWaiting)}>{say.duel.myResult}</button>}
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
  const speech = ({ face, words }: Line) => <span><FaceArt face={face} />{words}</span>
  return (
    <>
      <div className="bubble theirs" ref={theirs}>{speech(banter.friend)}</div>
      <div className="bubble mine" ref={mine}>{speech(banter.me)}</div>
    </>
  )
}

/** 比賽中的選單：比賽不會停。 */
export function DuelPause({ engine, room: { match } }: { engine: Engine; room: DuelState }) {
  return (
    <div className={engine.grip === 'thumb' ? 'veil low' : 'veil'}>
      <div className={engine.grip === 'thumb' ? 'panel pause sheet' : 'panel pause'} role="dialog" aria-label={say.duel.racing}>
        <h2>{say.duel.stillOn}</h2>
        <p>{say.duel.noPause(AWAY)}</p>
        <div className="actions">
          {!match?.mine && <button className={engine.grip === 'thumb' ? 'wide' : ''} onClick={engine.giveUp}>{say.duel.forfeit}</button>}
          <button className="primary" onClick={engine.resume}>{say.common.keepRiding}</button>
        </div>
      </div>
    </div>
  )
}
