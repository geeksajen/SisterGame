import { createRoot } from 'react-dom/client'
import '@fontsource/noto-sans-tc/500.css'
import '@fontsource/noto-sans-tc/900.css'
import './index.css'
import App from './App'
import { Engine } from './game/engine'

const root = createRoot(document.getElementById('root')!)

try {
  const engine = new Engine(document.getElementById('stage') as HTMLCanvasElement)
  // 開發時可在主控台操作，方便調整手感
  if (import.meta.env.DEV) Object.assign(window, { engine })
  root.render(<App engine={engine} />)
} catch (error) {
  console.error(error)
  root.render(
    <main className="fatal">
      <h1>無法啟動 3D 畫面</h1>
      <p>這台電腦的 WebGL 2 沒有開啟。請更新顯示卡驅動程式，或開啟硬體加速後再試一次。</p>
    </main>,
  )
}
