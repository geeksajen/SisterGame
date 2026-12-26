import * as THREE from 'three'
import { GameAudio } from './audio'
import { findOutfit } from './outfits'
import { Race } from './race'
import { Rider, type Action, type Moment, type PlayerState, type Stage } from './rider'
import { loadSave, writeSave, type SaveData } from './save'
import { Sim, type JumpMode } from './sim'
import { clamp } from './terrain'
import { Atmosphere, createMaterials } from './view/atmosphere'
import { AvalancheView } from './view/avalanche'
import { Snowfall, SnowSpray } from './view/effects'

export type Screen = 'menu' | 'playing' | 'paused' | 'over'
export interface Result {
  score: number; distance: number; coins: number; deliveries: number; tricks: number; bestCombo: number; isBest: boolean
}
export interface RaceResult {
  /** 0 是左邊的玩家 1，1 是右邊的玩家 2，null 是平手 */
  winner: 0 | 1 | null
  /** time 為 null 代表還沒滑到終點 */
  players: { time: number | null; remaining: number; deliveries: number; tricks: number; coins: number }[]
}
export interface GameState {
  screen: Screen
  /** 一人玩時一筆，兩人比賽時依左右各一筆 */
  players: PlayerState[]
  /** 比賽倒數的秒數，0 為已出發；一人玩時為 null */
  countdown: number | null
  /** 已出發多久 */
  elapsed: number
  /** 目前領先或已獲勝的是誰，只在有人抵達後才有值 */
  winner: 0 | 1 | null
  result: Result | null
  raceResult: RaceResult | null
  save: SaveData
}

const WASD: Record<string, Action> = { KeyA: 'left', KeyD: 'right', KeyW: 'up', KeyS: 'down' }
const ARROWS: Record<string, Action> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' }
/** 每位玩家的按鍵：一人玩時兩組方向鍵都能用；兩人時左手邊 WASD、右手邊方向鍵。 */
const SOLO_KEYS: Record<string, Action>[] = [{ ...WASD, ...ARROWS, Space: 'jump', KeyC: 'look' }]
const DUO_KEYS: Record<string, Action>[] = [{ ...WASD, Space: 'jump' }, { ...ARROWS, Enter: 'jump', NumpadEnter: 'jump' }]

const HUD_INTERVAL = 0.08
const INTRO_TIME = 1.25

/** 串起規則、畫面、聲音與輸入；React 只訂閱 getState()。 */
export class Engine {
  private state: GameState
  private readonly listeners = new Set<() => void>()
  private readonly renderer: THREE.WebGLRenderer
  private readonly atmosphere: Atmosphere
  private readonly avalanche: AvalancheView
  private readonly snowfall: Snowfall
  private readonly stage: Stage
  /** 第二位玩家到需要時才建立 */
  private readonly pool: Rider[] = []
  private riders: Rider[] = []
  private race: Race | null = null

  private last = 0
  private time = 0
  /** 這一幀遊戲世界前進的秒數，暫停時為 0 */
  private step = 0
  private hudClock = 0
  private banked = false
  private pixelRatio = Math.min(devicePixelRatio, 2)
  private slowFrames = 0
  private readonly at = new THREE.Vector3()

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFShadowMap

    const scene = new THREE.Scene()
    const materials = createMaterials()
    const save = loadSave()
    this.atmosphere = new Atmosphere(scene, materials)
    this.stage = { scene, materials, spray: new SnowSpray(scene, materials), audio: new GameAudio(save.muted) }
    this.avalanche = new AvalancheView(scene)
    this.snowfall = new Snowfall(scene)
    this.state = { screen: 'menu', players: [], countdown: null, elapsed: 0, winner: null, result: null, raceResult: null, save }
    this.prepare()

    addEventListener('resize', this.resize)
    addEventListener('keydown', this.keyDown)
    addEventListener('keyup', this.keyUp)
    addEventListener('blur', this.onBlur)
    this.resize()
    this.renderer.setAnimationLoop(this.frame)
  }

  /** 玩家 1 的規則狀態，方便在主控台查看。 */
  get sim() { return this.riders[0].sim }

  // ---- React 介面 ----
  subscribe = (fn: () => void) => {
    this.listeners.add(fn)
    return () => { this.listeners.delete(fn) }
  }
  getState = () => this.state

  private set(patch: Partial<GameState>) {
    this.state = { ...this.state, ...patch }
    this.listeners.forEach((fn) => fn())
  }
  private saveWith(patch: Partial<SaveData>) {
    const save = { ...this.state.save, ...patch }
    writeSave(save)
    this.set({ save })
  }

  // ---- 操作 ----
  start = () => {
    if (this.state.screen === 'playing') return
    this.stage.audio.unlock()
    if (this.state.screen !== 'menu') this.prepare()
    for (const r of this.riders) {
      r.release()
      r.startFromFront()
    }
    this.pushHud()
    this.set({ screen: 'playing', result: null, raceResult: null })
    if (this.race) this.stage.audio.tick()
  }
  pause = () => {
    if (this.state.screen !== 'playing' || this.sim.over) return
    this.stage.audio.ambience(0, 0, 0)
    this.riders.forEach((r) => r.release())
    this.set({ screen: 'paused' })
  }
  resume = () => {
    if (this.state.screen === 'paused') this.set({ screen: 'playing' })
  }
  toMenu = () => {
    this.bank()
    this.stage.audio.ambience(0, 0, 0)
    this.prepare()
    this.set({ screen: 'menu', result: null, raceResult: null })
  }
  toggleMute = () => {
    const muted = !this.state.save.muted
    this.stage.audio.setMuted(muted)
    this.saveWith({ muted })
  }
  /** 立即生效，暫停中切換也可以馬上比較兩種手感。 */
  setJumpMode = (jumpMode: JumpMode) => {
    for (const { sim } of this.riders) {
      sim.jumpMode = jumpMode
      sim.charge = 0
    }
    this.saveWith({ jumpMode })
  }
  /** 在主畫面選擇一人玩或兩人比賽。 */
  setPlayers = (players: 1 | 2) => {
    if (this.state.screen !== 'menu' || players === this.state.save.players) return
    this.saveWith({ players })
    this.prepare()
  }
  /** 已擁有就穿上；買得起就購買並穿上。 */
  chooseOutfit = (id: string) => {
    const outfit = findOutfit(id)
    const { owned, coins } = this.state.save
    if (!owned.includes(id)) {
      if (coins < outfit.price) return
      this.stage.audio.unlock()
      this.stage.audio.buy()
      this.saveWith({ coins: coins - outfit.price, owned: [...owned, id], outfit: id })
      this.riders[0].burst()
    } else {
      this.saveWith({ outfit: id })
    }
    this.dress()
    this.riders[0].skier.popPack()
  }

  /** 玩家 2 目前自動穿上和玩家 1 顏色差很多的造型，方便辨認。 */
  private dress() {
    const { outfit } = this.state.save
    this.riders[0].wear(findOutfit(outfit))
    this.riders[1]?.wear(findOutfit(outfit === 'courier' || outfit === 'sakura' ? 'mint' : 'courier'))
  }

  /** 準備一條新賽道，玩家站在起點。 */
  private prepare() {
    const { players, jumpMode } = this.state.save
    const seed = (Math.random() * 2 ** 31) | 0
    this.race = players === 2 ? new Race(seed, jumpMode) : null
    while (this.pool.length < players) this.pool.push(new Rider(this.stage))
    this.riders = this.pool.slice(0, players)
    this.pool.slice(players).forEach((r) => r.bench())
    const sims = this.race?.sims ?? [new Sim(seed, jumpMode)]
    this.riders.forEach((r, i) => r.reset(sims[i]))
    this.dress()
    this.stage.spray.clear()
    this.banked = false
  }

  /** 結算這一趟：金幣入帳、更新最佳紀錄。只會執行一次。 */
  private bank(): Result | null {
    if (this.banked || this.sim.time === 0) return null
    this.banked = true
    const { save } = this.state
    const coins = this.riders.reduce((sum, r) => sum + r.sim.coins, 0)
    if (this.race) {
      // 比賽不算個人紀錄，但兩人撿的金幣都會存起來
      this.saveWith({ coins: save.coins + coins })
      return null
    }
    const { score } = this.sim
    const distance = Math.floor(this.sim.distance)
    const isBest = score > save.best
    this.saveWith({
      coins: save.coins + coins, best: Math.max(save.best, score), bestDistance: Math.max(save.bestDistance, distance),
    })
    return { score, distance, coins, deliveries: this.sim.deliveries, tricks: this.sim.tricks, bestCombo: this.sim.bestCombo, isBest }
  }

  // ---- 輸入 ----
  private get keys() { return this.race ? DUO_KEYS : SOLO_KEYS }

  private keyDown = (e: KeyboardEvent) => {
    if (e.code === 'KeyM' && !e.repeat) this.toggleMute()
    if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) {
      if (this.state.screen === 'playing') this.pause()
      else this.resume()
    }
    if (this.state.screen !== 'playing') return
    this.keys.forEach((map, i) => {
      const action = map[e.code]
      if (!action) return
      this.riders[i].held.add(action)
      if (action === 'jump' && !e.repeat) this.riders[i].jumpTapped = true
      e.preventDefault()
    })
  }
  private keyUp = (e: KeyboardEvent) => {
    this.keys.forEach((map, i) => {
      const action = map[e.code]
      if (action) this.riders[i].held.delete(action)
    })
  }
  private onBlur = () => this.pause()

  // ---- 每幀 ----
  private frame = (ms: number) => {
    const raw = (ms - this.last) / 1000
    this.last = ms
    this.adaptQuality(raw)
    if (this.state.screen === 'paused') this.step = 0
    else this.advance(clamp(raw, 0, 0.05))
    this.draw()
  }

  /** 推進遊戲 dt 秒。 */
  advance(dt: number) {
    const { sim, race } = this
    const playing = this.state.screen === 'playing'
    const active = playing || this.state.screen === 'over'
    // 被追上的瞬間放慢，看清楚雪牆蓋下來
    const step = sim.over && sim.overTime < 0.9 ? dt * 0.5 : dt
    this.step = step
    this.time += step
    if (active) {
      const inputs = this.riders.map((r) => r.readInput())
      if (race) this.advanceRace(race, step, inputs)
      else sim.update(step, inputs[0])
      for (const r of this.riders) {
        r.jumpTapped = false
        r.handleEvents()
      }
      if (playing && race?.over) this.finishRace(race)
      if (playing && !race && sim.over && sim.overTime > 1.9) this.set({ screen: 'over', result: this.bank() })
    }
    this.animate(step, active)
    for (const r of this.riders) r.ageToasts(dt)
    this.hudClock += dt
    if (playing && (this.hudClock > HUD_INTERVAL || this.riders.some((r) => r.toastsChanged))) this.pushHud()
  }

  private advanceRace(race: Race, dt: number, inputs: Parameters<Race['update']>[1]) {
    const { audio } = this.stage
    const before = Math.ceil(race.countdown)
    const hadWinner = race.winner !== null
    race.update(dt, inputs)
    const now = Math.ceil(race.countdown)
    if (now !== before) {
      if (now > 0) audio.tick()
      else audio.go()
      this.pushHud()
    }
    if (race.winner !== null && !hadWinner) {
      audio.win()
      this.riders[race.winner].cheering = true
    }
  }

  private finishRace(race: Race) {
    this.bank()
    this.set({
      screen: 'over',
      raceResult: {
        winner: race.winner,
        players: race.sims.map((s) => ({
          time: s.finishTime, remaining: Math.max(0, Math.ceil(s.goal! - s.distance)), deliveries: s.deliveries, tricks: s.tricks, coins: s.coins,
        })),
      },
    })
  }

  private pushHud() {
    this.hudClock = 0
    this.set({
      players: this.riders.map((r) => r.snapshot()),
      countdown: this.race && Math.ceil(this.race.countdown), elapsed: this.sim.time, winner: this.race?.winner ?? null,
    })
  }

  private animate(dt: number, active: boolean) {
    const { riders, race, sim, time } = this
    const moment: Moment = {
      time, active,
      intro: race ? race.countdown > 1.4 : sim.time < INTRO_TIME,
      waiting: !!race && race.countdown > 0,
      center: riders.reduce((sum, r) => sum + r.sim.x, 0) / riders.length,
    }
    for (const r of riders) r.animate(dt, moment)
    if (riders.some((r) => r.seesAvalanche)) this.avalanche.update(-sim.avalanche, time, this.stage.spray)
    this.stage.spray.update(dt)

    if (this.state.screen === 'menu') return
    const loudest = (of: (r: Rider) => number) => Math.max(...riders.map(of))
    if (sim.over) this.stage.audio.ambience(0, 0, Math.max(0, 1 - sim.overTime / 2.5))
    else this.stage.audio.ambience(moment.waiting ? 0 : loudest((r) => r.sim.speed), loudest((r) => r.carving), loudest((r) => r.danger))
  }

  /** 一人時畫滿整個視窗；兩人比賽時左右各畫一次。選單永遠只畫一次。 */
  private draw() {
    const { renderer, riders, atmosphere } = this
    const split = riders.length > 1 && this.state.screen !== 'menu'
    const half = Math.round(innerWidth / 2)
    riders.forEach((r, i) => {
      if (!split && i > 0) {
        // 沒有要畫，但先把賽道準備好，出發時才不會頓一下
        r.world.update(r.sim.distance, this.time, this.step, atmosphere.lamps)
        return
      }
      const left = split ? half * i : 0
      const width = split ? (i ? innerWidth - half : half) : innerWidth
      r.setAspect(width / Math.max(1, innerHeight))
      for (const other of riders) other.world.visible = other === r
      this.at.set(r.sim.x, r.sim.y, r.sim.z)
      atmosphere.update(r.sim.distance, this.at, r.camera, this.time)
      r.world.update(r.sim.distance, this.time, this.step, atmosphere.lamps)
      this.snowfall.update(this.time, r.camera, renderer.domElement.height)
      this.avalanche.visible = r.seesAvalanche
      renderer.setViewport(left, 0, width, innerHeight)
      renderer.setScissor(left, 0, width, innerHeight)
      renderer.setScissorTest(split)
      renderer.render(this.stage.scene, r.camera)
    })
  }

  /** 持續低於約 45 fps 時降低解析度，優先保持流暢。 */
  private adaptQuality(seconds: number) {
    if (this.state.screen !== 'playing' || seconds > 0.25) return
    this.slowFrames = Math.max(0, this.slowFrames + (seconds > 1 / 45 ? 1 : -0.5))
    if (this.slowFrames > 90 && this.pixelRatio > 0.75) {
      this.pixelRatio = Math.max(0.75, this.pixelRatio - 0.25)
      this.slowFrames = 0
      this.resize()
    }
  }

  private resize = () => {
    this.renderer.setPixelRatio(this.pixelRatio)
    this.renderer.setSize(innerWidth, innerHeight, false)
  }
}
