import { useEffect } from 'react'
import type { Engine } from '../game/engine'
import { CROWDS } from './format'
import type { HudStyle, SaveData } from '../game/save'
import type { JumpMode } from '../game/skater'

const JUMPS: { id: JumpMode; name: string; detail: string }[] = [
  { id: 'instant', name: '立即跳', detail: '按下跳躍鍵馬上跳，按住跳更高。空中輕按左右可調整落點，按住才轉體。' },
  { id: 'charge', name: '蓄力跳', detail: '按住跳躍鍵蓄力，放開才跳，蓄越久跳越高。空中按左右就會轉體。' },
]

const HUDS: { id: HudStyle; name: string; detail: string }[] = [
  { id: 'simple', name: '簡潔', detail: '時速、加速、路牌、時間和小地圖。' },
  { id: 'pro', name: '專業', detail: '再加上坡度、海拔尺、前方路況、離地高度，以及和最佳時間的差距。' },
]

/** onTeach 是重新看教學；滑到一半時沒有這個選項。 */
export function Settings({ engine, save, onClose, onTeach }: { engine: Engine; save: SaveData; onClose: () => void; onTeach?: () => void }) {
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
        <header>
          <h2>設定</h2>
          {onTeach && <button onClick={onTeach}>重新看教學</button>}
        </header>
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
          <legend>雪場的滑行畫面</legend>
          {HUDS.map((h) => (
            <label key={h.id} className="choice">
              <input type="radio" name="hud" value={h.id} checked={save.hud === h.id} onChange={() => engine.setHud(h.id)} />
              <b>{h.name}</b>
              <small>{h.detail}</small>
            </label>
          ))}
        </fieldset>
        <fieldset className="three">
          <legend>雪場人潮 <small>下次出發時生效，有人和清場的最佳時間分開記</small></legend>
          {CROWDS.map(([id, name]) => (
            <label key={id} className="choice">
              <input type="radio" name="crowd" value={id} checked={save.crowd === id} onChange={() => engine.setCrowd(id)} />
              <b>{name}</b>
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
