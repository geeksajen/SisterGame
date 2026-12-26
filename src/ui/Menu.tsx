import { useState } from 'react'
import type { Engine } from '../game/engine'
import { OUTFITS, type Outfit } from '../game/outfits'
import type { SaveData } from '../game/save'
import { Controls } from './Controls'
import { Settings } from './Settings'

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

const MODES = [
  { mode: 'solo', name: '1 人玩', go: '出發送貨', about: '雪崩來了，包裹還是要準時送到。穿過金色投遞圈送貨，別讓身後的雪牆追上你。' },
  { mode: 'duo', name: '2 人比賽', go: '開始比賽', about: '左右各一個畫面，先滑到 2000 公尺的人贏。送貨和特技會補充加速，被雪崩追上會被埋住一下。' },
  { mode: 'resort', name: '雪場自由滑', go: '選雪場', about: '照真實地形做的滑雪場，有苗場和貓魔。選一座雪場，再選一個纜車站出發，沿路自己決定走哪條滑道，滑到山腳再搭纜車上山。沒有雪崩，操控可以選輕鬆或競速。' },
  { mode: 'gates', name: '競速練習', go: '選雪板', about: '在苗場的男子大迴轉賽道照順序穿過旗門，挑戰自己的最快時間。操控換成真的刻滑：按住左右壓刃轉彎，壓過頭會打滑掉速，速度要靠自己留住。' },
] as const

export function Menu({ engine, save }: { engine: Engine; save: SaveData }) {
  const [settings, setSettings] = useState(false)
  const mode = MODES.find((m) => m.mode === save.mode)!
  return (
    <main className="menu">
      <section className="intro">
        <h1>雪崩快遞</h1>
        <fieldset className="players">
          <legend>玩法</legend>
          {MODES.map((m) => (
            <label key={m.mode}>
              <input type="radio" name="mode" checked={m === mode} onChange={() => engine.setMode(m.mode)} />
              {m.name}
            </label>
          ))}
        </fieldset>
        <p>{mode.about}</p>
        <div className="start">
          <button className="primary" autoFocus onClick={engine.start}>{mode.go}</button>
          <button className="secondary" onClick={() => setSettings(true)}>設定</button>
        </div>
        {save.mode === 'solo' && <p className="best">
          {save.best > 0
            ? <>最高得分 <b>{save.best.toLocaleString('zh-TW')}</b>，最遠 <b>{save.bestDistance.toLocaleString('zh-TW')}</b> 公尺</>
            : '還沒有紀錄，滑出你的第一趟吧'}
        </p>}
        <Controls jumpMode={save.jumpMode} mode={save.mode} handling={save.handling} />
      </section>

      <section className="shop">
        <header>
          <h2>更衣室</h2>
          <span className="wallet"><i className="coin" />{save.coins.toLocaleString('zh-TW')}</span>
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
      {settings && <Settings engine={engine} save={save} onClose={() => setSettings(false)} />}
    </main>
  )
}
