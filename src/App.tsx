import { useSyncExternalStore } from 'react'
import type { Engine } from './game/engine'
import { Atlas } from './ui/Atlas'
import { Boards, GateResultPanel } from './ui/Boards'
import { GateHud } from './ui/GateHud'
import { Closet } from './ui/Closet'
import { Home } from './ui/Home'
import { Hud } from './ui/Hud'
import { PausePanel, RaceResultPanel, ResultPanel } from './ui/Panels'
import { RaceHud } from './ui/RaceHud'
import { ResortHud } from './ui/ResortHud'
import { ResortMap } from './ui/ResortMap'
import { Loading, ResortList } from './ui/Resorts'
import { Road } from './ui/Road'

export default function App({ engine }: { engine: Engine }) {
  const state = useSyncExternalStore(engine.subscribe, engine.getState)
  const riding = state.screen === 'playing' || state.screen === 'paused'
  return (
    <>
      {state.screen === 'menu' && <Home engine={engine} save={state.save} scenic={state.scenic} stranded={state.stranded} />}
      {state.screen === 'road' && <Road engine={engine} save={state.save} />}
      {state.screen === 'closet' && <Closet engine={engine} save={state.save} />}
      {state.screen === 'resorts' && <ResortList engine={engine} save={state.save} />}
      {state.screen === 'loading' && <Loading id={state.bound} progress={state.loading} stranded={state.stranded} />}
      {state.screen === 'map' && <ResortMap engine={engine} save={state.save} />}
      {state.screen === 'boards' && <Boards engine={engine} save={state.save} />}
      {state.screen === 'atlas' && state.ride && <Atlas engine={engine} ride={state.ride} />}
      {riding && (state.gate ? <GateHud engine={engine} gate={state.gate} coach={!engine.practised} />
        : state.ride ? <ResortHud engine={engine} ride={state.ride} style={state.save.hud} jumpMode={state.save.jumpMode} />
        : state.countdown === null ? <Hud player={state.players[0]} /> : <RaceHud state={state} />)}
      {state.screen === 'paused' && <PausePanel engine={engine} save={state.save} aside={!!(state.ride?.ascent || state.ride?.lobby)} beginner={!!state.ride?.beginner} />}
      {state.screen === 'over' && state.result && <ResultPanel engine={engine} result={state.result} save={state.save} />}
      {state.screen === 'over' && state.gateResult && <GateResultPanel engine={engine} result={state.gateResult} save={state.save} />}
      {state.screen === 'over' && state.raceResult && <RaceResultPanel engine={engine} result={state.raceResult} />}
    </>
  )
}
