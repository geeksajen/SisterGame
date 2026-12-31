import { useEffect, useState, type ReactNode } from 'react'
import type { Engine } from '../game/engine'
import type { AccountState } from '../game/keeper'
import type { HudStyle, SaveData } from '../game/save'
import type { JumpMode } from '../game/skater'
import { progressOf } from './format'
import { Google, Icon, type IconName } from './icons'
import { useSheet } from './ready'

interface Option<T> { id: T; name: string; icon: IconName; detail: string }

const JUMPS: Option<JumpMode>[] = [
  { id: 'instant', name: '立即跳', icon: 'tap', detail: '按下去馬上跳，按住跳更高。在雪崩山路，空中輕按左右可調整落點，按住才轉體。' },
  { id: 'charge', name: '蓄力跳', icon: 'hold', detail: '按住蓄力，放開才跳，蓄越久跳越高。' },
]
/** 直拿手機時的操作 */
const GRIPS: Option<'thumb' | 'pads'>[] = [
  { id: 'thumb', name: '單手滑', icon: 'thumb', detail: '直拿時，按住往左右滑是轉彎，往上加速、往下煞車，點一下跳。' },
  { id: 'pads', name: '按鈕', icon: 'pads', detail: '直拿時，兩隻手按畫面上的按鈕，和橫拿一樣。' },
]
const HANDS: Option<SaveData['hand']>[] = [
  { id: 'left', name: '左下', icon: 'left', detail: '用左手拇指滑的人比較好按。' },
  { id: 'right', name: '右下', icon: 'right', detail: '用右手拇指滑的人比較好按。' },
]
const HUDS: Option<HudStyle>[] = [
  { id: 'simple', name: '簡潔', icon: 'simple', detail: '在雪場只看時速、加速、路牌、時間和小地圖。' },
  { id: 'pro', name: '專業', icon: 'pro', detail: '再加上坡度、海拔尺、前方路況、離地高度，以及和最佳時間的差距。' },
]
/** 用手指玩時畫面小，儀表比較少 */
const SMALL_HUDS: Option<HudStyle>[] = [
  { ...HUDS[0], detail: '在雪場只看時速、路牌、時間和小地圖。' },
  { ...HUDS[1], detail: '直拿時下面有儀表：放鬆看加速、坡度，競速看抓地力、立刃和每一彎。再加上和最佳時間的差距。' },
]

/** 一行二選一。explain 是打開 i 的時候，寫出選的這個是什麼。不用 fieldset：Safari 的 legend 一定自己占一行，排不到左邊。 */
function Row<T extends string>({ name, legend, options, value, explain, onPick }: { name: string; legend: string; options: Option<T>[]; value: T; explain: boolean; onPick: (id: T) => void }) {
  return (
    <div className="row" role="radiogroup" aria-label={legend}>
      <b>{legend}</b>
      <div className="seg">
        {options.map((o) => (
          <label key={o.id}>
            <input type="radio" name={name} checked={value === o.id} onChange={() => onPick(o.id)} />
            <Icon name={o.icon} size={22} />{o.name}
          </label>
        ))}
      </div>
      {explain && <small>{options.find((o) => o.id === value)!.detail}</small>}
    </div>
  )
}
const Switch = ({ on, onFlip, children }: { on: boolean; onFlip: (on: boolean) => void; children: ReactNode }) => (
  <label>{children}<input type="checkbox" role="switch" checked={on} onChange={(e) => onFlip(e.target.checked)} /></label>
)

/** 設定：選了馬上生效。onAccount、onTeach、onAbout 是打開別的視窗，滑到一半時沒有這些；help 是滑到一半時才有的操作說明。aside 是放在左邊，看得到角色。 */
export function Settings({ engine, save, account, aside, help, onClose, onAccount, onTeach, onAbout }: {
  engine: Engine; save: SaveData; account: AccountState; aside?: boolean; help?: ReactNode; onClose: () => void; onAccount?: () => void; onTeach?: () => void; onAbout?: () => void
}) {
  const [explain, setExplain] = useState(false), [helping, setHelping] = useState(false), { first, leaving, close } = useSheet(onClose)
  useEffect(() => engine.sheet(!leaving), [engine, leaving])
  return (
    <div className={`veil tune ${aside ? 'aside' : ''} ${leaving ? 'leaving' : ''}`} onClick={(e) => { if (e.target === e.currentTarget) close() }}>
      <section className="panel" role="dialog" aria-modal="true" aria-label="設定">
        <header>
          <h2>{helping ? '怎麼操作' : '設定'}</h2>
          {!helping && <button className="round" aria-label="說明" title="說明" aria-pressed={explain} onClick={() => setExplain(!explain)}><Icon name="info" size={28} /></button>}
          <button className="round" aria-label="關閉" title="關閉" ref={first} onClick={close}><Icon name="close" /></button>
        </header>
        {helping ? help : <div className="rows">
          <Row name="jump" legend="跳躍" options={JUMPS} value={save.jumpMode} explain={explain} onPick={engine.setJumpMode} />
          {engine.touch && <Row name="grip" legend="操作" options={GRIPS} value={save.oneHand ? 'thumb' : 'pads'} explain={explain} onPick={(id) => engine.setOneHand(id === 'thumb')} />}
          {engine.touch && save.oneHand && <Row name="hand" legend="暫停鍵" options={HANDS} value={save.hand} explain={explain} onPick={engine.setHand} />}
          <Row name="hud" legend="儀表" options={engine.touch ? SMALL_HUDS : HUDS} value={save.hud} explain={explain} onPick={engine.setHud} />
          <div className="switches">
            <Switch on={save.shadow} onFlip={engine.setShadow}>自己的影子</Switch>
            <Switch on={!save.muted} onFlip={engine.toggleMute}>音效</Switch>
            {explain && <small>用競速操控時，最快的那一趟會變成影子和你一起滑。</small>}
          </div>
          {engine.accounts && onAccount && (account.email ? (
            <div className="holder">
              <Icon name={account.safe ? 'saved' : 'cloud'} size={26} />
              <span><b>{account.email}</b><small role="status">{progressOf(account)}</small></span>
              <button onClick={onAccount}>帳號</button>
            </div>
          ) : <button className="google" onClick={onAccount}><Google />用 Google 登入</button>)}
        </div>}
        {(help || onTeach || onAbout) && (
          <footer>
            {help && <button onClick={() => setHelping(!helping)}>{helping ? '回到設定' : '怎麼操作'}</button>}
            {onTeach && <button onClick={onTeach}>重新看教學</button>}
            {onAbout && <button onClick={onAbout}>關於這個遊戲</button>}
          </footer>
        )}
      </section>
    </div>
  )
}
