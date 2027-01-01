import { useCallback, useEffect, useRef, useState, type Ref } from 'react'
import type { Challenge, Trouble } from '../game/challenge'
import type { DuelScene, Engine } from '../game/engine'
import type { Start } from '../game/resort'
import type { RunInvite } from '../game/run-link'
import { unseen } from '../game/outfits'
import { RESORTS } from '../game/resorts'
import type { AccountState } from '../game/keeper'
import type { SaveData } from '../game/save'
import { AccountPanel } from './Account'
import { About, Credits } from './About'
import { LEVEL_NAMES, number, stopwatch, summary } from './format'
import { DuelInvitation, NameField } from './Duel'
import { Icon } from './icons'
import { Kit } from './Kit'
import { manner, placeOf } from './invite'
import { portraitOf } from './portraits'
import { useEscape } from './ready'
import { Stranded } from './Resorts'
import { Settings } from './Settings'
import type { Updater } from '../update'
import { say } from '../text'
import { opening } from '../text/opening'

const TROUBLES: Record<Trouble | 'lost' | 'missing' | 'unreached', string> = {
  broken: say.home.broken,
  newer: say.home.newer,
  lost: say.home.lost,
  gone: say.home.gone,
  missing: say.home.missing,
  unreached: say.home.unreached,
}

/** 要從哪裡滑下去，以及那裡有哪些難度。每一行右邊的按鈕就是換那一行。start 要等雪山準備好才知道；onKit 是點那行設定。 */
function Place({ engine, save, start, stranded, onKit, kitRef }: { engine: Engine; save: SaveData; start: Start | null; stranded: boolean; onKit: () => void; kitRef: Ref<HTMLButtonElement> }) {
  const { name, region } = RESORTS.find((r) => r.id === engine.home)!
  return (
    <>
      <h2><span>{name}<small>{say.home.region(region)}</small></span>{save.taught && <button className="swap" onClick={engine.openResorts}>{say.common.changeResort}</button>}</h2>
      {stranded ? <Stranded /> : save.taught ? (
        <>
          <button className="tweak" onClick={engine.openStarts}>
            <span>{start ? say.home.from(start.name) : say.home.preparing}{start && <span className="grades">{(['easy', 'intermediate', 'advanced'] as const).filter((l) => start.choices.some((r) => r.level === l)).map((l) => <i key={l} className={l}>{LEVEL_NAMES[l]}</i>)}</span>}</span><em>{say.home.pickOnMap}</em>
          </button>
          <button className="tweak" ref={kitRef} aria-haspopup="dialog" onClick={onKit}>
            <span>{summary(save).join(say.common.comma)}</span><em>{say.common.change}</em>
          </button>
        </>
      ) : <p>{say.home.firstRun}</p>}
    </>
  )
}

/** 朋友傳來的挑戰。 */
function Invitation({ challenge, start, stranded }: { challenge: Challenge; start?: string; stranded: boolean }) {
  const { name, time } = challenge
  return (
    <>
      <h2>{opening.challenged(name)}</h2>
      <p>
        {placeOf(challenge, start)}<b>{stopwatch(time)}</b>
        <small>{say.home.ghostComes(manner(challenge), name)}</small>
      </p>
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
      <div className="panel" role="dialog" aria-modal="true" aria-label={say.home.parcel}>
        <h2>{say.home.bringOver}</h2>
        <dl className="stats">
          {parcel.name && <div><dt>{say.home.name}</dt><dd>{parcel.name}</dd></div>}
          <div><dt>{say.home.skied}</dt><dd>{say.home.starts(starts)}</dd></div>
          <div><dt>{say.home.coins}</dt><dd>{number(parcel.coins)}</dd></div>
          <div><dt>{say.common.outfit}</dt><dd>{say.home.outfits(parcel.owned.length)}</dd></div>
        </dl>
        <div className="actions">
          <button className="primary" autoFocus onClick={onTake}>{say.home.take}</button>
          <button onClick={engine.dropParcel}>{say.home.drop}</button>
        </div>
      </div>
    </div>
  )
}

/** 卡片和「開始滑」之間至少要多高，才放得下「換造型」（像素） */
const ROOM = 84

/** 人旁邊的衣架，點衣架或點人都去換造型；有還沒看過的新造型時亮著「新」。衣架畫在雪山上（view/rack.ts），
    這裡放蓋住衣架的透明按鈕，以及掛在下面橫桿上、看得出能按的「換造型」。位置跟著畫面，每一幀直接改；畫面太矮、卡片和「開始滑」之間放不下時，<main> 加上 cramped，改用下面那排的按鈕。 */
function Change({ engine, fresh }: { engine: Engine; fresh: boolean }) {
  const rack = useRef<HTMLButtonElement>(null), body = useRef<HTMLButtonElement>(null), label = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    let frame = 0
    const cover = (button: HTMLButtonElement, left: number, right: number, top: number, bottom: number) => {
      button.style.transform = `translate(${left.toFixed(1)}px, ${top.toFixed(1)}px)`
      button.style.width = `${(right - left).toFixed(1)}px`
      button.style.height = `${Math.max(0, bottom - top).toFixed(1)}px`
    }
    const follow = () => {
      frame = requestAnimationFrame(follow)
      const { figure } = engine, at = rack.current!, self = body.current!
      const home = at.closest('main')!, card = home.querySelector('.where')!.getBoundingClientRect(), go = home.querySelector('.start')!.getBoundingClientRect()
      const between = (figure?.x ?? 0) < card.right, roof = between ? card.bottom : 0, floor = between ? go.top : innerHeight, cramped = floor - roof < ROOM
      home.classList.toggle('cramped', cramped)
      engine.hangRack(!cramped, innerWidth > innerHeight && innerWidth < innerHeight * 2 && card.right > innerWidth / 2)
      const { stall } = engine
      self.hidden = !figure || cramped
      at.hidden = !stall
      if (figure && !cramped) cover(self, figure.x - figure.half, figure.x + figure.half, Math.max(figure.top, roof), Math.min(figure.bottom, floor))
      if (stall) {
        const top = Math.max(stall.top, roof + 8), bottom = Math.min(stall.bottom, floor)
        cover(at, stall.left, Math.min(stall.right, innerWidth - 6), top, bottom)
        // 字比衣架寬時往右靠，少擋住人；不能超出畫面，也不能壓到「開始滑」
        const tag = label.current!, { offsetWidth: w, offsetHeight: h } = tag
        const x = Math.min(Math.max(stall.x - w / 2, stall.left - 4), innerWidth - 14 - w), y = Math.min(stall.rail - h / 2, floor - h - 14)
        tag.style.translate = `${(x - stall.left).toFixed(1)}px ${(y - top).toFixed(1)}px`
      }
    }
    follow()
    return () => {
      cancelAnimationFrame(frame)
      engine.hangRack(false)
    }
  }, [engine])
  return (
    <>
      <button className="my-figure" ref={body} hidden tabIndex={-1} aria-hidden="true" onClick={engine.openCloset} />
      <button className="change" ref={rack} hidden aria-label={say.profile.changeOutfit} title={say.profile.changeOutfit} onClick={engine.openCloset}><span ref={label}><Icon name="hanger" />{say.profile.changeOutfit}</span>{fresh && <em>{say.closet.fresh}</em>}</button>
    </>
  )
}

/** 首頁：人已經站在雪山上，按一下就從那裡滑下去。收到朋友的挑戰時，先顯示挑戰。 */
export function Home({ engine, save, account, scenic, stranded, trouble, invite, duel, parcel, updater }: { engine: Engine; save: SaveData; account: AccountState; scenic: boolean; stranded: boolean; trouble: Trouble | 'lost' | 'missing' | 'unreached' | null; /** 朋友分享的雪道 */ invite: RunInvite | null; duel: DuelScene | null; parcel: SaveData | null; updater: Updater | null }) {
  const [settings, setSettings] = useState(false), gear = useRef<HTMLButtonElement>(null)
  const [about, setAbout] = useState(false)
  const [saving, setSaving] = useState(false)
  const [kit, setKit] = useState(false), tweak = useRef<HTMLButtonElement>(null)
  const closeKit = useCallback(() => {
    setKit(false)
    tweak.current?.focus()
  }, [])
  const { invitation } = engine, { taught } = save
  // 朋友分享了雪道：準備好就直接滑出去，不會看到首頁；只有下載不到時才來這裡
  if (invite) return (
    <main className="menu home">
      <img className="cover" src={portraitOf(engine.home)} alt="" decoding="sync" />
      <section className="intro">
        <h1>{opening.mark.map((line) => <span key={line}>{line}</span>)}</h1>
        <div className="where"><Stranded /></div>
      </section>
      <Credits onOpen={() => setAbout(true)} updater={updater} />
      {about && <About onClose={() => setAbout(false)} />}
    </main>
  )
  // 沒玩過的人從朋友的房間來，也可以先學
  const learnable = duel?.phase === 'invited' && !taught
  const start = scenic ? engine.freeRide!.start : null
  const again = start && taught && Object.keys(save.times).some((key) => key === start.id || key.startsWith(`${start.id}+`))
  return (
    <main className="menu home">
      {!scenic && <img className="cover" src={portraitOf(engine.home)} alt="" decoding="sync" />}
      <button className="round home-gear" ref={gear} aria-label={say.common.settings} title={say.common.settings} aria-haspopup="dialog" onClick={() => setSettings(true)}><Icon name="gear" /></button>
      {taught && !duel && scenic && <Change engine={engine} fresh={unseen(save).length > 0} />}
      <section className="intro">
        <h1>{opening.mark.map((line) => <span key={line}>{line}</span>)}</h1>
        {trouble && <p className="trouble" role="alert">{TROUBLES[trouble]}<button onClick={engine.clearTrouble}>{say.common.gotIt}</button></p>}
        <div className={invitation || duel ? 'where invited' : 'where'}>
          {duel ? <DuelInvitation duel={duel} /> : invitation ? <Invitation challenge={invitation} start={start?.name} stranded={stranded} /> : <Place engine={engine} save={save} start={start} stranded={stranded} onKit={() => setKit(true)} kitRef={tweak} />}
        </div>
        {duel?.phase === 'invited' && <NameField engine={engine} name={save.name} />}
        {/* 換了內容就重新對準主要的按鈕 */}
        <div className="start" key={duel ? duel.phase : invitation ? 'invited' : 'own'}>
          {duel ? (
            <>
              {duel.phase === 'invited' && <button className="primary" autoFocus onClick={engine.joinDuel}>{say.home.join}</button>}
              {learnable ? <button className="secondary" onClick={engine.learnFirst}>{say.home.learnFirst}</button> : <button className="secondary" onClick={engine.leaveDuel}>{duel.phase === 'trouble' ? say.common.gotIt : say.common.notNow}</button>}
            </>
          ) : <>
          <button className="primary" autoFocus onClick={invitation ? engine.accept : engine.go}>{invitation ? say.home.accept : again ? say.home.goOn : say.home.go}</button>
          {invitation && !taught ? <button className="secondary" onClick={engine.learnFirst}>{say.home.learnFirst}</button>
            : invitation ? <button className="secondary" onClick={engine.reconsidering ? engine.decline : engine.shelve}>{engine.reconsidering ? say.home.giveUp : say.common.notNow}</button>
              : null}
          </>}
        </div>
      </section>
      {(!duel || learnable) && <nav aria-label={say.home.more} className={taught && !duel ? 'hub' : ''}>
        {duel ? <button onClick={engine.leaveDuel}>{say.home.noDuel}</button> : taught ? (
          <>
            <button onClick={engine.practise}><span>{engine.duels ? say.common.duel : say.common.race}{engine.fresh && <em>{say.home.fresh}</em>}</span><small>{engine.duels ? say.home.duelHint : say.home.raceHint}</small></button>
            <button onClick={engine.openRoad}>{say.common.road}<small>{say.home.roadHint}</small></button>
          </>
        ) : invitation ? <button onClick={engine.reconsidering ? engine.decline : engine.shelve}>{engine.reconsidering ? say.home.giveUp : say.home.noDare}</button> : <button onClick={() => engine.setTaught(true)}>{say.home.skipLesson}</button>}
        {!duel && engine.shelved && <button className="dared" onClick={engine.unshelve}><span className="from">{say.home.dareFrom(engine.shelved.name)}</span><small>{say.home.notYet}</small></button>}
        {/* 一次只提醒一件事，小視窗才放得下 */}
        {!duel && !engine.shelved && engine.nudging && <button className="tool remind" onClick={() => setSaving(true)}><Icon name="cloud" />{say.common.saveProgress}<small>{say.account.pitch}</small></button>}
        {taught && !duel && <button className={unseen(save).length ? 'tool spare fresh' : 'tool spare'} onClick={engine.openCloset}><Icon name="hanger" />{say.profile.changeOutfit}</button>}
        {taught && !duel && save.groups.length > 0 && <button className="tool club" onClick={engine.openLeague}><Icon name="friends" />{say.league.title}</button>}
        {/* 還在教學，或正要和朋友對戰時，不離開首頁；設定在右上角 */}
        {taught && !duel && <button className={engine.unseen ? 'tool fresh' : 'tool'} onClick={engine.openProfile}><Icon name="passport" />{say.common.me}</button>}
      </nav>}
      <Credits onOpen={() => setAbout(true)} updater={updater} />
      {kit && <Kit engine={engine} save={save} onClose={closeKit} />}
      {parcel && <Parcel engine={engine} parcel={parcel} onTake={() => { engine.unpackParcel(); setSaving(engine.accounts && !save.owner) }} />}
      {about && <About onClose={() => setAbout(false)} />}
      {saving && <AccountPanel engine={engine} save={save} account={account} onClose={() => setSaving(false)} />}
      {settings && <Settings engine={engine} save={save} account={account} onClose={() => { setSettings(false); gear.current?.focus({ preventScroll: true }) }} onAccount={() => { setSettings(false); setSaving(true) }} onAbout={() => { setSettings(false); setAbout(true) }} onTeach={taught && !duel ? () => { setSettings(false); engine.setTaught(false) } : undefined} />}
    </main>
  )
}
