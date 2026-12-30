import { useCallback, useRef, useState, type Ref } from 'react'
import { sportOf } from '../game/carve'
import type { Challenge, Trouble } from '../game/challenge'
import type { DuelScene, Engine } from '../game/engine'
import type { Run, Start } from '../game/resort'
import type { RunInvite } from '../game/run-link'
import { RESORTS } from '../game/resorts'
import type { AccountState } from '../game/keeper'
import type { SaveData } from '../game/save'
import { AccountPanel } from './Account'
import { About, Credits } from './About'
import { CROWDS, LEVEL_NAMES, named, number, rig, SKIES, stopwatch } from './format'
import { DuelInvitation, NameField } from './Duel'
import { Kit } from './Kit'
import { manner, placeOf } from './invite'
import { portraitOf } from './portraits'
import { useEscape } from './ready'
import { Stranded } from './Resorts'
import { Settings } from './Settings'
import type { Updater } from '../update'

const TROUBLES: Record<Trouble | 'lost', string> = {
  broken: '這個挑戰不完整，可能是傳送時被截斷了。請朋友按「複製訊息」再傳一次。',
  newer: '這個挑戰是用比較新的遊戲做的。請重新整理網頁，或更新遊戲以後再打開。',
  lost: '這個分享的連結打不開，請朋友再傳一次。',
  gone: '這個挑戰的賽道已經不在了，請朋友再傳一個新的。',
}

/** 要從哪裡滑下去，以及那裡有哪些難度。每一行右邊的按鈕就是換那一行。start 要等雪山準備好才知道；onKit 是點那行設定。 */
function Place({ engine, save, start, stranded, onKit, kitRef }: { engine: Engine; save: SaveData; start: Start | null; stranded: boolean; onKit: () => void; kitRef: Ref<HTMLButtonElement> }) {
  const { name, region } = RESORTS.find((r) => r.id === engine.home)!
  return (
    <>
      <h2><span>{name}<small>日本{region}</small></span>{save.taught && <button className="swap" onClick={engine.openResorts}>換雪場</button>}</h2>
      {stranded ? <Stranded /> : save.taught ? (
        <>
          <button className="tweak" onClick={engine.openStarts}>
            <span>{start ? `從${start.name}出發` : '正在準備雪山'}{start && <span className="grades">{(['easy', 'intermediate', 'advanced'] as const).filter((l) => start.choices.some((r) => r.level === l)).map((l) => <i key={l} className={l}>{LEVEL_NAMES[l]}</i>)}</span>}</span><em>看地圖選</em>
          </button>
          <button className="tweak" ref={kitRef} aria-haspopup="dialog" onClick={onKit}>
            <span>{rig(save.handling === 'race' ? save.board : null, sportOf(save.board) === 'board')}，{named(SKIES, save.sky)}，{save.crowd === 'empty' ? '清場' : `人潮${named(CROWDS, save.crowd)}`}</span><em>更改</em>
          </button>
        </>
      ) : <p>照真實地形做的滑雪場。第一趟從初級道開始，邊滑邊學，大約一分鐘。</p>}
    </>
  )
}

/** 朋友傳來的挑戰。 */
function Invitation({ challenge, start, stranded }: { challenge: Challenge; start?: string; stranded: boolean }) {
  const { name, time } = challenge
  return (
    <>
      <h2>{name}向你挑戰！</h2>
      <p>
        {placeOf(challenge, start)}<b>{stopwatch(time)}</b>
        <small>{manner(challenge)}。{name}的影子會和你一起出發，看誰先到。</small>
      </p>
      {stranded && <Stranded />}
    </>
  )
}

/** 朋友分享的雪道，沒有輸贏。是哪一條要等雪山準備好才知道。 */
function Shared({ invite, run, stranded }: { invite: RunInvite; run: Run | null; stranded: boolean }) {
  return (
    <>
      <h2>{invite.name}邀你一起滑！</h2>
      <p>{RESORTS.find((r) => r.id === invite.resort)!.name}{run ? <>的<strong>{run.name}</strong><span className="grades"><i className={run.level}>{LEVEL_NAMES[run.level]}</i></span></> : '的雪道'}</p>
      {stranded && <Stranded />}
    </>
  )
}

/** 從 LINE 帶過來的進度，收下才算；連結可能是別人傳的，所以要先問。 */
function Parcel({ engine, parcel, onTake }: { engine: Engine; parcel: SaveData; onTake: () => void }) {
  useEscape(engine.dropParcel)
  const starts = new Set(Object.keys(parcel.times).map((key) => key.split('+')[0])).size
  return (
    <div className="veil">
      <div className="panel" role="dialog" aria-modal="true" aria-label="帶過來的進度">
        <h2>把進度帶過來？</h2>
        <dl className="stats">
          {parcel.name && <div><dt>名字</dt><dd>{parcel.name}</dd></div>}
          <div><dt>滑過</dt><dd>{starts} 個起點</dd></div>
          <div><dt>金幣</dt><dd>{number(parcel.coins)}</dd></div>
          <div><dt>造型</dt><dd>{parcel.owned.length} 套</dd></div>
        </dl>
        <div className="actions">
          <button className="primary" autoFocus onClick={onTake}>帶過來</button>
          <button onClick={engine.dropParcel}>不用</button>
        </div>
      </div>
    </div>
  )
}

/** 首頁：人已經站在雪山上，按一下就從那裡滑下去。收到朋友的挑戰時，先顯示挑戰。 */
export function Home({ engine, save, account, scenic, stranded, trouble, invite, duel, parcel, updater }: { engine: Engine; save: SaveData; account: AccountState; scenic: boolean; stranded: boolean; trouble: Trouble | 'lost' | null; /** 朋友分享的雪道 */ invite: RunInvite | null; duel: DuelScene | null; parcel: SaveData | null; updater: Updater | null }) {
  const [settings, setSettings] = useState(false)
  const [about, setAbout] = useState(false)
  const [saving, setSaving] = useState(false)
  const [kit, setKit] = useState(false), tweak = useRef<HTMLButtonElement>(null)
  const closeKit = useCallback(() => {
    setKit(false)
    tweak.current?.focus()
  }, [])
  const { invitation } = engine, { taught } = save
  // 沒玩過的人從朋友的房間來，也可以先學
  const learnable = duel?.phase === 'invited' && !taught
  const start = scenic ? engine.freeRide!.start : null
  const again = start && taught && Object.keys(save.times).some((key) => key === start.id || key.startsWith(`${start.id}+`))
  return (
    <main className="menu home">
      <img className={scenic ? 'cover gone' : 'cover'} src={portraitOf(engine.home)} alt="" decoding="sync" />
      <section className="intro">
        <h1>雪崩快遞</h1>
        {trouble && <p className="trouble" role="alert">{TROUBLES[trouble]}<button onClick={engine.clearTrouble}>知道了</button></p>}
        <div className={invitation || duel || invite ? 'where invited' : 'where'}>
          {duel ? <DuelInvitation duel={duel} /> : invite ? <Shared invite={invite} run={scenic ? engine.freeRide!.safe.run : null} stranded={stranded} /> : invitation ? <Invitation challenge={invitation} start={start?.name} stranded={stranded} /> : <Place engine={engine} save={save} start={start} stranded={stranded} onKit={() => setKit(true)} kitRef={tweak} />}
        </div>
        {duel?.phase === 'invited' && <NameField engine={engine} name={save.name} />}
        {/* 換了內容就重新對準主要的按鈕 */}
        <div className="start" key={duel ? duel.phase : invite ? 'shared' : invitation ? 'invited' : 'own'}>
          {duel ? (
            <>
              {duel.phase === 'invited' && <button className="primary" autoFocus onClick={engine.joinDuel}>加入對戰</button>}
              {learnable ? <button className="secondary" onClick={engine.learnFirst}>先學一分鐘</button> : <button className="secondary" onClick={engine.leaveDuel}>{duel.phase === 'trouble' ? '知道了' : '先不要'}</button>}
            </>
          ) : <>
          <button className="primary" autoFocus onClick={invitation ? engine.accept : engine.go}>{invitation ? '接受挑戰' : again && !invite ? '接著滑' : '開始滑'}</button>
          {invite ? taught ? <button className="secondary" onClick={engine.dropInvite}>先不要</button> : <button className="secondary" onClick={engine.learnFirst}>先學一分鐘</button>
            : invitation && !taught ? <button className="secondary" onClick={engine.learnFirst}>先學一分鐘</button>
            : invitation ? <button className="secondary" onClick={engine.reconsidering ? engine.decline : engine.shelve}>{engine.reconsidering ? '不比了' : '先不要'}</button>
              : null}
          </>}
        </div>
      </section>
      <nav aria-label="其他">
        {duel ? learnable && <button onClick={engine.leaveDuel}>先不要對戰</button> : taught ? (
          <>
            <button onClick={engine.practise}><span>{engine.duels ? '即時對戰' : '競速練習'}{engine.fresh && <em>今天有新賽道</em>}</span><small>{engine.duels ? '和朋友比過旗門' : '過旗門比時間'}</small></button>
            <button onClick={engine.openRoad}>雪崩山路<small>邊送貨邊躲雪崩</small></button>
            <button onClick={engine.openCloset}>更衣室</button>
          </>
        ) : invite ? <button onClick={engine.dropInvite}>先不要</button> : invitation ? <button onClick={engine.reconsidering ? engine.decline : engine.shelve}>{engine.reconsidering ? '不比了' : '先不要挑戰'}</button> : <button onClick={() => engine.setTaught(true)}>我會玩了，跳過教學</button>}
        {!duel && engine.shelved && <button onClick={engine.unshelve}><span className="from">{engine.shelved.name}的挑戰</span><small>還沒比</small></button>}
        {/* 一次只提醒一件事，小視窗才放得下 */}
        {!duel && !engine.shelved && engine.nudging && <button onClick={() => setSaving(true)}>保存進度<small>換手機也不會不見</small></button>}
        {/* 還在教學，或正要和朋友對戰時，不離開首頁 */}
        {taught && !duel ? <button onClick={engine.openProfile}>我的</button> : <button onClick={() => setSettings(true)}>設定</button>}
      </nav>
      <Credits onOpen={() => setAbout(true)} updater={updater} />
      {kit && <Kit engine={engine} save={save} onClose={closeKit} />}
      {parcel && <Parcel engine={engine} parcel={parcel} onTake={() => { engine.unpackParcel(); setSaving(engine.accounts && !save.owner) }} />}
      {about && <About onClose={() => setAbout(false)} />}
      {saving && <AccountPanel engine={engine} save={save} account={account} onClose={() => setSaving(false)} />}
      {settings && <Settings engine={engine} save={save} account={account} onClose={() => setSettings(false)} onAccount={() => { setSettings(false); setSaving(true) }} onAbout={() => { setSettings(false); setAbout(true) }} />}
    </main>
  )
}
