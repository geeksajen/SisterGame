import { useEffect } from 'react'
import type { Engine } from '../game/engine'
import type { SaveData } from '../game/save'
import type { JumpMode } from '../game/skater'

const JUMPS: { id: JumpMode; name: string; detail: string }[] = [
  { id: 'instant', name: '立即跳', detail: '按下跳躍鍵馬上跳，按住跳更高。空中輕按左右可調整落點，按住才轉體。' },
  { id: 'charge', name: '蓄力跳', detail: '按住跳躍鍵蓄力，放開才跳，蓄越久跳越高。空中按左右就會轉體。' },
]

export function Settings({ engine, save, onClose }: { engine: Engine; save: SaveData; onClose: () => void }) {
  // Esc 只關閉設定；搶在引擎之前攔下，才不會順便解除暫停
  useEffect(() => {
    const close = (e: KeyboardEvent) => {
      if (e.code !== 'Escape') return
      e.stopPropagation()
      onClose()
    }
    addEventListener('keydown', close, true)
    return () => removeEventListener('keydown', close, true)
  }, [onClose])

  return (
    <div className="veil">
      <div className="panel settings" role="dialog" aria-label="設定">
        <h2>設定</h2>
        <fieldset>
          <legend>跳躍方式</legend>
          {JUMPS.map((j) => (
            <label key={j.id} className="choice">
              <input
                type="radio" name="jump" value={j.id} autoFocus={save.jumpMode === j.id}
                checked={save.jumpMode === j.id} onChange={() => engine.setJumpMode(j.id)}
              />
              <b>{j.name}</b>
              <small>{j.detail}</small>
            </label>
          ))}
        </fieldset>
        <fieldset>
          <legend>聲音</legend>
          <label className="choice">
            <input type="checkbox" checked={!save.muted} onChange={engine.toggleMute} />
            <b>播放音效</b>
          </label>
        </fieldset>
        <div className="actions">
          <button className="primary" onClick={onClose}>完成</button>
        </div>
      </div>
    </div>
  )
}
