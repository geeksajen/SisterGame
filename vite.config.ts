import { defineConfig } from 'vite'
import electron from 'vite-plugin-electron/simple'
import react from '@vitejs/plugin-react'
import { SITE } from './src/site'
import { chooseLanguages, freshIcons, scenePages, openFiles, preloadGame, shareCard, slimFonts, stampVersion, tightResorts } from './tools/web-build'

// 預設開桌面視窗；加上 --mode web 則只有瀏覽器版，打包到 web/。
// --mode play 打包成獨立的試玩版，放在 play/，一邊玩一邊開發也不會互相影響
export default defineConfig(({ mode }) => {
  const web = mode === 'web', play = mode === 'play'
  return {
    // 桌面版用 file:// 載入，網頁版可能放在子目錄，資源路徑都必須是相對的
    base: './',
    // 雪場檔很大，當成字串再解析，下載後展開得比較快
    json: { stringify: true },
    build: { chunkSizeWarningLimit: 1200, outDir: web ? 'web' : play ? 'play/dist' : 'dist' },
    plugins: [
      react(),
      chooseLanguages(),
      slimFonts(web),
      web ? [preloadGame(), tightResorts(), openFiles(), freshIcons(), shareCard(SITE), stampVersion(), scenePages(SITE)] : electron({
        main: { entry: 'electron/main.ts', vite: { build: { outDir: play ? 'play/dist-electron' : 'dist-electron' } } },
      }),
    ],
  }
})
