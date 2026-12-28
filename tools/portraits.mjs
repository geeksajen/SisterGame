/**
 * 幫每座雪場拍一張縮圖，給雪場列表和載入畫面用；再拍一張分享預覽圖，連結貼到聊天軟體時會看到。
 * 畫面都是遊戲裡的樣子，沒有外部圖片。
 * 執行：npm run portraits（全部），或 npm run portraits -- nekoma、npm run portraits -- share
 */
import { app, BrowserWindow } from 'electron'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
/** 分享預覽圖的名字，以及聊天軟體和社群網站建議的大小 */
const SHARE = 'share'
const CARD = [1200, 630]

// 用全新的資料夾，不會動到玩家的存檔
app.setPath('userData', mkdtempSync(path.join(tmpdir(), 'portraits-')))
app.commandLine.appendSwitch('force-device-scale-factor', '1')
app.on('window-all-closed', () => {})
setTimeout(() => {
  console.error('拍太久了，先停下來')
  app.exit(1)
}, 60_000)

/** 在遊戲頁面裡執行：等到某件事成立。隱藏的視窗很少重畫，所以自己推動每一幀，準備雪場才不會很慢。 */
const until = async (ok) => {
  while (!ok()) {
    window.engine.frame(performance.now())
    await new Promise((r) => setTimeout(r))
  }
}

/** 在遊戲頁面裡執行：進到那座雪場，收起路線和編號，從斜前方拍一張。 */
const shoot = async (id) => {
  const { engine, until } = window
  engine.setSky('ice')
  engine.openResorts()
  engine.chooseResort(id)
  await until(() => engine.getState().screen === 'map')
  const { resort, renderer, stage, atmosphere } = engine
  resort.view.mapped = false
  resort.turn = resort.turnTo = 0.42
  resort.drawMap(renderer, stage.scene, atmosphere, 0, 0, { left: 0, right: 0, bottom: 0 })
  return renderer.domElement.toDataURL('image/jpeg', 0.86)
}

/** 在遊戲頁面裡執行：讓滑單板的假人過旗門，停在貼著旗子轉彎的那一刻，滑雙板的影子追在旁邊，再寫上標題。
 * 聊天軟體有時只留中間的正方形（左右各切掉約四分之一），所以標題、說明和玩家都放在中間 630 像素裡。 */
const pose = async (width) => {
  /** 停在第幾門；影子慢幾秒、往旁邊移開幾公尺，才不會被擋住 */
  const GATE = 4, LATE = 0.3, ASIDE = 3.1
  /** 鏡頭在玩家前方、右邊、離雪面幾公尺，以及看向玩家左邊幾公尺、多高的地方 */
  const AHEAD = 6.6, RIGHT = 2.9, UP = 0.75, LEFT = 0.35, HIGH = 2
  const { engine, until } = window
  const { curved, DT, laneOf, race, REGULAR } = await import('/src/game/gate-bot.ts')
  await until(() => innerWidth === width)
  engine.setSky('ice')
  engine.toMenu()
  engine.practise()
  await until(() => engine.getState().screen === 'boards')
  engine.setSport('board')
  engine.chooseBoard('pgs')
  engine.renderer.setAnimationLoop(null)
  const { gates: { rider, track }, stage: { ghost }, place, renderer } = engine, { heading } = track.gates[GATE]
  const dx = Math.sin(heading), dz = -Math.cos(heading), rx = -dz, rz = dx

  const lane = laneOf(track), inputs = []
  const { ride } = race(track, 'pgs', REGULAR, { path: curved(track, lane), lane, watch: (_, input) => inputs.push(input) })
  const { route } = ride.log.recorder, aside = (list, by) => list.map((v) => v + by * ASIDE)
  engine.launch()
  ghost.begin({ name: '', route: { ...route, x: aside(route.x, rx), z: aside(route.z, rz) }, outfit: 'mint', board: 'gs', stance: null })
  ghost.clock = -LATE
  for (let i = 0; rider.sim.next <= GATE; i++) {
    rider.readInput = () => inputs[i]
    engine.advance(DT)
  }
  const { sim: { x, y, z }, camera } = rider, cx = x + dx * AHEAD + rx * RIGHT, cz = z + dz * AHEAD + rz * RIGHT
  camera.position.set(cx, place.heightAt(cx, cz) + UP, cz)
  camera.lookAt(x + rx * LEFT, y + HIGH, z + rz * LEFT)
  camera.fov = 42
  camera.updateProjectionMatrix()

  const title = '雪崩快遞', call = '點開就能滑！', big = '900 128px "Noto Sans TC"', small = '900 46px "Noto Sans TC"'
  await Promise.all([document.fonts.load(big, title), document.fonts.load(small, call)])
  const sheet = Object.assign(document.createElement('canvas'), { width: innerWidth, height: innerHeight }), pen = sheet.getContext('2d'), middle = innerWidth / 2
  // 先畫大一倍再縮小，邊緣比較平滑
  renderer.setPixelRatio(2)
  renderer.setSize(innerWidth, innerHeight, false)
  engine.draw()
  pen.imageSmoothingQuality = 'high'
  pen.drawImage(renderer.domElement, 0, 0, innerWidth, innerHeight)
  pen.textBaseline = 'top'
  pen.textAlign = 'center'
  pen.font = big
  pen.fillStyle = '#fff'
  Object.assign(pen, { shadowColor: '#14284a', shadowOffsetY: 8 })
  pen.fillText(title, middle, 26)
  pen.font = small
  const wide = pen.measureText(call).width + 52
  pen.fillStyle = '#d93424'
  Object.assign(pen, { shadowColor: '#8f1d11', shadowOffsetY: 7 })
  pen.beginPath()
  pen.roundRect(middle - wide / 2, 186, wide, 74, 18)
  pen.fill()
  pen.shadowColor = 'transparent'
  pen.fillStyle = '#fff'
  pen.fillText(call, middle, 198)
  return sheet.toDataURL('image/jpeg', 0.88)
}

app.whenReady().then(async () => {
  const server = await createServer({ root: ROOT, mode: 'web', server: { port: 5198 }, logLevel: 'error' })
  await server.listen()
  const win = new BrowserWindow({ width: 960, height: 540, useContentSize: true, show: false, webPreferences: { backgroundThrottling: false } })
  await win.loadURL(server.resolvedUrls.local[0])
  const run = (code) => win.webContents.executeJavaScript(code)
  while (!await run('!!window.engine')) await new Promise((r) => setTimeout(r, 50))
  await run(`window.until = ${until}; 0`)
  const all = [...await run(`import('/src/game/resorts/index.ts').then((m) => m.RESORTS.map((r) => r.id))`), SHARE]
  const wanted = process.argv.slice(2).filter((a) => all.includes(a))
  for (const id of wanted.length ? wanted : all) {
    if (id === SHARE) win.setContentSize(...CARD)
    const code = id === SHARE ? `(${pose})(${CARD[0]})` : `(${shoot})(${JSON.stringify(id)})`
    const file = id === SHARE ? 'public/share.jpg' : `src/game/resorts/${id}.jpg`, image = Buffer.from((await run(code)).split(',')[1], 'base64')
    writeFileSync(path.join(ROOT, file), image)
    console.log(`${file} ${Math.round(image.length / 1024)} KB`)
  }
  await server.close()
  app.exit(0)
}).catch((error) => {
  console.error(error)
  app.exit(1)
})
