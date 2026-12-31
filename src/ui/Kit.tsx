import { useEffect } from 'react'
import type { Engine } from '../game/engine'
import type { SaveData } from '../game/save'
import { CROWDS, SKIES } from './format'
import { Pick, SportPick } from './Pick'
import { useEscape } from './ready'
import { say } from '../text'

/** 「這趟設定」：從首頁點那行設定，或直拿手機選起點時點「更改」打開。選了馬上生效，「完成」只是收起來。 */
export function Kit({ engine, save, onClose }: { engine: Engine; save: SaveData; onClose: () => void }) {
  useEscape(onClose)
  useEffect(() => {
    engine.sheet(true)
    return () => engine.sheet(false)
  }, [engine])
  return (
    <div className="kit-veil" onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <section className="kit-sheet" role="dialog" aria-modal="true" aria-label={say.common.setup}>
        <header>
          <h2>{say.common.setup}</h2>
          <button autoFocus onClick={onClose}>{say.common.done}</button>
        </header>
        <h3>{say.common.ride}</h3>
        <SportPick engine={engine} save={save} />
        <h3>{say.common.sky}</h3>
        <Pick name="sky" legend={say.common.sky} options={SKIES} value={save.sky} onPick={engine.setSky} />
        <h3>{say.common.crowd}</h3>
        <Pick name="crowd" legend={say.common.crowd} options={CROWDS} value={save.crowd} onPick={engine.setCrowd} />
      </section>
    </div>
  )
}
