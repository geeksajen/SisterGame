import type { Engine } from '../game/engine'
import { CROWDS } from './format'
import { useEscape } from './ready'
import type { HudStyle, SaveData } from '../game/save'
import type { JumpMode } from '../game/skater'

const JUMPS: { id: JumpMode; name: string; detail: string }[] = [
  { id: 'instant', name: '立即跳', detail: '按下跳躍鍵馬上跳，按住跳更高。空中輕按左右可調整落點，按住才轉體。' },
  { id: 'charge', name: '蓄力跳', detail: '按住跳躍鍵蓄力，放開才跳，蓄越久跳越高。空中按左右就會轉體。' },
]

/** small 是用手指玩時的說明：畫面小，儀表比較少 */
const HUDS: { id: HudStyle; name: string; detail: string; small: string }[] = [
  { id: 'simple', name: '簡潔', detail: '時速、加速、路牌、時間和小地圖。', small: '時速、路牌、時間和小地圖。' },
  { id: 'pro', name: '專業', detail: '再加上坡度、海拔尺、前方路況、離地高度，以及和最佳時間的差距。', small: '再加上和最佳時間的差距。' },
]

const GRIPS = [
  { oneHand: true, name: '單手滑', detail: '按住往左右滑是轉彎，往上加速、往下煞車，點一下跳。' },
  { oneHand: false, name: '按鈕', detail: '兩隻手按畫面上的按鈕，和橫拿一樣。' },
]

const HANDS: { id: SaveData['hand']; name: string; detail: string }[] = [
  { id: 'left', name: '左下角', detail: '用左手拇指滑的人比較好按。' },
  { id: 'right', name: '右下角', detail: '用右手拇指滑的人比較好按。' },
]

/** onTeach 是重新看教學，onAccount 是打開帳號；滑到一半時沒有這兩個選項。 */
export function Settings({ engine, save, onClose, onTeach, onAccount }: { engine: Engine; save: SaveData; onClose: () => void; onTeach?: () => void; onAccount?: () => void }) {
  useEscape(onClose)
  return (
    <div className="veil">
      <div className="panel settings" role="dialog" aria-label="設定">
        <header>
          <h2>設定</h2>
          <span>
            {onTeach && <button onClick={onTeach}>重新看教學</button>}
            {onAccount && <button onClick={onAccount}>保存進度</button>}
          </span>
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
        {engine.touch && (
          <fieldset>
            <legend>直拿手機時</legend>
            {GRIPS.map((g) => (
              <label key={g.name} className="choice">
                <input type="radio" name="grip" checked={save.oneHand === g.oneHand} onChange={() => engine.setOneHand(g.oneHand)} />
                <b>{g.name}</b>
                <small>{g.detail}</small>
              </label>
            ))}
          </fieldset>
        )}
        {engine.touch && save.oneHand && (
          <fieldset>
            <legend>單手滑的暫停鍵</legend>
            {HANDS.map((h) => (
              <label key={h.id} className="choice">
                <input type="radio" name="hand" checked={save.hand === h.id} onChange={() => engine.setHand(h.id)} />
                <b>{h.name}</b>
                <small>{h.detail}</small>
              </label>
            ))}
          </fieldset>
        )}
        <fieldset>
          <legend>雪場的滑行畫面</legend>
          {HUDS.map((h) => (
            <label key={h.id} className="choice">
              <input type="radio" name="hud" value={h.id} checked={save.hud === h.id} onChange={() => engine.setHud(h.id)} />
              <b>{h.name}</b>
              <small>{engine.touch ? h.small : h.detail}</small>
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
          <legend>影子和聲音</legend>
          <label className="choice">
            <input type="checkbox" checked={save.shadow} onChange={(e) => engine.setShadow(e.target.checked)} />
            <b>和自己的影子比</b>
            <small>競速操控時，最快那一趟會變成影子。</small>
          </label>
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
