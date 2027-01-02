/** 滑完一趟掛著的票上的照片（src/ui/tickets）：在那座雪場最有名的地方滑一段，從玩家的鏡頭拍。沒有字，每種語言共用。 */

/** 拍出來多大，票上大約是它的三分之一 */
export const TICKET = { width: 384, height: 256 }
/** 滑幾秒以後拍、是什麼天色，以及最後轉彎轉幾秒（雪才會揚起來） */
export const STOPS = { naeba: { after: 19, sky: 'dawn' }, nekoma: { after: 9, sky: 'ice' }, rusutsu: { after: 8, sky: 'dawn', turn: 0.9 }, kiroro: { after: 6, sky: 'night' } }

/** 在遊戲頁面裡執行：出發、滑一段、拍一張。 */
export const punch = async (id, { after, sky, turn = 0 }, size) => {
  const { engine } = window, { ticketTo, tripOf } = await import('/src/game/tickets.ts')
  engine.renderer.setAnimationLoop(null)
  const until = async (ok) => { while (!ok()) { engine.frame(performance.now()); await new Promise((r) => setTimeout(r)) } }
  engine.setTaught(true)
  engine.saveWith({ crowd: 'empty' })
  engine.openResorts()
  engine.chooseResort(id)
  await until(() => engine.getState().screen === 'map')
  const ticket = ticketTo(id), entry = tripOf(engine.place, ticket)
  // 要去樹林的直接站在入口，不拍前面那一段路
  const into = entry.into ? engine.place.entryTo(entry.into) : entry
  engine.launchRide(into.start, engine.usualTerms, into)
  const { resort, renderer, stage, atmosphere, snowfall } = engine
  resort.sky = sky
  for (let t = 0; t < after; t += 1 / 60) {
    if (t > after - turn) engine.press('left')
    engine.advance(1 / 60)
  }
  renderer.setPixelRatio(1)
  renderer.setSize(size.width, size.height, false)
  resort.leap()
  const me = resort.rider.sim
  for (let i = 0; i < 2; i++) resort.shoot(renderer, stage.scene, atmosphere, snowfall, resort.rider, me, engine.time, size)
  return renderer.domElement.toDataURL('image/webp', 0.86)
}
