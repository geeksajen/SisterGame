import { useEffect, useState, type ReactNode } from 'react'
import type { Engine } from '../game/engine'
import type { AccountState } from '../game/keeper'
import type { HudStyle, SaveData } from '../game/save'
import type { JumpMode } from '../game/skater'
import { progressOf } from './format'
import { Google, Icon, type IconName } from './icons'
import { useSheet } from './ready'
import { say } from '../text'
import { chooseLanguage, language, LANGUAGE_NAMES, manyLanguages, type Language } from '../text/language'

interface Option<T> { id: T; name: string; icon?: IconName; detail: string }

const JUMPS: Option<JumpMode>[] = [
  { id: 'instant', name: say.settings.instant, icon: 'tap', detail: say.settings.instantHelp },
  { id: 'charge', name: say.settings.charge, icon: 'hold', detail: say.settings.chargeHelp },
]
/** 直拿手機時的操作 */
const GRIPS: Option<'thumb' | 'pads'>[] = [
  { id: 'thumb', name: say.settings.thumb, icon: 'thumb', detail: say.settings.thumbHelp },
  { id: 'pads', name: say.settings.pads, icon: 'pads', detail: say.settings.padsHelp },
]
const HANDS: Option<SaveData['hand']>[] = [
  { id: 'left', name: say.settings.left, icon: 'left', detail: say.settings.leftHelp },
  { id: 'right', name: say.settings.right, icon: 'right', detail: say.settings.rightHelp },
]
const HUDS: Option<HudStyle>[] = [
  { id: 'simple', name: say.settings.simple, icon: 'simple', detail: say.settings.simpleHelp },
  { id: 'pro', name: say.settings.pro, icon: 'pro', detail: say.settings.proHelp },
]
/** 用手指玩時畫面小，儀表比較少 */
const SMALL_HUDS: Option<HudStyle>[] = [
  { ...HUDS[0], detail: say.settings.simpleTouchHelp },
  { ...HUDS[1], detail: say.settings.proTouchHelp },
]

/** 只換這台裝置的，選了就重新載入 */
const LANGUAGES: Option<Language>[] = LANGUAGE_NAMES.map(([id, name]) => ({ id, name, detail: say.settings.languageHelp }))

/** 一行裡選一個。explain 是打開 i 的時候，寫出選的這個是什麼。不用 fieldset：Safari 的 legend 一定自己占一行，排不到左邊。 */
function Row<T extends string>({ name, legend, options, value, explain, onPick }: { name: string; legend: string; options: Option<T>[]; value: T; explain: boolean; onPick: (id: T) => void }) {
  return (
    <div className="row" role="radiogroup" aria-label={legend}>
      <b>{legend}</b>
      <div className="seg">
        {options.map((o) => (
          <label key={o.id}>
            <input type="radio" name={name} checked={value === o.id} onChange={() => onPick(o.id)} />
            {o.icon && <Icon name={o.icon} size={22} />}{o.name}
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
      <section className="panel" role="dialog" aria-modal="true" aria-label={say.common.settings}>
        <header>
          <h2>{helping ? say.settings.how : say.common.settings}</h2>
          {!helping && <button className="round" aria-label={say.common.help} title={say.common.help} aria-pressed={explain} onClick={() => setExplain(!explain)}><Icon name="info" size={28} /></button>}
          <button className="round" aria-label={say.common.close} title={say.common.close} ref={first} onClick={close}><Icon name="close" /></button>
        </header>
        {helping ? help : <div className="rows">
          <Row name="jump" legend={say.settings.jump} options={JUMPS} value={save.jumpMode} explain={explain} onPick={engine.setJumpMode} />
          {engine.touch && <Row name="grip" legend={say.settings.grip} options={GRIPS} value={save.oneHand ? 'thumb' : 'pads'} explain={explain} onPick={(id) => engine.setOneHand(id === 'thumb')} />}
          {engine.touch && save.oneHand && <Row name="hand" legend={say.settings.pauseKey} options={HANDS} value={save.hand} explain={explain} onPick={engine.setHand} />}
          <Row name="hud" legend={say.settings.hud} options={engine.touch ? SMALL_HUDS : HUDS} value={save.hud} explain={explain} onPick={engine.setHud} />
          {/* 滑到一半不能換，重新載入會中斷 */}
          {manyLanguages && !help && <Row name="language" legend={say.settings.language} options={LANGUAGES} value={language} explain={explain} onPick={chooseLanguage} />}
          <div className="switches">
            <Switch on={save.shadow} onFlip={engine.setShadow}>{say.settings.shadow}</Switch>
            <Switch on={!save.muted} onFlip={engine.toggleMute}>{say.settings.sound}</Switch>
            {explain && <small>{say.settings.shadowHelp}</small>}
          </div>
          {engine.accounts && onAccount && (account.email ? (
            <div className="holder">
              <Icon name={account.safe ? 'saved' : 'cloud'} size={26} />
              <span><b>{account.email}</b><small role="status">{progressOf(account)}</small></span>
              <button onClick={onAccount}>{say.settings.account}</button>
            </div>
          ) : <button className="google" onClick={onAccount}><Google />{say.common.google}</button>)}
        </div>}
        {(help || onTeach || onAbout) && (
          <footer>
            {help && <button onClick={() => setHelping(!helping)}>{helping ? say.settings.back : say.settings.how}</button>}
            {onTeach && <button onClick={onTeach}>{say.settings.lesson}</button>}
            {onAbout && <button onClick={onAbout}>{say.about.title}</button>}
          </footer>
        )}
      </section>
    </div>
  )
}
