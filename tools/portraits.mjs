/**
 * 幫每座雪場拍一張縮圖，給雪場列表用；再拍載入畫面的雪山和坐纜椅的人，以及分享預覽圖，連結貼到聊天軟體時會看到。
 * 畫面都是遊戲裡的樣子，沒有外部圖片。
 * 執行：npm run portraits（全部），或 npm run portraits -- nekoma、npm run portraits -- climb、npm run portraits -- share
 * 日文和英文的分享預覽圖是 share-ja、share-en，上面的字在 pages.json 和 src/text/opening.ts。
 * 滑完掛著的票上的照片是 tickets（怎麼拍寫在 tickets.mjs）。
 * 每一種分享的小圖是 share-dare、share-dare-ja 這樣的名字（怎麼拍寫在 share-scenes.mjs）；全部 18 張是 npm run portraits -- scenes
 */
import { app, BrowserWindow } from 'electron'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
import { SCENES, studio } from './share-scenes.mjs'
import { punch, STOPS, TICKET } from './tickets.mjs'

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
/** 分享預覽圖的名字，以及聊天軟體和社群網站建議的大小 */
const SHARE = 'share'
/** 每種語言一張 */
const CARDS = { [SHARE]: 'zh', [`${SHARE}-ja`]: 'ja', [`${SHARE}-en`]: 'en' }
/** 每一種分享、每種語言一張：檔名、語言、哪一種 */
const SHOTS = Object.keys(SCENES).flatMap((scene) => ['zh', 'ja', 'en'].map((language) => ({ id: [SHARE, scene, language === 'zh' ? null : language].filter(Boolean).join('-'), language, scene })))
const PAGES = JSON.parse(readFileSync(path.join(ROOT, 'tools/pages.json'), 'utf8'))
/** 載入畫面（src/climb.ts）用的圖 */
const CLIMB = 'climb'
/** 滑完掛著的票（src/ui/Finish.tsx）上的照片 */
const TICKETS = 'tickets'
const CARD = [1200, 630]

// 用全新的資料夾，不會動到玩家的存檔
app.setPath('userData', mkdtempSync(path.join(tmpdir(), 'portraits-')))
app.commandLine.appendSwitch('force-device-scale-factor', '1')
app.on('window-all-closed', () => {})
setTimeout(() => {
  console.error('拍太久了，先停下來')
  app.exit(1)
}, 300_000)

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

/** 在遊戲頁面裡執行：坐上貓魔的霧冰纜椅，從旁邊拍坐著的人（去背），再拍直的和橫的雪山。 */
const ascend = async () => {
  const { engine, until } = window
  const { Ascent } = await import('/src/game/ascent.ts')
  engine.setSky('dawn')
  engine.setCrowd('empty')
  engine.setTaught(true)
  engine.openResorts()
  engine.chooseResort('nekoma')
  await until(() => engine.getState().screen === 'map')
  engine.renderer.setAnimationLoop(null)
  engine.ride()
  const { resort, renderer, stage: { scene }, place } = engine, { rider, view } = resort
  resort.fork = null
  resort.ascent = new Ascent(place.docks.find((d) => d.lift.name === '霧冰纜椅'))
  rider.board()
  resort.jump()
  for (let i = 0; i < 270; i++) engine.advance(1 / 30)
  engine.draw()

  const { supports } = resort.ascent.dock.lift, [a, b] = [supports[0], supports.at(-1)], heading = Math.atan2(b.x - a.x, a.z - b.z)
  const { root } = rider.skier, at = root.getWorldPosition(rider.camera.position.clone()), camera = rider.camera.clone()
  const shot = (width, height, from, to, fov, far) => {
    renderer.setPixelRatio(1)
    renderer.setSize(width, height, false)
    Object.assign(camera, { fov, near: 0.1, far, aspect: width / height })
    camera.clearViewOffset()
    camera.position.set(...from)
    camera.lookAt(...to)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld(true)
    renderer.render(scene, camera)
    const sheet = Object.assign(document.createElement('canvas'), { width, height })
    sheet.getContext('2d').drawImage(renderer.domElement, 0, 0)
    return sheet
  }
  const line = view.lines.find((l) => l.lift === resort.ascent.dock.lift), chairs = [line.mesh, line.moving], seen = []
  scene.traverse((o) => seen.push([o, o.visible]))

  // 雪山：收起人、纜椅和纜繩。從纜椅那裡往上 along 公尺、往右 aside 公尺，離雪面 up 公尺
  root.visible = false
  view.root.children.forEach((o) => { if (chairs.includes(o)) o.visible = false })
  scene.children.filter((o) => o.type === 'Points').forEach((o) => { o.visible = false })
  const spot = (along, aside, up) => {
    const x = at.x + Math.sin(heading) * along + Math.cos(heading) * aside, z = at.z - Math.cos(heading) * along + Math.sin(heading) * aside
    return [x, place.heightAt(x, z) + up, z]
  }
  const files = {
    tall: shot(780, 1576, spot(200, 160, 40), spot(200, -300, 50), 50, 20000).toDataURL('image/webp', 0.72),
    wide: shot(1600, 1000, spot(200, 160, 40), spot(200, -300, 50), 40, 20000).toDataURL('image/webp', 0.72),
  }
  seen.forEach(([o, visible]) => { o.visible = visible })

  // 去背：只留人和纜椅，黑底和白底各拍一張，兩張差多少就是有多透明
  const keep = new Set(chairs)
  root.traverse((o) => keep.add(o))
  for (const from of [root, ...chairs]) for (let o = from; o; o = o.parent) keep.add(o)
  scene.traverse((o) => { if (!keep.has(o) && !o.isLight) o.visible = false })
  scene.fog = null
  const size = 640, angle = heading + 1.15, far = 11.5, Color = view.mat.painted.color.constructor
  const cut = (color) => {
    scene.background = new Color(color)
    return shot(size, size, [at.x + Math.sin(angle) * far, at.y + 1.2, at.z - Math.cos(angle) * far], [at.x, at.y + 1.6, at.z], 30, 25).getContext('2d').getImageData(0, 0, size, size)
  }
  const dark = cut('#000'), light = cut('#fff'), box = { left: size, right: 0, top: size, bottom: 0 }
  for (let i = 0; i < dark.data.length; i += 4) {
    const alpha = 255 - (light.data[i + 1] - dark.data[i + 1]), x = (i / 4) % size, y = Math.floor(i / 4 / size)
    for (let c = 0; c < 3; c++) dark.data[i + c] = alpha ? Math.min(255, (dark.data[i + c] * 255) / alpha) : 0
    dark.data[i + 3] = alpha
    if (alpha > 128) Object.assign(box, { left: Math.min(box.left, x), right: Math.max(box.right, x), top: Math.min(box.top, y), bottom: Math.max(box.bottom, y) })
  }
  const width = box.right - box.left + 1, height = box.bottom - box.top + 1, sheet = Object.assign(document.createElement('canvas'), { width, height })
  sheet.getContext('2d').putImageData(dark, -box.left, -box.top)
  // 吊桿頂端在圖的哪裡，樣式要照著掛（index.css 的 --hang）
  const top = Array.from({ length: width }, (_, x) => x).filter((x) => dark.data[((box.top + 6) * size + box.left + x) * 4 + 3] > 128)
  console.log(`吊桿在 ${((top[0] + top.at(-1)) / 2 / width).toFixed(3)}，圖 ${width}x${height}`)
  return { ...files, chair: sheet.toDataURL('image/webp', 0.85) }
}

/** 在遊戲頁面裡執行：讓滑單板的假人過旗門，停在貼著旗子轉彎的那一刻，滑雙板的影子追在旁邊，再寫上標題。
 * 聊天軟體有時只留中間的正方形（左右各切掉約四分之一），所以標題、說明和玩家都放在中間 630 像素裡。 */
const pose = async (width, call) => {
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
  rider.wear((await import('/src/game/outfits.ts')).findOutfit('ning'))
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

  const { opening: { mark } } = await import('/src/text/opening.ts'), { FONT } = await import('/src/text/language.ts')
  // 日文和英文的名字比較長，分兩行寫小一點，兩行加起來和中文一行差不多高
  const size = mark.length > 1 ? 84 : 128, big = `900 ${size}px ${FONT}`, small = `900 46px ${FONT}`
  await Promise.all([document.fonts.load(big, mark.join('')), document.fonts.load(small, call)])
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
  mark.forEach((line, i) => pen.fillText(line.trim(), middle, (mark.length > 1 ? 14 : 26) + i * 84))
  pen.font = small
  const wide = pen.measureText(call).width + 52, top = mark.length > 1 ? 196 : 186
  pen.fillStyle = '#d93424'
  Object.assign(pen, { shadowColor: '#8f1d11', shadowOffsetY: 7 })
  pen.beginPath()
  pen.roundRect(middle - wide / 2, top, wide, 74, 18)
  pen.fill()
  pen.shadowColor = 'transparent'
  pen.fillStyle = '#fff'
  pen.fillText(call, middle, top + 12)
  return sheet.toDataURL('image/jpeg', 0.88)
}

app.whenReady().then(async () => {
  // 要拍日文和英文的，所以能換語言
  process.env.LANGUAGES = '1'
  const server = await createServer({ root: ROOT, mode: 'web', server: { port: 5198 }, logLevel: 'error' })
  await server.listen()
  const win = new BrowserWindow({ width: 960, height: 540, useContentSize: true, show: false, webPreferences: { backgroundThrottling: false } })
  await win.loadURL(server.resolvedUrls.local[0])
  const run = (code) => win.webContents.executeJavaScript(code)
  /** 用那種語言重新打開遊戲 */
  const open = async (language) => {
    await run(`localStorage.setItem('avalanche-express/language', '${language}'); location.reload()`)
    await new Promise((r) => win.webContents.once('did-finish-load', r))
    while (!await run('!!window.engine')) await new Promise((r) => setTimeout(r, 50))
    await run(`window.until = ${until}; 0`)
  }
  await open('zh')
  const all = [...await run(`import('/src/game/resorts/index.ts').then((m) => m.RESORTS.map((r) => r.id))`), CLIMB, TICKETS, ...Object.keys(CARDS), ...SHOTS.map((s) => s.id)]
  const wanted = process.argv.slice(2).flatMap((a) => (a === 'scenes' ? SHOTS.map((s) => s.id) : a)).filter((a) => all.includes(a))
  win.webContents.on('console-message', ({ message }) => { if (message.startsWith('吊桿')) console.log(message) })
  const save = (file, data) => {
    const image = Buffer.from(data.split(',')[1], 'base64')
    writeFileSync(path.join(ROOT, file), image)
    console.log(`${file} ${Math.round(image.length / 1024)} KB`)
  }
  for (const id of wanted.length ? wanted : all) {
    if (id === CLIMB) {
      for (const [name, data] of Object.entries(await run(`(${ascend})()`))) save(`src/ui/climb/${name}.webp`, data)
      // 拍的時候收起了很多東西，重新載入再拍下一張
      await open('zh')
      continue
    }
    if (id === TICKETS) {
      for (const [place, stop] of Object.entries(STOPS)) {
        await open('zh')
        save(`src/ui/tickets/${place}.webp`, await run(`(${punch})(${JSON.stringify(place)}, ${JSON.stringify(stop)}, ${JSON.stringify(TICKET)})`))
      }
      await open('zh')
      continue
    }
    const shot = SHOTS.find((s) => s.id === id)
    if (shot) {
      win.setContentSize(...CARD)
      await open(shot.language)
      const { big, small } = PAGES[shot.language].scenes[shot.scene]
      save(`public/${id}.jpg`, await run(`(async () => { await (${studio})(); return window.studio.letter(await (${SCENES[shot.scene]})(window.studio), ${JSON.stringify({ big, small, versus: shot.scene === 'duel' })}) })()`))
      continue
    }
    const language = CARDS[id]
    if (language) {
      win.setContentSize(...CARD)
      await open(language)
    }
    const code = language ? `(${pose})(${CARD[0]}, ${JSON.stringify(PAGES[language].call)})` : `(${shoot})(${JSON.stringify(id)})`
    const file = language ? `public/${id}.jpg` : `src/game/resorts/${id}.jpg`
    save(file, await run(code))
  }
  await server.close()
  app.exit(0)
}).catch((error) => {
  console.error(error)
  app.exit(1)
})
