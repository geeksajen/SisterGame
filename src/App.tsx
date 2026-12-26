import { useSyncExternalStore } from 'react'
import type { Engine } from './game/engine'
import { Hud } from './ui/Hud'
import { Menu } from './ui/Menu'
import { PausePanel, ResultPanel } from './ui/Panels'

export default function App({ engine }: { engine: Engine }) {
  const state = useSyncExternalStore(engine.subscribe, engine.getState)
  return (
    <>
      {state.screen === 'menu' && <Menu engine={engine} save={state.save} />}
      {(state.screen === 'playing' || state.screen === 'paused') && <Hud state={state} />}
      {state.screen === 'paused' && <PausePanel engine={engine} muted={state.save.muted} />}
      {state.screen === 'over' && state.result && <ResultPanel engine={engine} result={state.result} save={state.save} />}
    </>
  )
}
