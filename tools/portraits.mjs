/**
 * 幫每座雪場拍一張縮圖，給雪場列表和載入畫面用。畫面就是遊戲裡的山，沒有外部圖片。
 * 執行：npm run portraits（全部），或 npm run portraits -- nekoma
 */
import { app, BrowserWindow } from 'electron'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const WIDTH = 960, HEIGHT = 540

// 用全新的資料夾，不會動到玩家的存檔
app.setPath('userData', mkdtempSync(path.join(tmpdir(), 'portraits-')))
app.commandLine.appendSwitch('force-device-scale-factor', '1')
app.on('window-all-closed', () => {})
setTimeout(() => {
  console.error('拍太久了，先停下來')
  app.exit(1)
}, 60_000)

/** 在遊戲頁面裡執行：進到那座雪場，收起路線和編號，從斜前方拍一張。 */
const shoot = async (id) => {
  const { engine } = window
  const until = async (ok) => { while (!ok()) await new Promise((r) => setTimeout(r, 50)) }
  if (engine.getState().screen === 'map') engine.openResorts()
  else {
    engine.setMode('resort')
    engine.setSky('ice')
    engine.start()
  }
  engine.chooseResort(id)
  await until(() => engine.getState().screen === 'map')
  const { resort, renderer, stage, atmosphere } = engine
  resort.view.mapped = false
  resort.turn = resort.turnTo = 0.42
  resort.drawMap(renderer, stage.scene, atmosphere, 0, 0, { left: 0, right: 0, bottom: 0 })
  return renderer.domElement.toDataURL('image/jpeg', 0.86)
}

app.whenReady().then(async () => {
  const server = await createServer({ root: ROOT, mode: 'web', server: { port: 5198 }, logLevel: 'error' })
  await server.listen()
  const win = new BrowserWindow({ width: WIDTH, height: HEIGHT, useContentSize: true, show: false, webPreferences: { backgroundThrottling: false } })
  await win.loadURL(server.resolvedUrls.local[0])
  const run = (code) => win.webContents.executeJavaScript(code)
  const all = await run(`import('/src/game/resorts/index.ts').then((m) => m.RESORTS.map((r) => r.id))`)
  const wanted = process.argv.slice(2).filter((a) => all.includes(a))
  for (const id of wanted.length ? wanted : all) {
    const image = Buffer.from((await run(`(${shoot})(${JSON.stringify(id)})`)).split(',')[1], 'base64')
    writeFileSync(path.join(ROOT, `src/game/resorts/${id}.jpg`), image)
    console.log(`${id}.jpg ${Math.round(image.length / 1024)} KB`)
  }
  await server.close()
  app.exit(0)
}).catch((error) => {
  console.error(error)
  app.exit(1)
})
