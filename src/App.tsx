import { useEffect, useLayoutEffect, useSyncExternalStore } from 'react'
import { abandon, arrive, climb, greet } from './climb'
import { warm } from './depot'
import { UPRIGHT, type Engine } from './game/engine'
import { RESORTS } from './game/resorts'
import { Atlas } from './ui/Atlas'
import { Boards } from './ui/Boards'
import { DuelPause } from './ui/Duel'
import { Edges } from './ui/Edges'
import { GateHud } from './ui/GateHud'
import { Closet } from './ui/Closet'
import { Home } from './ui/Home'
import { Hud } from './ui/Hud'
import { PausePanel, RaceResultPanel, ResultPanel } from './ui/Panels'
import { LeagueBoards, LeagueResultPanel } from './ui/League'
import { RaceHud } from './ui/RaceHud'
import { ResortHud } from './ui/ResortHud'
import { ResortMap } from './ui/ResortMap'
import { ResortList, StrandedAt } from './ui/Resorts'
import { DuelResultPanel, RivalResultPanel } from './ui/Podium'
import { GateResultPanel } from './ui/Practice'
import { MedalWon } from './ui/Medals'
import { Profile } from './ui/Profile'
import { Road } from './ui/Road'
import { FirstSport } from './ui/FirstSport'
import { Share } from './ui/Share'
import { SignButton, Told } from './ui/ShareRun'
import { PauseButton, Touch } from './ui/Touch'
import type { Updater } from './update'
import { opening } from './text/opening'

/** 手機轉向時，按鈕和單手滑要換過來 */
const watchTurn = (tell: () => void) => {
  UPRIGHT.addEventListener('change', tell)
  return () => UPRIGHT.removeEventListener('change', tell)
}

export default function App({ engine, updater }: { engine: Engine; updater: Updater | null }) {
  const state = useSyncExternalStore(engine.subscribe, engine.getState)
  const riding = state.screen === 'playing' || state.screen === 'paused'
  const { touch } = state, room = state.duel?.phase === 'room' ? state.duel : null
  const pads = touch && state.screen === 'playing' && !state.sharing && !room?.menu
  // 滑完的畫面：滑行停住了，不收手指，上面的首頁和設定是真的按鈕
  const done = !!state.ride?.onward && !state.ride.folded && !state.ride.hotel
  useSyncExternalStore(watchTurn, () => UPRIGHT.matches)
  const { arriving } = state, thumb = engine.grip === 'thumb', { hand } = state.save
  // 滑行畫面的排法不一樣，見 index.css 的「用手指玩」和「單手滑」
  useLayoutEffect(() => {
    const { classList } = document.documentElement
    classList.toggle('touch', touch)
    classList.toggle('thumb', thumb)
    classList.toggle('righty', thumb && hand === 'right')
  }, [touch, thumb, hand])
  // 從朋友的連結滑進來時，滑行畫面的東西一樣一樣出現
  const shown = arriving?.shown
  useLayoutEffect(() => {
    const { dataset } = document.documentElement
    if (shown === undefined) delete dataset.shown
    else dataset.shown = String(shown)
  }, [shown])
  // 雪山還在準備：坐纜椅上山的畫面蓋住整個視窗，它在 React 外面
  const { stranded, invite, goal, rival } = state, waiting = state.screen === 'loading' || (state.screen === 'menu' && !state.scenic)
  const { name: place } = RESORTS.find((r) => r.id === (state.screen === 'loading' ? state.bound : engine.home))!
  const { invitation } = engine, title = state.league ? opening.weekly : invite ? opening.invited(invite.name) : goal ? opening.course(goal.name) : rival ? opening.challenged(rival.name) : invitation && state.screen === 'menu' ? opening.challenged(invitation.name) : undefined
  useLayoutEffect(() => {
    if (stranded) abandon()
    else if (waiting) {
      climb(state.loading)
      greet(place, title)
    } else arrive()
  }, [stranded, waiting, state.loading, place, title])
  // 「揪朋友一起滑」一出現就先登入，不然第一次分享來不及做出短網址
  const inviting = state.sign || engine.canInvite || (state.screen === 'paused' && !!engine.recent)
  useEffect(() => { if (inviting) warm() }, [inviting])
  return (
    <>
      {state.screen === 'menu' && (state.scenic || stranded) && <Home engine={engine} save={state.save} account={state.account} scenic={state.scenic} stranded={stranded} trouble={state.trouble} invite={invite} duel={state.duel} parcel={state.parcel} updater={updater} />}
      {state.screen === 'road' && <Road engine={engine} save={state.save} />}
      {state.screen === 'closet' && <Closet engine={engine} save={state.save} account={state.account} fitting={state.fitting} />}
      {state.screen === 'profile' && <Profile engine={engine} save={state.save} account={state.account} />}
      {state.screen === 'resorts' && <ResortList engine={engine} save={state.save} />}
      {state.screen === 'loading' && stranded && <StrandedAt id={state.bound} />}
      {state.screen === 'map' && <ResortMap engine={engine} save={state.save} wood={state.wood} />}
      {state.screen === 'boards' && state.league && <LeagueBoards engine={engine} save={state.save} scene={state.league} rival={rival} />}
      {state.screen === 'boards' && !state.league && <Boards engine={engine} save={state.save} rival={state.rival} goal={state.goal} duel={state.duel} brief={state.brief} />}
      {state.screen === 'sport' && invite && <FirstSport engine={engine} name={invite.name} />}
      {state.screen === 'atlas' && state.ride && <Atlas engine={engine} ride={state.ride} />}
      {pads && !done && <Touch engine={engine} state={state} />}
      {riding && (state.gate ? <GateHud engine={engine} gate={state.gate} pro={state.save.hud === 'pro'} coach={!engine.practised} rival={room?.room.match?.friend.name ?? state.rival?.name ?? null} room={room} banter={room?.banter ?? state.banter} />
        : state.ride ? <ResortHud engine={engine} ride={state.ride} style={state.save.hud} jumpMode={state.save.jumpMode} stamped={state.stamped} promised={state.promised} waiting={state.save.shelved ? null : state.challenge} arriving={state.arriving} />
        : state.countdown === null ? <Hud engine={engine} player={state.players[0]} /> : <RaceHud engine={engine} state={state} />)}
      {pads && !done && (!thumb || state.ride?.ascent || state.ride?.alighting) && <PauseButton engine={engine} />}
      {state.ride && state.screen === 'playing' && !state.sharing && (!pads || !thumb || done || state.ride.ascent || state.ride.alighting) && <Edges engine={engine} />}
      {!thumb && state.sign && state.screen === 'playing' && <SignButton engine={engine} where={pads ? 'under' : 'corner'} />}
      {state.screen === 'paused' && <PausePanel engine={engine} save={state.save} account={state.account} aside={state.ride?.ascent ? 'lift' : state.ride?.lobby ? 'lobby' : null} beginner={!!state.ride?.beginner} rival={state.rival} />}
      {state.screen === 'playing' && room?.menu && <DuelPause engine={engine} room={room.room} />}
      {state.screen === 'over' && state.result && <ResultPanel engine={engine} result={state.result} save={state.save} />}
      {state.screen === 'over' && state.gateResult && room && <DuelResultPanel engine={engine} result={state.gateResult} room={room.room} />}
      {state.screen === 'over' && state.gateResult && !room && (engine.league ? <LeagueResultPanel engine={engine} result={state.gateResult} league={engine.league} rival={rival} /> : rival ? <RivalResultPanel engine={engine} result={state.gateResult} rival={rival} tries={state.tries} />
        : <GateResultPanel engine={engine} result={state.gateResult} save={state.save} goal={state.goal} leaving={state.leaving} />)}
      {state.screen === 'over' && state.raceResult && <RaceResultPanel engine={engine} result={state.raceResult} />}
      {state.medal && !state.sharing && (state.screen === 'playing' || state.screen === 'over') && <MedalWon won={state.medal} />}
      {state.sharing && <Share engine={engine} run={state.sharing} rival={state.rival} name={state.save.name} />}
      {state.notice && <Told engine={engine} notice={state.notice} />}
    </>
  )
}
