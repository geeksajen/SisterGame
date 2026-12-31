import type { ReactNode } from 'react'
import type { Sport } from '../game/carve'
import type { Engine } from '../game/engine'
import { SPORTS } from './format'
import { Icon } from './icons'
import { useEscape } from './ready'
import { say } from '../text'

/** 出發前的畫面（競速練習、雪崩山路、更衣室、我的）共用的東西。排法見 docs/design.md，樣式是 index.css 的 .pit。 */

/** 點 i 才出現的說明。 */
export function Card({ name, label, onClose, children }: { name: string; label: string; onClose: () => void; children: ReactNode }) {
  useEscape(onClose)
  return (
    <section className={`pit-card ${name}`} role="dialog" aria-label={label}>
      {children}
      <button className="shut" aria-label={say.common.close} autoFocus onClick={onClose}><Icon name="close" /></button>
    </section>
  )
}

/** leave 有值就不是回主畫面，而是回到前一個畫面。 */
export const Back = ({ engine, leave }: { engine: Engine; leave?: () => void }) => (
  <button className="round pit-top" aria-label={leave ? say.common.back : say.common.home} title={leave ? say.common.back : say.common.home} onClick={leave ?? engine.toMenu}><Icon name="back" /></button>
)

/** 最下面的雪堆，放最重要的按鈕。 */
export const Bank = ({ children }: { children: ReactNode }) => (
  <div className="pit-bank">
    <svg className="snow" aria-hidden="true" viewBox="0 0 402 22" preserveAspectRatio="none"><path d="M0 18C40 4 78 2 120 10S200 20 250 9S350 2 402 16V22H0Z" /></svg>
    {children}
  </div>
)

export const SportMark = ({ sport }: { sport: Sport }) => (
  <svg aria-hidden="true" width="28" height="28" viewBox="0 0 28 28">
    {sport === 'ski' ? <path className="stroke" d="M5 24L20 5c1-1.3 2.5-1.5 3.5-1M10 26L25 9" /> : <><rect x="9.5" y="1" width="9" height="26" rx="4.5" transform="rotate(40 14 14)" /><path className="gap" d="M8.5 15.5l4 4M15.5 8.5l4 4" /></>}
  </svg>
)

/** 滑雙板還是單板，每種玩法都跟著換。 */
export const SportSwitch = ({ engine, sport, onPick }: { engine: Engine; sport: Sport; onPick?: () => void }) => (
  <fieldset className="sports">
    <legend>{say.common.ride}</legend>
    {SPORTS.map(([id, name]) => (
      <label key={id} title={name}>
        <input type="radio" name="sport" aria-label={name} checked={sport === id} onChange={() => { onPick?.(); engine.setSport(id) }} />
        <SportMark sport={id} />
      </label>
    ))}
  </fieldset>
)
