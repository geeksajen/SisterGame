import { useEffect, useState } from 'react'
import type { Engine } from '../game/engine'
import type { AccountState, VaultTrouble } from '../game/keeper'
import type { SaveData } from '../game/save'
import { progressOf } from './format'
import { Google, Icon } from './icons'
import { address, inLine } from './invite'
import { useEscape } from './ready'

/** 登入、登出和刪除帳號。更衣室、首頁和「我的」共用。 */

const TROUBLES: Record<Exclude<VaultTrouble, 'closed'>, string> = {
  offline: '連不上網路，進度先留在這台裝置，連上以後會自己存。',
  blocked: '瀏覽器擋住了登入視窗。請允許彈出視窗，再按一次。',
  setup: '登入功能還沒設定好，進度先留在這台裝置。',
  expired: '登入過期了，請再登入一次。這台裝置的進度還在。',
  other: '選到另一個帳號了，請選原本的那一個。',
  failed: '沒有成功，進度還在這台裝置。請等一下再試一次。',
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
      <h2>請用瀏覽器打開</h2>
      <p>在聊天軟體裡不能用 Google 登入。改用 Safari 或 Chrome 打開遊戲，就能登入保存進度。{parcel && '現在的成績、金幣和造型會一起帶過去。'}</p>
      {inLine ? <a href={`${address()}?openExternalBrowser=1${parcel}`}>用瀏覽器打開</a> : <p>點畫面角落的選單，選「在瀏覽器中開啟」。</p>}
    </div>
  )
  if (!email) return (
    <div className="account-box">
      <h2>{save.owner ? '再登入一次' : '換手機也不會不見'}</h2>
      <p>登入後，成績、金幣和造型會存到雲端，手機和電腦接著玩。不登入也能玩全部的內容。</p>
      {note}
      <button className="google" disabled={busy === 'opening'} onClick={() => (trouble && busy === null && !keeper.ready ? engine.openAccount() : void keeper.signIn())}>
        <Google />{busy === 'opening' ? '準備中' : busy === 'signing' ? '等你登入，沒出現就再按一次' : trouble && !keeper.ready ? '再試一次' : '用 Google 登入'}
      </button>
      <p>朋友只看得到你取的名字，看不到你的 Google 帳號。</p>
    </div>
  )
  return (
    <div className="account-box">
      <h2>進度存在雲端</h2>
      <p className="member"><Icon name={safe ? 'check' : 'cloud'} /><span><b>{email}</b><small role="status">{progressOf(account)}</small></span></p>
      {note}
      {sure ? (
        <>
          <p><b>要刪除帳號嗎？</b>雲端的進度會刪掉，不能復原。這台裝置上的會留著。</p>
          <div className="pair">
            <button autoFocus onClick={() => setSure(false)}>先不要</button>
            <button disabled={!!busy} onClick={() => { void keeper.erase().then(() => setSure(false)) }}>刪除</button>
          </div>
        </>
      ) : (
        <>
          <div className="pair">
            <button disabled={!!busy} onClick={() => { void keeper.signOut() }}>登出</button>
            <button disabled={!!busy} onClick={() => setSure(true)}>刪除帳號</button>
          </div>
          <p>登出後，這台裝置會從頭開始；再登入就會回來。</p>
        </>
      )}
    </div>
  )
}

/** 首頁和「我的」打開的視窗。 */
export function AccountPanel({ engine, save, account, onClose }: { engine: Engine; save: SaveData; account: AccountState; onClose: () => void }) {
  useEscape(onClose)
  return (
    <div className="veil">
      <div className="panel account" role="dialog" aria-modal="true" aria-label="保存進度">
        <AccountBox engine={engine} save={save} account={account} />
        <button className="shut" aria-label="關閉" autoFocus onClick={onClose}><Icon name="close" /></button>
      </div>
    </div>
  )
}
