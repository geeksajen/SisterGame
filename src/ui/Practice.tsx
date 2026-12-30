import { useMemo, useState } from 'react'
import { copyText } from '../copy'
import { findBoard } from '../game/carve'
import { outcome, weakest, type Challenge } from '../game/challenge'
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
import { address, courseMessage, margin, PHONE, sendToLine, VERDICTS } from './invite'
import { Picture } from './Picture'
import { Bank, Card } from './pit'
import { useEscape, useReady } from './ready'
import { runCard, shootRun, toFile } from './report-card'
import { sendPicture } from './send-picture'
import { useCard } from './use-pit'

/** 自己練習滑完的畫面：時間寫在天上，角色站在雪地裡；其他的收在 i，分享從下面升上來。 */

const FILE = '雪崩快遞成績.jpg'
const Marks = ({ marks }: { marks: string }) => <ol className="marks" aria-label="每一門：綠色是乾淨，黃色是打滑，紅色是 MISS">{[...marks].map((m, i) => <li key={i} className={m} />)}</ol>

/** 這一趟最該先改進的地方。 */
function advice({ record, before, isBest, clean, skidded, falls }: GateResult, rival: Challenge | null) {
  if (falls) return `滑倒了 ${falls} 次。打滑時身體開始晃，就先放開，站穩了再壓；進彎前慢一點，也比較不會打滑。`
  if (record.missed) return '先求每一門都過：過了這一門，馬上看下一門的旗子，提早轉。'
  if (clean < 0.75) return `打滑了 ${skidded.toFixed(1)} 秒。抓地力快到紅線時就放開左右，速度才留得住。`
  const ahead = rival ? (rival.time < record.time ? rival : null) : isBest ? null : before
  const spot = ahead && weakest(record.splits, ahead.splits)
  if (spot) return `第 ${spot.from} 門到${spot.to > record.splits.length - 1 ? '終點' : `第 ${spot.to} 門`}之間慢了 ${spot.seconds.toFixed(2)} 秒，差最多。下一趟看看影子在這裡怎麼走。`
  return '每一門都過，也滑得很乾淨！接下來在比較直的路段多蹲低，並貼著內側的旗子過。'
}

/** 滑完一趟的成績。rival 是正在挑戰的朋友，goal 是分享這條賽道的朋友；和朋友比時，先說輸贏。 */
export function GateResultPanel({ engine, result, save, rival, goal }: { engine: Engine; result: GateResult; save: SaveData; rival: Challenge | null; goal: CourseInvite | null }) {
  const { first, ready } = useReady(), { card, toggle, close } = useCard<'details'>()
  const [photo, setPhoto] = useState<HTMLCanvasElement | null>(null), [picture, setPicture] = useState<string | null>(null)
  const { record, before, isBest, falls } = result, { event } = engine.track!
  const friend = rival ?? goal, verdict = friend && outcome(record.time, friend.time)
  const title = feat({ ...record, falls, before: !!before, isBest })
  // 贏了挑戰，最想做的是傳回去
  const back = !!rival && verdict === 'won' && engine.canShare
  return (
    <main className="map pit award run-over" aria-label="成績" onKeyDown={(e) => { if (e.repeat) e.preventDefault() }}>
      <h1>成績</h1>
      <button className="round pit-top" aria-label="回主畫面" title="回主畫面" disabled={!ready} onClick={engine.toMenu}><Icon name="back" /></button>
      <div className="pit-tools"><button className="round" aria-label="看這一趟的細節" title="這一趟的細節" aria-expanded={card === 'details'} onClick={() => toggle('details')}><Icon name="info" /></button></div>
      <div className="headline">
        <p>{verdict ? VERDICTS[verdict](friend!.name) : title}</p>
        <h2>{stopwatch(record.time)}</h2>
        {friend && verdict !== 'tied' && <p className="margin">{margin(record.time, friend.time, friend.name)}</p>}
      </div>
      <div className="award-foot">
        <div className="course-tag"><b>{event.name}</b><Marks marks={record.marks} /></div>
        <Bank>
          <div className="start">
            <button className="small" disabled={!ready} onClick={engine.openBoards}><Icon name="swap" size={26} />換雪板</button>
            <button ref={first} className="primary" disabled={!ready} onClick={back ? engine.share : engine.launch}>{back ? '傳回成績' : friend ? '再比一次' : '再滑一次'}</button>
            {back ? <button className="small" disabled={!ready} onClick={engine.launch}><Icon name="flag" size={26} />再滑</button>
              : <button className="small" disabled={!ready} onClick={() => setPhoto(shootRun(engine))}><Icon name="send" size={26} />分享</button>}
          </div>
        </Bank>
      </div>
      {card === 'details' && <Details engine={engine} result={result} save={save} friend={friend} rival={rival} onClose={close} />}
      {photo && <SendOff engine={engine} photo={photo} result={result} title={title} name={save.name} onPicture={setPicture} onClose={() => setPhoto(null)} />}
      {picture && <Picture url={picture} name={FILE} touch={engine.touch} onClose={() => setPicture(null)} />}
    </main>
  )
}

/** 這一趟滑得怎樣，下一趟該改進哪裡。 */
function Details({ engine, result, save, friend, rival, onClose }: { engine: Engine; result: GateResult; save: SaveData; friend: { name: string; time: number } | null; rival: Challenge | null; onClose: () => void }) {
  const { record: { time, missed }, before, isBest } = result, board = findBoard(save.board), daily = dayIn(engine.track!.event.id) !== null
  const gap = before && Math.round((time - before.time) * 100) / 100
  const rows: [string, string][] = [
    ...(friend ? [[`${friend.name}的成績`, stopwatch(friend.time)] as [string, string]] : []),
    ['旗門', missed ? `MISS ${missed}，+${missed * MISS_PENALTY} 秒` : '每一門都過了'],
    ['最高時速', `${result.topSpeed} 公里`],
    ['乾淨刻滑', `${Math.round(result.clean * 100)}%${result.falls ? `，滑倒 ${result.falls} 次` : ''}`],
    ...(daily ? [['每日賽道', `連續滑了 ${engine.streak} 天`] as [string, string]] : []),
  ]
  return (
    <Card name="about-duel about-run" label="這一趟的細節" onClose={onClose}>
      <h2>{gap === null ? `用${board.name}的第一個成績` : gap === 0 ? '和最佳成績一樣快' : isBest ? `比之前的最佳快 ${(-gap).toFixed(2)} 秒` : `比最佳 ${stopwatch(before!.time)} 慢 ${gap.toFixed(2)} 秒`}</h2>
      <dl className="stats">{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      <p>{advice(result, rival)}</p>
      {engine.duels && !rival && <button onClick={engine.findFriend}><Icon name="friends" size={22} />找朋友對戰</button>}
    </Card>
  )
}

/** 分享給朋友：先看到要傳的圖，再選傳圖，或傳連結邀朋友來滑同一條。照片打開時就拍好了，按下去才能馬上傳。 */
function SendOff({ engine, photo, result: { record }, title, name, onPicture, onClose }: { engine: Engine; photo: HTMLCanvasElement; result: GateResult; title: string; name: string; onPicture: (url: string) => void; onClose: () => void }) {
  const { event } = engine.track!, [asking] = useState(!name)
  useEscape(onClose)
  const sheet = useMemo(() => toFile(runCard(photo, { title, time: stopwatch(record.time), course: event.name, marks: record.marks, name }), FILE), [photo, title, record, event, name])
  const invite = () => {
    const site = address(), message = courseMessage(event.id, record.time, engine.courseLink(record), site)
    if (PHONE && site) sendToLine(message)
    else void copyText(message).then((done) => engine.tell(done ? 'copied' : { message }))
  }
  return (
    <div className="veil low" onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="panel sheet send-off" role="dialog" aria-modal="true" aria-label="分享給朋友">
        <h2>分享給朋友</h2>
        <button className="shut" aria-label="關閉" onClick={onClose}><Icon name="close" /></button>
        <img src={sheet.url} alt={`${title}，${stopwatch(record.time)}，${event.name}`} />
        <div className="ways">
          {asking && <NameField engine={engine} name={name} />}
          <button className="primary" onClick={() => void sendPicture(sheet, onPicture)}><Icon name="send" size={26} />傳成績圖</button>
          <button onClick={invite}><Icon name="flag" size={26} />邀朋友來滑這條</button>
          {engine.canShare && <button className="minor" onClick={() => { onClose(); engine.share() }}>向朋友挑戰，附上我的影子</button>}
        </div>
      </div>
    </div>
  )
}
