import { useEffect, useMemo, useState } from 'react'
import { copyText } from '../copy'
import { dateOf, dayIn } from '../game/daily'
import type { Engine } from '../game/engine'
import { findEvent } from '../game/gates'
import type { KeptRace } from '../game/records'
import { RESORTS } from '../game/resorts'
import { BoardArt } from './board-art'
import { lineOf } from './course-line'
import { CourseMap } from './course-map'
import { NameField } from './Duel'
import { DISCIPLINES, gear, stopwatch } from './format'
import { Icon } from './icons'
import { address, messageFor, PHONE, sendToLine } from './invite'
import { useSheet } from './ready'
import { useShort } from './use-short'
import { say } from '../text'
import { share } from '../track'

const titleOf = (event: string, today: number) => {
  const day = dayIn(event)
  return day === null ? say.names.shortEvents[event as 'naeba-gs'] : day === today ? say.boards.today : dateOf(day)
}

/** 我的紀錄：每條賽道最快的一趟，挑一張傳給朋友，不用重滑。打開時先選好第一張，按一下就傳出去。 */
export function Records({ engine, races, name, onClose }: { engine: Engine; races: KeptRace[]; name: string; onClose: () => void }) {
  const { first, leaving, close } = useSheet(onClose)
  useEffect(() => engine.sheet(!leaving), [engine, leaving])
  const [picked, setPicked] = useState(races[0].event), [asking] = useState(!name)
  const chosen = races.find((r) => r.event === picked) ?? races[0], { run } = chosen
  const lines = useMemo(() => new Map(races.map(({ event }) => [event, lineOf(engine, findEvent(event)!)])), [engine, races])
  const site = address('dare'), line = PHONE && !!site, { short, waiting } = useShort(run)
  // 手機要在手指放開的當下打開 LINE，前面不能等
  const send = () => {
    const { words, tail } = messageFor(run, { site, short }), message = `${words}\n${tail}`
    share('dare', line ? 'line' : 'copy')
    if (line) sendToLine(message)
    else void copyText(message).then((done) => engine.tell(done ? 'copied' : { message }))
  }
  return (
    <div className={leaving ? 'veil low records-veil leaving' : 'veil low records-veil'} onClick={(e) => { if (e.target === e.currentTarget) close() }}>
      <section className="panel sheet records" role="dialog" aria-modal="true" aria-label={say.records.title}>
        <h2>{say.records.title}</h2>
        <button className="shut" aria-label={say.common.close} title={say.common.close} onClick={close}><Icon name="close" /></button>
        <div className="kept" role="radiogroup" aria-label={say.records.title}>
          {races.map(({ event: id, run: { board, time }, old }) => {
            const event = findEvent(id)!
            return (
              <label key={id}>
                <input type="radio" name="record" checked={id === chosen.event} onChange={() => setPicked(id)} />
                <CourseMap line={lines.get(id)!} />
                <span>
                  <b>{titleOf(id, engine.today)}</b>
                  <strong>{stopwatch(time)}</strong>
                  <small>{RESORTS.find((r) => r.id === event.resort)!.name}{say.common.dot}{DISCIPLINES[event.kind]}</small>
                  {old && <em>{say.records.old}</em>}
                </span>
                <i role="img" aria-label={gear(board!)} title={gear(board!)}><BoardArt id={board!} /></i>
              </label>
            )
          })}
        </div>
        {asking && <NameField engine={engine} name={name} />}
        <button className="primary" ref={first} aria-disabled={waiting && !!site} onClick={() => { if (!waiting || !site) send() }}>{line ? say.common.toLine : say.share.copyMessage}<small>{titleOf(chosen.event, engine.today)}{say.common.dot}{stopwatch(run.time)}</small></button>
      </section>
    </div>
  )
}
