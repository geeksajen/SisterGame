import { useSyncExternalStore } from 'react'
import type { Engine } from './game/engine'
import { Hud } from './ui/Hud'
import { Menu } from './ui/Menu'
import { PausePanel, RaceResultPanel, ResultPanel } from './ui/Panels'
import { RaceHud } from './ui/RaceHud'

export default function App({ engine }: { engine: Engine }) {
  const state = useSyncExternalStore(engine.subscribe, engine.getState)
  const riding = state.screen === 'playing' || state.screen === 'paused'
  return (
    <>
      {state.screen === 'menu' && <Menu engine={engine} save={state.save} />}
      {riding && (state.countdown === null ? <Hud player={state.players[0]} /> : <RaceHud state={state} />)}
      {state.screen === 'paused' && <PausePanel engine={engine} save={state.save} />}
      {state.screen === 'over' && state.result && <ResultPanel engine={engine} result={state.result} save={state.save} />}
      {state.screen === 'over' && state.raceResult && <RaceResultPanel engine={engine} result={state.raceResult} />}
    </>
  )
}
