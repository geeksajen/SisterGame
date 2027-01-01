import { useMemo, useState } from 'react'
import { findBoard, type BoardId } from '../game/carve'
import { dateOf, dayIn } from '../game/daily'
import type { Engine } from '../game/engine'
import { findEvent, layTrack } from '../game/gates'
import { RESORTS } from '../game/resorts'
import type { SaveData } from '../game/save'
import { BoardArt } from './board-art'
import { sketch, TALL, traceTrack, WIDE } from './course-line'
import { DISCIPLINES, stopwatch } from './format'
import { Icon } from './icons'
import { useEscape } from './ready'

/** 示意圖：每條賽道最快的一趟，選一張傳給朋友。 */
export function Records({ engine, save, first, onClose }: { engine: Engine; save: SaveData; first: string | null; onClose: () => void }) {
  useEscape(onClose)
  const runs = useMemo(() => {
    const best = new Map<string, { id: string; board: BoardId; time: number }>()
    for (const [key, { time }] of Object.entries(save.races)) {
      const [id, board] = key.split('+') as [string, BoardId]
      if (!findEvent(id)) continue
      if (!best.has(id) || best.get(id)!.time > time) best.set(id, { id, board, time })
    }
    const order = (id: string) => (id === first ? 1e9 : dayIn(id) ?? 1e8)
    return [...best.values()].sort((a, b) => order(b.id) - order(a.id)).map((r) => {
      const event = findEvent(r.id)!, here = engine.place?.id === event.resort ? engine.place : null
      return { ...r, event, line: here ? traceTrack(layTrack(here, event)) : sketch(event) }
    })
  }, [save.races, engine, first])
  const [picked, setPicked] = useState(runs[0]?.id)
  const chosen = runs.find((r) => r.id === picked)
  return (
    <div className="veil low records-veil" onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <section className="panel sheet records" role="dialog" aria-modal="true" aria-label="我的紀錄">
        <h2>我的紀錄</h2>
        <button className="shut" aria-label="關閉" onClick={onClose}><Icon name="close" /></button>
        <ul>
          {runs.map(({ id, board, time, event, line }) => {
            const day = dayIn(id)
            return (
              <li key={id}><label>
                <input type="radio" name="record" checked={picked === id} onChange={() => setPicked(id)} />
                <svg className="course-map" aria-hidden="true" viewBox={`0 0 ${WIDE} ${TALL}`}><path className="way" d={line.line} /><path className="red" d={line.red} /><path className="blue" d={line.blue} /></svg>
                <div>
                  <b>{day === null ? '男子大迴轉' : day === engine.today ? '今天' : dateOf(day)}</b>
                  <strong>{stopwatch(time)}</strong>
                  <small>{RESORTS.find((r) => r.id === event.resort)!.name}・{DISCIPLINES[event.kind]}</small>
                  {day !== null && day < 9861 && <em>舊手感</em>}
                </div>
                <span title={findBoard(board).name}><BoardArt id={board} /></span>
              </label></li>
            )
          })}
        </ul>
        <button className="primary">傳到 LINE<small>{chosen && `${dayIn(chosen.id) === null ? '男子大迴轉' : dayIn(chosen.id) === engine.today ? '今天' : dateOf(dayIn(chosen.id)!)}・${stopwatch(chosen.time)}`}</small></button>
      </section>
    </div>
  )
}
