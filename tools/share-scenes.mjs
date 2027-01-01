/**
 * 六種分享的小圖（src/page.ts），由 portraits.mjs 拍。這裡的函式都是變成字串，在遊戲頁面裡執行的，不能用到外面的東西。
 * 聊天軟體有時只留中間的正方形，所以標題和人都放在中間 630 像素裡。
 */

/** 擺人和拍照的工具，放在 window.studio。 */
export const studio = async () => {
  const { engine, until } = window, W = 1200, H = 630, DT = 1 / 30
  // 視窗剛換過大小，等它換好，不然拍到一半畫布會被清掉
  await until(() => innerWidth === W && innerHeight === H)
  const [{ SkierView, USUAL_LENGTH }, { findOutfit }, { findBoard }] = await Promise.all([import('/src/game/view/skier.ts'), import('/src/game/outfits.ts'), import('/src/game/carve.ts')])
  /** 從 o 往 heading 走 ahead 公尺、往右 right 公尺 */
  const off = (o, heading, ahead, right) => ({ x: o.x + Math.sin(heading) * ahead + Math.cos(heading) * right, z: o.z - Math.cos(heading) * ahead + Math.sin(heading) * right })
  /** 去一座雪場滑，收起玩家自己 */
  const toResort = async (id, sky) => {
    engine.setTaught(true)
    engine.setSky(sky)
    engine.setCrowd('empty')
    engine.openResorts()
    engine.chooseResort(id)
    await until(() => engine.getState().screen === 'map')
    engine.renderer.setAnimationLoop(null)
    engine.ride()
    for (let i = 0; i < 5; i++) engine.advance(DT)
    engine.resort.rider.skier.root.visible = false
    engine.resort.fork = null
  }
  /** 站到男子大迴轉的起點，收起玩家自己 */
  const toGates = async (sky) => {
    engine.setTaught(true)
    engine.setSky(sky)
    engine.toMenu()
    engine.practise()
    await until(() => engine.getState().screen === 'boards')
    engine.chooseCourse('naeba-gs')
    await until(() => engine.getState().screen === 'boards' && engine.track?.event.id === 'naeba-gs')
    engine.renderer.setAnimationLoop(null)
    engine.gates.rider.skier.root.visible = false
    engine.stage.ghost.begin(null)
  }
  /** 雪道上第 along 公尺的地方，以及往哪裡滑 */
  const spot = (key, along) => {
    const run = engine.place.runs.find((r) => r.key === key), { x, z } = engine.place.pointOn(run, along), next = engine.place.pointOn(run, along + 6)
    return { x, z, heading: Math.atan2(next.x - x, z - next.z) }
  }
  /** 放一個人。ghost 有值就是半透明的影子，turn 是身體多轉幾度，race 是刻滑的姿勢 */
  const person = ({ x, z, heading, outfit, stance = null, ghost = 0, turn = 0, lift = 0, speed, race, pose }) => {
    const { place } = engine, view = new SkierView(), board = stance ? 'all' : 'gs'
    if (ghost) view.haunt()
    view.wear(findOutfit(outfit))
    if (ghost) view.opacity = ghost
    engine.stage.scene.add(view.root)
    const pitch = -Math.atan(place.tiltAt(x, z, heading)), roll = -Math.atan(place.tiltAt(x, z, heading + Math.PI / 2, 1)), c = Math.cos(-turn), s = Math.sin(-turn)
    const position = view.root.position.clone().set(x, place.heightAt(x, z) + 0.06 + lift, z)
    for (let i = 0; i < 60; i++) {
      view.update({
        position, yaw: -heading + turn, pitch: pitch * c + roll * s, roll: roll * c - pitch * s, lean: 0, crouch: 0.3, air: 0, spin: 0, flip: 0, tumble: 0, speed, visible: true, firm: !lift,
        race: race && { length: findBoard(board).length / USUAL_LENGTH, tilt: 0, lean: 0, twist: 0, tuck: 0, ...race },
        board: stance ? { id: board, toe: stance === 'regular' ? 1 : -1, switched: false, look: 0 } : undefined, ...pose,
      }, 3 + i * DT, DT, 0)
    }
    return view
  }
  /** 揚起一團雪 */
  const puff = ({ x, z }, count, power, heading) => {
    engine.stage.spray.burst(x, engine.place.heightAt(x, z), z, count, power, 0, heading)
    for (let i = 0; i < 3; i++) engine.stage.spray.update(DT)
  }
  /** 從 from 看向 to（up 是離雪面幾公尺），先畫大一倍 */
  const film = (from, to, fov, focus, tip = 0) => {
    const { place, renderer, stage, atmosphere, snowfall } = engine, mode = engine.gates ? engine.gates.place : engine.resort, rider = engine.gates ? engine.gates.rider : mode.rider, { camera } = rider
    camera.clearViewOffset()
    Object.assign(camera, { fov, aspect: W / H })
    camera.position.set(from.x, place.heightAt(from.x, from.z) + from.up, from.z)
    camera.lookAt(to.x, place.heightAt(to.x, to.z) + to.up, to.z)
    camera.rotateZ(tip)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    renderer.setPixelRatio(2)
    renderer.setSize(W, H, false)
    mode.leap()
    for (let i = 0; i < 2; i++) mode.shoot(renderer, stage.scene, atmosphere, snowfall, rider, { x: focus.x, y: place.heightAt(focus.x, focus.z), z: focus.z }, 3, { width: W, height: H })
    // 馬上抄一份，等一下字型的時候畫布就被清掉了
    const copy = Object.assign(document.createElement('canvas'), { width: W * 2, height: H * 2 })
    copy.getContext('2d').drawImage(renderer.domElement, 0, 0, W * 2, H * 2)
    return copy
  }
  /** 把畫面縮成一倍大，寫上標題和紅底的小字；太長就縮小，一定放得進中間的正方形 */
  const letter = async (photo, { big, small, versus }) => {
    const { FONT } = await import('/src/text/language.ts'), ROOM = 604, PAD = 28
    const sheet = Object.assign(document.createElement('canvas'), { width: W, height: H }), pen = sheet.getContext('2d')
    pen.imageSmoothingQuality = 'high'
    pen.drawImage(photo, 0, 0, W, H)
    Object.assign(pen, { textAlign: 'center', textBaseline: 'alphabetic' })
    const fit = async (text, size, room) => {
      await document.fonts.load(`900 ${size}px ${FONT}`, text)
      pen.font = `900 ${size}px ${FONT}`
      const fitted = Math.floor(size * Math.min(1, room / pen.measureText(text).width))
      pen.font = `900 ${fitted}px ${FONT}`
      return fitted
    }
    const size = await fit(big, 128, ROOM)
    pen.fillStyle = '#fff'
    Object.assign(pen, { shadowColor: '#14284a', shadowOffsetY: 8 })
    // 字的正中間固定在同一個高度，縮小了也不會黏在上面；有往下伸的字母就高一點，不碰到小字
    pen.fillText(big, W / 2, (/[gjpqy]/.test(big) ? 72 : 84) + size * 0.37)
    await fit(small, 42, ROOM - PAD * 2)
    const wide = pen.measureText(small).width + PAD * 2
    pen.fillStyle = '#d93424'
    Object.assign(pen, { shadowColor: '#8f1d11', shadowOffsetY: 7 })
    pen.beginPath()
    pen.roundRect((W - wide) / 2, 166, wide, 74, 18)
    pen.fill()
    pen.shadowColor = 'transparent'
    pen.fillStyle = '#fff'
    pen.textBaseline = 'middle'
    pen.fillText(small, W / 2, 205)
    if (versus) {
      await fit('VS', 84, ROOM)
      pen.translate(W / 2, 456)
      pen.rotate(-0.12)
      Object.assign(pen, { strokeStyle: '#14284a', lineWidth: 14, lineJoin: 'round', fillStyle: '#ffc531' })
      pen.strokeText('VS', 0, 0)
      pen.fillText('VS', 0, 0)
    }
    return sheet.toDataURL('image/jpeg', 0.88)
  }
  window.studio = { off, toResort, toGates, spot, person, puff, film, letter }
}

/** 每一種分享怎麼拍，回傳拍好的畫布。 */
export const SCENES = {
  /** 前面的人揮手等，朋友滑單板跟在後面 */
  together: async ({ off, toResort, spot, person, puff, film }) => {
    await toResort('naeba', 'ice')
    const o = spot('第 2 雪道', 260), { heading } = o, back = off(o, heading, -2.2, 1.75)
    const guide = person({ ...off(o, heading, 2.6, -1.5), heading, outfit: 'courier', turn: -0.35, speed: 9, pose: { crouch: 0.12, lean: 0.05 } })
    guide.arms[0].rotation.set(0.2, 0, -1.75)
    guide.arms[1].rotation.set(0.2, 0.2, 0.1)
    const friend = person({ ...back, heading: heading - 0.25, outfit: 'mint', stance: 'regular', speed: 16, pose: { crouch: 0.45, lean: 0.3 } })
    friend.arms[1].rotation.set(0.2, 0, 1.1)
    puff(back, 50, 3.5, heading + Math.PI)
    return film({ ...off(o, heading, 9.6, 0), up: 1.15 }, { ...o, up: 2.75 }, 40, o)
  },
  /** 滑單板的人從大雪坡上跳起來 */
  run: async ({ off, toResort, spot, person, puff, film }) => {
    await toResort('naeba', 'dawn')
    const o = spot('男子大迴轉', 120), { heading } = o, at = off(o, heading, 4, 0.3)
    person({ ...at, heading, outfit: 'sakura', stance: 'regular', lift: 1.1, turn: 0.25, speed: 22, pose: { crouch: 0.5, air: 1, lean: 0.25, pitch: 0.1 } })
    puff(off(at, heading, -1.5, 0), 70, 5, heading)
    return film({ ...off(o, heading, 9.9, 0.9), up: 0.7 }, { ...at, up: 3.05 }, 42, at)
  },
  /** 快遞站在旗門旁邊招手，自己的影子正在過彎 */
  dare: async ({ off, toGates, person, film }) => {
    await toGates('dusk')
    const { inner, heading, side } = window.engine.track.gates[2], at = off(inner, heading, 2.4, -side * 2.3)
    const courier = person({ ...at, heading, outfit: 'courier', turn: -0.15, speed: 5, pose: { crouch: 0.1 } })
    courier.arms[0].rotation.set(1.25, 0, -0.35)
    courier.arms[1].rotation.set(0.2, 0, 0.15)
    person({ ...off(inner, heading, 0.2, -side * 4.5), heading, outfit: 'courier', ghost: 0.5, turn: 0.3, speed: 22, race: { tuck: 0.4, tilt: -0.5, lean: -0.45 }, pose: { crouch: 0.55 } })
    return film({ ...off(inner, heading, 9.8, -side * 2.7), up: 0.9 }, { ...off(inner, heading, 1, -side * 2.85), up: 3.62 }, 42, at)
  },
  /** 頒獎台：贏的人跳起來，輸的人倒插在雪裡 */
  beat: async ({ toGates, film }) => {
    await toGates('ice')
    const { engine } = window, { scene, materials, spray } = engine.stage
    const [{ PodiumView }, { podiumOf, beside }] = await Promise.all([import('/src/game/view/podium.ts'), import('/src/game/podium.ts')]), at = podiumOf(engine.track)
    const podium = new PodiumView(scene, materials, engine.place, spray, at, { outfit: 'courier', board: 'all', stance: null }, { outfit: 'bear', board: 'gs', stance: null }, 'dive')
    for (let i = 0; i < 40; i++) podium.update(1 / 30, 0)
    podium.strike(0)
    return film({ ...beside(at, 9.6, -0.05), up: 1.1 }, { x: at.x, z: at.z, up: 3.75 }, 43, at)
  },
  /** 三個人的頒獎台：冠軍在中間跳起來 */
  week: async ({ toGates, film }) => {
    await toGates('dawn')
    const { engine } = window, { scene, materials, spray } = engine.stage
    const [{ PodiumView }, { podiumOf, beside }] = await Promise.all([import('/src/game/view/podium.ts'), import('/src/game/podium.ts')]), at = podiumOf(engine.track), gear = (outfit, stance = null) => ({ outfit, board: stance ? 'all' : 'gs', stance })
    const podium = new PodiumView(scene, materials, engine.place, spray, at, gear('courier'), null, null, [gear('bear'), gear('sakura')])
    for (let i = 0; i < 40; i++) podium.update(1 / 30, 0)
    podium.strike(0)
    return film({ ...beside(at, 11.6, 0), up: 1.1 }, { x: at.x, z: at.z, up: 3.7 }, 43, at)
  },
  /** 兩個人在起點面對面 */
  duel: async ({ off, toGates, person, film }) => {
    await toGates('ice')
    const { start, gates: [{ heading }] } = window.engine.track
    person({ ...off(start, heading, 0, 1.75), heading, outfit: 'courier', turn: 0.95, speed: 6, pose: { crouch: 0.45 } })
    person({ ...off(start, heading, 0, -1.75), heading, outfit: 'aurora', turn: -0.95, speed: 6, pose: { crouch: 0.45 } })
    return film({ ...off(start, heading, 9, 0), up: 1.1 }, { x: start.x, z: start.z, up: 2.75 }, 36, start, 0.13)
  },
}
