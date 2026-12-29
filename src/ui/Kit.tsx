import { useEffect } from 'react'
import { boardsOf, findBoard } from '../game/carve'
import type { Engine } from '../game/engine'
import type { SaveData } from '../game/save'
import { CROWDS, HANDLINGS, MANNERS, SKIES } from './format'
import { GUIDE } from './guide'
import { Pick, SportPick } from './Pick'
import { useEscape } from './ready'

export const BoardPick = ({ engine, save }: { engine: Engine; save: SaveData }) => (
  <Pick name="board" legend="雪板" options={boardsOf(findBoard(save.board).sport).map((b) => [b.id, b.name])} value={save.board} onPick={engine.chooseBoard} kind="sky three" />
)

/** 「這趟設定」：從首頁點那行設定，或直拿手機選起點時點「更改」打開。選了馬上生效，「完成」只是收起來。 */
export function Kit({ engine, save, onClose }: { engine: Engine; save: SaveData; onClose: () => void }) {
  useEscape(onClose)
  useEffect(() => {
    engine.sheet(true)
    return () => engine.sheet(false)
  }, [engine])
  return (
    <div className="kit-veil" onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <section className="kit-sheet" role="dialog" aria-modal="true" aria-label="這趟設定">
        <header>
          <h2>這趟設定</h2>
          <button autoFocus onClick={onClose}>完成</button>
        </header>
        <h3>滑什麼</h3>
        <SportPick engine={engine} save={save} />
        <h3>操控</h3>
        <fieldset className="manners">
          <legend>操控</legend>
          {HANDLINGS.map(([id, name]) => (
            <label key={id}>
              <input type="radio" name="handling" checked={save.handling === id} onChange={() => engine.setHandling(id)} />
              <b>{name}</b>
              <small>{MANNERS[id]}</small>
            </label>
          ))}
        </fieldset>
        {save.handling === 'race' && (
          <>
            <h3>雪板</h3>
            <BoardPick engine={engine} save={save} />
            <p>{GUIDE[save.board].good}</p>
          </>
        )}
        <h3>天色</h3>
        <Pick name="sky" legend="天色" options={SKIES} value={save.sky} onPick={engine.setSky} />
        <h3>人潮</h3>
        <Pick name="crowd" legend="人潮" options={CROWDS} value={save.crowd} onPick={engine.setCrowd} />
      </section>
    </div>
  )
}
