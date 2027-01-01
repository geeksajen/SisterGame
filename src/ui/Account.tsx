import { useEffect, useState } from 'react'
import type { Engine } from '../game/engine'
import type { AccountState, VaultTrouble } from '../game/keeper'
import type { SaveData } from '../game/save'
import { progressOf } from './format'
import { Google, Icon } from './icons'
import { address, inLine } from './invite'
import { useEscape } from './ready'
import { say } from '../text'
import { Rich } from './Rich'

/** 登入、登出和刪除帳號。更衣室、首頁和「滑雪護照」共用。 */

const TROUBLES: Record<Exclude<VaultTrouble, 'closed'>, string> = {
  offline: say.account.offline,
  blocked: say.account.blocked,
  setup: say.account.setup,
  expired: say.account.expired,
  other: say.account.other,
  failed: say.account.failed,
}
/** 在聊天軟體裡打開的網頁，Google 不讓登入 */
const BOXED = inLine || /FBA[NV]|Instagram|MicroMessenger/.test(navigator.userAgent)

export function AccountBox({ engine, save, account }: { engine: Engine; save: SaveData; account: AccountState }) {
  const { email, busy, trouble, safe } = account, [sure, setSure] = useState(false), { keeper } = engine
  useEffect(() => {
    if (!BOXED) engine.openAccount()
    return () => engine.keeper.rest()
  }, [engine])
  // 網址要先準備好：點下去才做的話，LINE 不會打開瀏覽器
  const [parcel, setParcel] = useState('')
  useEffect(() => { if (inLine) void engine.packed().then(setParcel) }, [engine])
  const note = trouble && trouble !== 'closed' && <p role="alert"><b>{TROUBLES[trouble]}</b></p>
  if (BOXED) return (
    <div className="account-box">
      <h2>{say.account.useBrowser}</h2>
      <p>{say.account.whyBrowser}{parcel && say.account.bringAlong}</p>
      {inLine ? <a href={`${address()}?openExternalBrowser=1${parcel}`}>{say.account.openBrowser}</a> : <p>{say.account.openMenu}</p>}
    </div>
  )
  if (!email) return (
    <div className="account-box">
      <h2>{save.owner ? say.account.signInAgain : say.account.pitch}</h2>
      <p>{say.account.why}</p>
      {note}
      <button className="google" disabled={busy === 'opening'} onClick={() => (trouble && busy === null && !keeper.ready ? engine.openAccount() : void keeper.signIn())}>
        <Google />{busy === 'opening' ? say.account.preparing : busy === 'signing' ? say.account.waiting : trouble && !keeper.ready ? say.common.again : say.common.google}
      </button>
      <p>{say.account.privacy}</p>
    </div>
  )
  return (
    <div className="account-box">
      <h2>{say.account.inCloud}</h2>
      <p className="member"><Icon name={safe ? 'check' : 'cloud'} /><span><b>{email}</b><small role="status">{progressOf(account)}</small></span></p>
      {note}
      {sure ? (
        <>
          <p><Rich text={say.account.sure} /></p>
          <div className="pair">
            <button autoFocus onClick={() => setSure(false)}>{say.common.notNow}</button>
            <button disabled={!!busy} onClick={() => { void keeper.erase().then(() => setSure(false)) }}>{say.account.erase}</button>
          </div>
        </>
      ) : (
        <>
          <div className="pair">
            <button disabled={!!busy} onClick={() => { void keeper.signOut() }}>{say.account.signOut}</button>
            <button disabled={!!busy} onClick={() => setSure(true)}>{say.account.eraseAccount}</button>
          </div>
          <p>{say.account.afterwards}</p>
        </>
      )}
    </div>
  )
}

/** 首頁和「滑雪護照」打開的視窗。 */
export function AccountPanel({ engine, save, account, onClose }: { engine: Engine; save: SaveData; account: AccountState; onClose: () => void }) {
  useEscape(onClose)
  return (
    <div className="veil">
      <div className="panel account" role="dialog" aria-modal="true" aria-label={say.common.saveProgress}>
        <AccountBox engine={engine} save={save} account={account} />
        <button className="shut" aria-label={say.common.close} autoFocus onClick={onClose}><Icon name="close" /></button>
      </div>
    </div>
  )
}
