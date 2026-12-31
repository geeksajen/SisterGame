import { createRoot } from 'react-dom/client'
import App from './App'
import { abandon } from './climb'
import { Engine } from './game/engine'
import { watchUpdates } from './update'

const root = createRoot(document.getElementById('root')!)

try {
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
      <h1>無法啟動 3D 畫面</h1>
      <p>這台電腦的 WebGL 2 沒有開啟。請更新顯示卡驅動程式，或開啟硬體加速後再試一次。</p>
    </main>,
  )
}
