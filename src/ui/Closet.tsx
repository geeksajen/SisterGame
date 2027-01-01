import { useEffect, useRef } from 'react'
import { sportOf } from '../game/carve'
import type { Engine } from '../game/engine'
import { findOutfit, OUTFITS, type Outfit } from '../game/outfits'
import type { AccountState } from '../game/keeper'
import type { SaveData } from '../game/save'
import type { Stance } from '../game/skater'
import { AccountBox } from './Account'
import { number, STANCES } from './format'
import { Icon } from './icons'
import { Back, Bank, Card, SportSwitch } from './pit'
import { useCard, usePit } from './use-pit'
import { say } from '../text'
import { Rich } from './Rich'

/** 滑過幾個像素以內算是點一下 */
const TAP = 8
/** 手指滑過一個像素，人轉多少弧度 */
const TWIST = 0.012

/** 整個房間：左右滑轉身，點後面的人試穿他那一套。轉身也有按鈕，造型也有卡片，所以不用讓鍵盤選到。 */
function Room({ engine }: { engine: Engine }) {
  const from = useRef<{ id: number; x: number; y: number; last: number; far: boolean } | null>(null)
  return (
    <div className="closet-room" aria-hidden="true"
      onPointerDown={(e) => {
        if (from.current) return
        e.currentTarget.setPointerCapture(e.pointerId)
        from.current = { id: e.pointerId, x: e.clientX, y: e.clientY, last: e.clientX, far: false }
      }}
      onPointerMove={(e) => {
        const at = from.current
        if (at?.id !== e.pointerId) return
        at.far ||= Math.hypot(e.clientX - at.x, e.clientY - at.y) > TAP
        if (at.far) engine.turnFigure((e.clientX - at.last) * TWIST)
        at.last = e.clientX
      }}
      onPointerUp={(e) => {
        const at = from.current
        if (at?.id !== e.pointerId) return
        from.current = null
        if (!at.far) engine.tapCloset(e.clientX, e.clientY)
      }}
      onPointerCancel={() => { from.current = null }} />
  )
}

/** 一排可以左右滑的卡片：每一套穿在身上的樣子、價錢，還沒看過的標著「新」。 */
function Shelf({ engine, save, shown, onPick }: { engine: Engine; save: SaveData; shown: Outfit; onPick: () => void }) {
  const shelf = useRef<HTMLFieldSetElement>(null), { faces, novel } = engine
  // 選到的那張要看得到整張
  useEffect(() => {
    const list = shelf.current!, card = list.querySelector<HTMLElement>('label:has(:checked)')
    if (!card) return
    const left = card.offsetLeft - (list.clientWidth - card.offsetWidth) / 2
    list.scrollTo({ left, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }, [shown])
  return (
    <fieldset className="rack shelf" ref={shelf}>
      <legend>{say.common.outfit}</legend>
      {OUTFITS.map((o, i) => {
        const owned = save.owned.includes(o.id)
        return (
          <label key={o.id} title={o.name}>
            <input type="radio" name="outfit" aria-label={owned ? o.name : say.closet.priced(o.name, o.price)} checked={o === shown} onChange={() => { onPick(); engine.tryOn(o.id) }} />
            <span className="look">
              <i className="face" style={{ backgroundImage: `url(${faces})`, backgroundSize: `${OUTFITS.length * 100}% 100%`, backgroundPosition: `${(i / (OUTFITS.length - 1)) * 100}% 0` }} />
              {novel.includes(o.id) && <u>{say.closet.fresh}</u>}
              <em>{owned ? o.id === save.outfit ? say.closet.worn : say.closet.owned : <><i className="coin" />{number(o.price)}</>}</em>
            </span>
          </label>
        )
      })}
    </fieldset>
  )
}

/** 從上面看單板：哪隻腳在前面。 */
const Feet = ({ stance }: { stance: Stance }) => (
  <svg className="feet" aria-hidden="true" width="62" height="40" viewBox="0 0 62 40">
    <rect x="1.5" y="11" width="59" height="18" rx="9" />
    {[17, 43].map((x) => <path key={x} className={x < 30 ? 'front' : ''} transform={`translate(${x} 20)${stance === 'goofy' ? ' scale(1 -1)' : ''}`} d="M-5 -13C-5 -18 5 -18 5 -12C5 -6 3.5 -3 3.5 2C3.5 6 5 8 4.5 12C4 17 -4 17 -4.5 12C-5 7 -3.5 5 -4 0C-4.3 -4 -5 -8 -5 -13Z" />)}
  </svg>
)

/** 更衣室：山上的木屋，人站在展示台上。選雙板或單板，用滑雪賺到的金幣換造型，每種玩法都跟著換。還沒買的點一下就能試穿，fitting 是正在試穿的。 */
export function Closet({ engine, save, account, fitting }: { engine: Engine; save: SaveData; account: AccountState; fitting: string | null }) {
  const solo = sportOf(save.board) === 'board', shown = findOutfit(fitting ?? save.outfit), short = shown.price - save.coins
  const { card, setCard, toggle, close } = useCard<'how' | 'account'>(), root = usePit(engine, `${solo}`)
  return (
    <main className="map pit closet" ref={root}>
      <Room engine={engine} />
      <h1>{say.common.closet}</h1>
      <Back engine={engine} leave={engine.leaveCloset} />
      <div className="pit-tools">
        <button className="round" aria-label={say.common.help} title={say.common.help} aria-expanded={card === 'how'} onClick={() => toggle('how')}><Icon name="info" size={30} /></button>
        {engine.accounts && <button className={engine.nudging ? 'round fresh' : 'round'} aria-label={say.common.saveProgress} title={say.common.saveProgress} aria-expanded={card === 'account'} onClick={() => toggle('account')}><Icon name={account.email ? 'cloud' : 'person'} /></button>}
        <span className="wallet" role="status" aria-label={say.closet.wallet(number(save.coins))}><i className="coin" />{number(save.coins)}</span>
      </div>
      {solo && (
        <fieldset className="courses stances">
          <legend>{say.common.boardStance}</legend>
          {STANCES.map(([id, name]) => (
            <label key={id}>
              <input type="radio" name="stance" checked={save.stance === id} onChange={() => { setCard(null); engine.setStance(id) }} />
              <Feet stance={id} />
              <b>{name}</b>
            </label>
          ))}
        </fieldset>
      )}
      <button className="round spin" aria-label={say.closet.turn} title={say.closet.turn} onClick={() => engine.turnFigure(Math.PI)}><Icon name="turn" size={28} /></button>
      <div className="pit-foot">
        <div className="which">
          <p className="named-board" aria-live="polite"><span><b>{shown.name}</b>{fitting && <small>{short > 0 ? say.closet.short(number(short)) : say.closet.trying}</small>}</span></p>
          <SportSwitch engine={engine} sport={solo ? 'board' : 'ski'} onPick={() => setCard(null)} />
        </div>
        <Shelf engine={engine} save={save} shown={shown} onPick={() => setCard(null)} />
        <Bank>
          <div className="start">
            {!fitting ? <button className="primary" autoFocus onClick={engine.leaveCloset}>{say.closet.done}</button>
              : short > 0 ? <button className="primary" onClick={engine.openRoad}>{say.closet.earn}</button>
                : <button className="primary" onClick={engine.buy}><i className="coin" />{say.closet.buy(number(shown.price))}</button>}
          </div>
        </Bank>
      </div>
      {card === 'account' && <Card name="about-closet" label={say.common.saveProgress} onClose={close}><AccountBox engine={engine} save={save} account={account} /></Card>}
      {card === 'how' && (
        <Card name="about-closet" label={say.closet.about} onClose={close}>
          <h2>{say.closet.how}<small>{say.closet.ways}</small></h2>
          <p>{say.closet.tryOn}{say.closet.turnBy}</p>
          {solo && <p><Rich text={say.closet.whichFoot} /></p>}
        </Card>
      )}
    </main>
  )
}
