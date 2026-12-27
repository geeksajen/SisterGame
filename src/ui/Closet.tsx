import { sportOf } from '../game/carve'
import type { Engine } from '../game/engine'
import { OUTFITS, type Outfit } from '../game/outfits'
import type { SaveData } from '../game/save'
import { number, STANCES } from './format'
import { Pick, SportPick } from './Pick'

function OutfitIcon({ o }: { o: Outfit }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true">
      {o.hatShape === 'bear' && [18, 46].map((x) => <g key={x}><circle cx={x} cy="14" r="7" fill={o.hat} /><circle cx={x} cy="14" r="3.6" fill={o.trim} /></g>)}
      {o.hatShape === 'bunny' && [23, 41].map((x) => <g key={x}><rect x={x - 5} y="-2" width="10" height="24" rx="5" fill={o.hat} /><rect x={x - 2.2} y="2" width="4.4" height="17" rx="2.2" fill={o.trim} /></g>)}
      <path d="M12 64c0-13 8-19 20-19s20 6 20 19z" fill={o.jacket} />
      <circle cx="32" cy="30" r="15" fill="#f2b48c" />
      <path d="M16 27a16 16 0 0 1 32 0z" fill={o.hat} />
      <rect x="14" y="23" width="36" height="6" rx="3" fill={o.trim} />
      {o.hatShape === 'beanie' && <circle cx="32" cy="10" r="5" fill={o.trim} />}
      <rect x="19" y="30" width="26" height="9" rx="4" fill={o.accent} />
      <rect x="21.5" y="32" width="21" height="5" rx="2.5" fill={o.lens} />
      <rect x="20" y="44" width="24" height="7" rx="3.5" fill={o.accent} />
    </svg>
  )
}

/** 更衣室：選雙板或單板，用在雪崩山路撿到的金幣換造型，每種玩法都跟著換。 */
export function Closet({ engine, save }: { engine: Engine; save: SaveData }) {
  return (
    <main className="menu closet">
      <section className="intro">
        <h1>更衣室</h1>
        <p>在雪崩山路撿金幣，就能換新造型。去哪裡滑都會穿著。</p>
        <div className="kit">
          <SportPick engine={engine} save={save} kind="" />
          {sportOf(save.board) === 'board' && <Pick name="stance" legend="哪隻腳在前" options={STANCES} value={save.stance} onPick={engine.setStance} kind="" />}
        </div>
        {sportOf(save.board) === 'board' && <p className="hint">不知道選哪一邊？想像在冰上助跑，再滑出去：伸在前面的那隻腳就放前面。</p>}
        <button className="secondary" autoFocus onClick={engine.toMenu}>回主畫面</button>
      </section>
      <section className="shop">
        <header>
          <h2>造型</h2>
          <span className="wallet"><i className="coin" />{number(save.coins)}</span>
        </header>
        <ul>
          {OUTFITS.map((o) => {
            const owned = save.owned.includes(o.id)
            const worn = save.outfit === o.id
            const short = o.price - save.coins
            return (
              <li key={o.id}>
                <button className="outfit" aria-pressed={worn} disabled={!owned && short > 0} onClick={() => engine.chooseOutfit(o.id)}>
                  <OutfitIcon o={o} />
                  <span>{o.name}</span>
                  <small>
                    {worn ? '穿著中' : owned ? '換上' : short > 0 ? `還差 ${short} 金幣` : <><i className="coin" />{o.price} 購買</>}
                  </small>
                </button>
              </li>
            )
          })}
        </ul>
      </section>
    </main>
  )
}
