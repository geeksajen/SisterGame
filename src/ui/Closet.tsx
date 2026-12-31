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

/** 掛在衣架上的一整套：帽子、外套、褲子，顏色和角色身上的一樣。 */
const Hanger = ({ o }: { o: Outfit }) => (
  <svg className="hanger" aria-hidden="true" viewBox="0 0 60 120">
    <path className="hook" d="M30 -3V6" />
    {o.hatShape === 'bear' && [17, 43].map((x) => <g key={x}><circle className="edge" cx={x} cy="13" r="6.5" fill={o.hat} /><circle cx={x} cy="13" r="3" fill={o.trim} /></g>)}
    {o.hatShape === 'bunny' && [22, 38].map((x) => <g key={x}><rect className="edge" x={x - 4.5} y="-2" width="9" height="24" rx="4.5" fill={o.hat} /><rect x={x - 1.8} y="3" width="3.6" height="15" rx="1.8" fill={o.trim} /></g>)}
    {o.hatShape === 'beanie' && <circle className="edge" cx="30" cy="9" r="5" fill={o.trim} />}
    <path className="edge" d="M15 30a15 17 0 0 1 30 0z" fill={o.hat} />
    <rect className="edge" x="13" y="27" width="34" height="7" rx="3.5" fill={o.trim} />
    <path className="edge" d="M18 78h24l2 36H32.5l-2.5-24l-2.5 24H16z" fill={o.pants} />
    <path className="edge" d="M21 41L9 47L3 74l9 3l4-14v21h28V63l4 14l9-3L51 47L39 41z" fill={o.jacket} />
    <path d="M20 56h20M20 65h20M20 74h20" stroke="var(--ink)" strokeOpacity="0.22" strokeWidth="1.8" />
    <path d="M30 46v37" stroke={o.trim} strokeWidth="2.4" />
    <rect className="edge" x="19" y="37" width="22" height="9" rx="4.5" fill={o.accent} />
  </svg>
)

/** 從上面看單板：哪隻腳在前面。 */
const Feet = ({ stance }: { stance: Stance }) => (
  <svg className="feet" aria-hidden="true" width="62" height="40" viewBox="0 0 62 40">
    <rect x="1.5" y="11" width="59" height="18" rx="9" />
    {[17, 43].map((x) => <path key={x} className={x < 30 ? 'front' : ''} transform={`translate(${x} 20)${stance === 'goofy' ? ' scale(1 -1)' : ''}`} d="M-5 -13C-5 -18 5 -18 5 -12C5 -6 3.5 -3 3.5 2C3.5 6 5 8 4.5 12C4 17 -4 17 -4.5 12C-5 7 -3.5 5 -4 0C-4.3 -4 -5 -8 -5 -13Z" />)}
  </svg>
)

/** 更衣室：選雙板或單板，用在雪崩山路撿到的金幣換造型，每種玩法都跟著換。還沒買的點一下就能試穿，fitting 是正在試穿的。 */
export function Closet({ engine, save, account, fitting }: { engine: Engine; save: SaveData; account: AccountState; fitting: string | null }) {
  const solo = sportOf(save.board) === 'board', shown = findOutfit(fitting ?? save.outfit), short = shown.price - save.coins
  const { card, setCard, toggle, close } = useCard<'how' | 'account'>(), root = usePit(engine, `${solo}`)
  return (
    <main className="map pit closet" ref={root}>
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
      <div className="pit-foot">
        <div className="which">
          <p className="named-board" aria-live="polite"><span><b>{shown.name}</b>{fitting && <small>{short > 0 ? say.closet.short(number(short)) : say.closet.trying}</small>}</span></p>
          <SportSwitch engine={engine} sport={solo ? 'board' : 'ski'} onPick={() => setCard(null)} />
        </div>
        <fieldset className="rack clothes">
          <legend>{say.common.outfit}</legend>
          {OUTFITS.map((o) => {
            const owned = save.owned.includes(o.id)
            return (
              <label key={o.id} title={o.name}>
                <input type="radio" name="outfit" aria-label={owned ? o.name : say.closet.priced(o.name, o.price)} checked={o === shown} onChange={() => { setCard(null); engine.tryOn(o.id) }} />
                <span><Hanger o={o} />{!owned && <em><i className="coin" />{o.price}</em>}</span>
              </label>
            )
          })}
        </fieldset>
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
          <h2>{say.closet.how}<small>{say.closet.tryOn}</small></h2>
          {solo && <p><Rich text={say.closet.whichFoot} /></p>}
        </Card>
      )}
    </main>
  )
}
