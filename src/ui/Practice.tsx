import { useEffect, useMemo, useState } from 'react'
import { copyText } from '../copy'
import { warm } from '../depot'
import { findBoard } from '../game/carve'
import { outcome, weakest } from '../game/challenge'
import type { CourseInvite } from '../game/course-link'
import { dayIn } from '../game/daily'
import type { Engine } from '../game/engine'
import type { GateResult } from '../game/gate-mode'
import { MISS_PENALTY } from '../game/gates'
import { feat } from '../game/report'
import type { SaveData } from '../game/save'
import { NameField } from './Duel'
import { stopwatch } from './format'
import { Icon } from './icons'
import { address, courseMessage, margin, messageFor, PHONE, sendToLine, VERDICTS } from './invite'
import { Picture } from './Picture'
import { Bank, Card } from './pit'
import { useEscape, useReady } from './ready'
import { runCard, shootRun, toFile } from './report-card'
import { sendPicture } from './send-picture'
import { useCard } from './use-pit'
import { useShort } from './use-short'
import { say } from '../text'
import { share } from '../track'

/** 自己練習滑完的畫面：時間寫在天上，角色站在雪地裡；其他的收在 i，分享從下面升上來。 */

const FILE = say.practice.file
const Marks = ({ marks }: { marks: string }) => <ol className="marks" aria-label={say.practice.marks}>{[...marks].map((m, i) => <li key={i} className={m} />)}</ol>

/** 這一趟最該先改進的地方。 */
function advice({ record, before, isBest, clean, skidded, falls }: GateResult) {
  if (falls) return say.practice.fell(falls)
  if (record.missed) return say.practice.missed
  if (clean < 0.75) return say.practice.skidded(skidded.toFixed(1))
  const ahead = isBest ? null : before
  const spot = ahead && weakest(record.splits, ahead.splits)
  if (spot) return say.common.gateRange(spot.from, spot.to > record.splits.length - 1 ? null : spot.to, spot.seconds.toFixed(2)) + say.practice.watchGhost
  return say.practice.perfect
}

/** 滑完一趟的成績。goal 是分享這條賽道的朋友，先說輸贏；leaving 是要留給朋友的一趟，最主要的按鈕是傳給他。挑戰朋友的紀錄時是 Podium.tsx 的 RivalResultPanel。 */
export function GateResultPanel({ engine, result, save, goal, leaving }: { engine: Engine; result: GateResult; save: SaveData; goal: CourseInvite | null; leaving: boolean }) {
  const { first, ready } = useReady(), { card, toggle, close } = useCard<'details'>()
  const [photo, setPhoto] = useState<HTMLCanvasElement | null>(null), [picture, setPicture] = useState<string | null>(null)
  const { record, before, isBest, falls } = result, { event } = engine.track!
  const verdict = goal && outcome(record.time, goal.time), dare = () => setPhoto(shootRun(engine))
  const title = feat({ ...record, falls, before: !!before, isBest })
  useEffect(warm, [])
  return (
    <main className="map pit award run-over" aria-label={say.practice.title} onKeyDown={(e) => { if (e.repeat) e.preventDefault() }}>
      <h1>{say.practice.title}</h1>
      <button className="round pit-top" aria-label={say.common.home} title={say.common.home} disabled={!ready} onClick={engine.toMenu}><Icon name="back" /></button>
      <div className="pit-tools"><button className="round" aria-label={say.practice.seeDetails} title={say.practice.details} aria-expanded={card === 'details'} onClick={() => toggle('details')}><Icon name="info" /></button></div>
      <div className="headline">
        <p>{verdict ? VERDICTS[verdict](goal!.name) : title}</p>
        <h2>{stopwatch(record.time)}</h2>
        {goal && verdict !== 'tied' && <p className="margin">{margin(record.time, goal.time, goal.name)}</p>}
      </div>
      <div className="award-foot">
        <div className="course-tag"><b>{event.name}</b><Marks marks={record.marks} /></div>
        <Bank>
          <div className="start">
            <button className="small" disabled={!ready} onClick={engine.openBoards}><Icon name="swap" size={26} />{say.common.changeBoard}</button>
            <button ref={first} className="primary" disabled={!ready} onClick={leaving ? dare : engine.launch}>{leaving ? say.common.dare : goal ? say.practice.rematch : say.practice.again}</button>
            {leaving ? <button className="small" disabled={!ready} onClick={engine.launch}><Icon name="flag" size={26} />{say.practice.againShort}</button>
              : <button className="small" aria-label={say.common.dare} disabled={!ready} onClick={dare}><Icon name="send" size={26} />{say.boards.dare}</button>}
          </div>
        </Bank>
      </div>
      {card === 'details' && <Details engine={engine} result={result} save={save} friend={goal} onClose={close} />}
      {photo && <SendOff engine={engine} photo={photo} result={result} title={title} name={save.name} onPicture={setPicture} onClose={() => setPhoto(null)} />}
      {picture && <Picture url={picture} name={FILE} touch={engine.touch} onClose={() => setPicture(null)} />}
    </main>
  )
}

/** 這一趟滑得怎樣，下一趟該改進哪裡。 */
function Details({ engine, result, save, friend, onClose }: { engine: Engine; result: GateResult; save: SaveData; friend: { name: string; time: number } | null; onClose: () => void }) {
  const { record: { time, missed }, before, isBest } = result, board = findBoard(save.board), daily = dayIn(engine.track!.event.id) !== null
  const gap = before && Math.round((time - before.time) * 100) / 100
  const rows: [string, string][] = [
    ...(friend ? [[say.practice.friendTime(friend.name), stopwatch(friend.time)] as [string, string]] : []),
    [say.practice.gates, missed ? say.common.missedTime(missed, missed * MISS_PENALTY) : say.common.clean],
    [say.practice.topSpeed, say.practice.kilometers(result.topSpeed)],
    [say.practice.carving, say.practice.cleanness(Math.round(result.clean * 100), result.falls)],
    [say.common.coins, `+${result.coins}`],
    ...(daily ? [[say.practice.daily, say.common.streakDays(engine.streak)] as [string, string]] : []),
  ]
  return (
    <Card name="about-duel about-run" label={say.practice.details} onClose={onClose}>
      <h2>{gap === null ? say.practice.firstWith(board.name) : gap === 0 ? say.practice.sameAsBest : isBest ? say.practice.fasterThanBest((-gap).toFixed(2)) : say.practice.slowerThanBest(stopwatch(before!.time), gap.toFixed(2))}</h2>
      <dl className="stats">{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      <p>{advice(result)}</p>
      {engine.duels && <button onClick={engine.findFriend}><Icon name="friends" size={22} />{say.common.findFriend}</button>}
    </Card>
  )
}

/** 分享給朋友：最主要的是傳連結，朋友隨時可以和這一趟的影子比；也可以只傳圖。照片打開時就拍好了，按下去才能馬上傳。 */
function SendOff({ engine, photo, result: { record }, title, name, onPicture, onClose }: { engine: Engine; photo: HTMLCanvasElement; result: GateResult; title: string; name: string; onPicture: (url: string) => void; onClose: () => void }) {
  const { event } = engine.track!, [asking] = useState(!name)
  useEscape(onClose)
  const sheet = useMemo(() => toFile(runCard(photo, { title, time: stopwatch(record.time), course: event.name, marks: record.marks, name }), FILE), [photo, title, record, event, name])
  const run = engine.thisRun, { short, waiting } = useShort(run)
  const invite = () => {
    // 滑太久沒有留下路線，就只傳賽道和成績；沒有影子在等，所以用首頁的小圖
    const site = address(run ? 'dare' : undefined)
    const { words, tail } = run ? messageFor(run, { site, short }) : { words: courseMessage(event.id, record.time, engine.courseLink(record), site), tail: '' }, message = tail ? `${words}\n${tail}` : words
    share(run ? 'dare' : 'course', PHONE && site ? 'line' : 'copy')
    if (PHONE && site) sendToLine(message)
    else void copyText(message).then((done) => engine.tell(done ? 'copied' : { message }))
  }
  return (
    <div className="veil low" onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="panel sheet send-off" role="dialog" aria-modal="true" aria-label={say.practice.toFriend}>
        <h2>{say.practice.toFriend}</h2>
        <button className="shut" aria-label={say.common.close} onClick={onClose}><Icon name="close" /></button>
        <img src={sheet.url} alt={[title, stopwatch(record.time), event.name].join(say.common.comma)} />
        <div className="ways">
          {asking && <NameField engine={engine} name={name} />}
          <p>{say.practice.anytime}</p>
          <button className="primary" disabled={waiting} onClick={invite}><Icon name="flag" size={26} />{say.common.dare}</button>
          <button onClick={() => void sendPicture(sheet, onPicture)}><Icon name="send" size={26} />{say.practice.sendPicture}</button>
        </div>
      </div>
    </div>
  )
}
