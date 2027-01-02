import { createRoot } from 'react-dom/client'
import App from './App'
import { abandon } from './climb'
import { Engine } from './game/engine'
import { startTracking } from './track'
import { watchUpdates } from './update'
import { say } from './text'

const root = createRoot(document.getElementById('root')!)

try {
  startTracking()
  const engine = new Engine(document.getElementById('stage') as HTMLCanvasElement)
  // 開發時可在主控台操作，方便調整手感
  if (import.meta.env.DEV) Object.assign(window, { engine })
  const updater = watchUpdates(() => engine.interruptible)
  let { screen } = engine.getState()
  // 滑行時發現的新版，等回到選單再換
  engine.subscribe(() => {
    const before = screen
    screen = engine.getState().screen
    if (screen === 'menu' && before !== 'menu') updater?.check()
    updater?.apply()
  })
  root.render(<App engine={engine} updater={updater} />)
} catch (error) {
  console.error(error)
  abandon()
  root.render(
    <main className="fatal">
      <h1>{say.crash.title}</h1>
      <p>{say.crash.why}</p>
    </main>,
  )
}
