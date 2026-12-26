import { defineConfig } from 'vite'
import electron from 'vite-plugin-electron/simple'
import react from '@vitejs/plugin-react'

// 預設開桌面視窗；加上 --mode web 則只開瀏覽器版。
// --mode play 打包成獨立的試玩版，放在 play/，一邊玩一邊開發也不會互相影響
export default defineConfig(({ mode }) => ({
  // 桌面版用 file:// 載入，資源路徑必須是相對的
  base: './',
  build: { chunkSizeWarningLimit: 2400, outDir: mode === 'play' ? 'play/dist' : 'dist' },
  plugins: [
    react(),
    mode !== 'web' && electron({
      main: { entry: 'electron/main.ts', vite: { build: { outDir: mode === 'play' ? 'play/dist-electron' : 'dist-electron' } } },
    }),
  ],
}))
