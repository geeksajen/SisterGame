import * as THREE from 'three'
import { GameAudio } from './audio'
import { findOutfit } from './outfits'
import { loadSave, writeSave, type SaveData } from './save'
import { avalancheSpeed, Sim, type Input, type SimEvent } from './sim'
import { clamp, damp, groundHeight, lerp, slopePitch, trackCenter } from './terrain'
import { themeAt } from './themes'
import { Atmosphere, createMaterials } from './view/atmosphere'
import { AvalancheView } from './view/avalanche'
import { FlyingParcels, SkiTrail, Snowfall, SnowSpray } from './view/effects'
import { SkierView } from './view/skier'
import { WorldView } from './view/world'

export type Screen = 'menu' | 'playing' | 'paused' | 'over'
export interface Toast { id: number; text: string; points?: number; tone: 'good' | 'trick' | 'bad' | 'place' }
export interface Result {
  score: number; distance: number; coins: number; deliveries: number; tricks: number; bestCombo: number; isBest: boolean
}
export interface GameState {
  screen: Screen
  score: number
  distance: number
  coins: number
  combo: number
  boost: number
  boosting: boolean
  gap: number
  toasts: Toast[]
  result: Result | null
  save: SaveData
}

const KEYS: Record<string, 'left' | 'right' | 'up' | 'down' | 'jump' | 'look'> = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', Space: 'jump', KeyC: 'look',
}
const HUD_INTERVAL = 0.08
const TOAST_LIFE = 1.7
const INTRO_TIME = 1.25

/** 串起規則、畫面、聲音與輸入；React 只訂閱 getState()。 */
export class Engine {
  sim = new Sim(1)

  private state: GameState
  private readonly listeners = new Set<() => void>()
  private readonly renderer: THREE.WebGLRenderer
  private readonly scene = new THREE.Scene()
  private readonly camera = new THREE.PerspectiveCamera(58, 1, 0.1, 1000)
  private readonly atmosphere: Atmosphere
  private readonly world: WorldView
  private readonly skier = new SkierView()
  private readonly avalanche: AvalancheView
  private readonly spray: SnowSpray
  private readonly trail: SkiTrail
  private readonly snowfall: Snowfall
  private readonly parcels: FlyingParcels
  private readonly audio: GameAudio

  private readonly held = new Set<string>()
  private last = 0
  private time = 0
  private hudClock = 0
  private toastId = 0
  private toastAges = new Map<number, number>()
  private themeId = ''
  private banked = false

  /** 鏡頭：0 在背後，π 在正面 */
  private orbit = 0
  private focusX = 0
  private focusY = 0
  private shake = 0
  private turnAround = 1
  private pixelRatio = Math.min(devicePixelRatio, 2)
  private slowFrames = 0
  private readonly look = new THREE.Vector3()
  private readonly eye = new THREE.Vector3()
  private readonly at = new THREE.Vector3()

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFShadowMap

    const materials = createMaterials()
    this.atmosphere = new Atmosphere(this.scene, materials)
    this.world = new WorldView(this.scene, materials)
    this.trail = new SkiTrail(this.scene, materials)
    this.spray = new SnowSpray(this.scene, materials)
    this.avalanche = new AvalancheView(this.scene)
    this.snowfall = new Snowfall(this.scene)
    this.parcels = new FlyingParcels(this.scene)
    this.scene.add(this.skier.root)

    const save = loadSave()
    this.audio = new GameAudio(save.muted)
    this.skier.wear(findOutfit(save.outfit))
    this.state = {
      screen: 'menu', score: 0, distance: 0, coins: 0, combo: 1, boost: 0, boosting: false, gap: 0, toasts: [], result: null, save,
    }
    this.prepare()

    addEventListener('resize', this.resize)
    addEventListener('keydown', this.keyDown)
    addEventListener('keyup', this.keyUp)
    addEventListener('blur', this.onBlur)
    this.resize()
    this.renderer.setAnimationLoop(this.frame)
  }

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
    this.audio.unlock()
    if (this.state.screen !== 'menu') this.prepare()
    this.held.clear()
    this.orbit = Math.PI
    this.set({ screen: 'playing', result: null, toasts: [] })
    this.pushHud()
  }
  pause = () => {
    if (this.state.screen !== 'playing' || this.sim.over) return
    this.audio.ambience(0, 0, 0)
    this.held.clear()
    this.set({ screen: 'paused' })
  }
  resume = () => {
    if (this.state.screen === 'paused') this.set({ screen: 'playing' })
  }
  toMenu = () => {
    this.bank()
    this.prepare()
    this.set({ screen: 'menu', result: null, toasts: [] })
  }
  toggleMute = () => {
    const muted = !this.state.save.muted
    this.audio.setMuted(muted)
    this.saveWith({ muted })
  }
  /** 已擁有就穿上；買得起就購買並穿上。 */
  chooseOutfit = (id: string) => {
    const outfit = findOutfit(id)
    const { owned, coins } = this.state.save
    if (!owned.includes(id)) {
      if (coins < outfit.price) return
      this.audio.unlock()
      this.audio.buy()
      this.saveWith({ coins: coins - outfit.price, owned: [...owned, id], outfit: id })
      this.burstAtSkier()
    } else {
      this.saveWith({ outfit: id })
    }
    this.skier.wear(outfit)
    this.skier.popPack()
  }

  private burstAtSkier() {
    this.spray.burst(this.sim.x, this.sim.y, this.sim.z, 50, 5, 0)
  }

  /** 準備一條新賽道，玩家站在起點。 */
  private prepare() {
    this.sim = new Sim((Math.random() * 2 ** 31) | 0)
    this.world.reset(this.sim.course)
    this.trail.clear()
    this.spray.clear()
    this.parcels.clear()
    this.toastAges.clear()
    this.themeId = themeAt(0).current.id
    this.banked = false
    this.focusX = this.sim.x
    this.focusY = this.sim.y
    this.shake = 0
    this.turnAround = 1
  }

  /** 結算這一趟：金幣入帳、更新最佳紀錄。只會執行一次。 */
  private bank() {
    if (this.banked || this.sim.time === 0) return null
    this.banked = true
    const { score, coins } = this.sim
    const distance = Math.floor(this.sim.distance)
    const { save } = this.state
    const isBest = score > save.best
    this.saveWith({
      coins: save.coins + coins, best: Math.max(save.best, score), bestDistance: Math.max(save.bestDistance, distance),
    })
    return { score, distance, coins, deliveries: this.sim.deliveries, tricks: this.sim.tricks, bestCombo: this.sim.bestCombo, isBest }
  }

  // ---- 輸入 ----
  private keyDown = (e: KeyboardEvent) => {
    if (e.code === 'KeyM' && !e.repeat) this.toggleMute()
    if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) {
      if (this.state.screen === 'playing') this.pause()
      else this.resume()
    }
    const key = KEYS[e.code]
    if (key && this.state.screen === 'playing') {
      this.held.add(key)
      e.preventDefault()
    }
  }
  private keyUp = (e: KeyboardEvent) => {
    const key = KEYS[e.code]
    if (key) this.held.delete(key)
  }
  private onBlur = () => this.pause()

  private readInput(): Input {
    const h = this.held
    return {
      steer: (h.has('right') ? 1 : 0) - (h.has('left') ? 1 : 0),
      up: h.has('up'), down: h.has('down'), jump: h.has('jump'),
    }
  }

  // ---- 每幀 ----
  private frame = (ms: number) => {
    const raw = (ms - this.last) / 1000
    this.last = ms
    const dt = clamp(raw, 0, 0.05)
    this.adaptQuality(raw)
    if (this.state.screen !== 'paused') this.advance(dt)
    this.renderer.render(this.scene, this.camera)
  }

  /** 推進遊戲與畫面 dt 秒。 */
  advance(dt: number) {
    const { sim } = this
    const playing = this.state.screen === 'playing'
    const active = playing || this.state.screen === 'over'
    // 被追上的瞬間放慢，看清楚雪牆蓋下來
    const step = sim.over && sim.overTime < 0.9 ? dt * 0.5 : dt
    this.time += step
    if (active) {
      sim.update(step, this.readInput())
      for (const e of sim.events) this.handle(e)
      sim.events = []
      if (playing && sim.over && sim.overTime > 1.9) {
        const result = this.bank()
        this.set({ screen: 'over', result, toasts: [] })
      }
    }
    this.animate(step, active)
    this.updateToasts(dt)
    this.hudClock += dt
    if (playing && this.hudClock > HUD_INTERVAL) this.pushHud()
  }

  private pushHud() {
    this.hudClock = 0
    const { sim } = this
    this.set({
      score: sim.score, distance: Math.floor(sim.distance), coins: sim.coins, combo: sim.combo,
      boost: sim.boost, boosting: sim.boosting, gap: Math.max(0, Math.round(sim.gap)),
    })
  }

  private toast(text: string, tone: Toast['tone'], points?: number) {
    const id = ++this.toastId
    this.toastAges.set(id, 0)
    this.set({ toasts: [...this.state.toasts.slice(-2), { id, text, tone, points }] })
  }
  private updateToasts(dt: number) {
    if (!this.state.toasts.length) return
    for (const t of this.state.toasts) this.toastAges.set(t.id, (this.toastAges.get(t.id) ?? 0) + dt)
    const alive = this.state.toasts.filter((t) => this.toastAges.get(t.id)! < TOAST_LIFE)
    if (alive.length !== this.state.toasts.length) this.set({ toasts: alive })
  }

  private handle(e: SimEvent) {
    const { sim, audio } = this
    switch (e.type) {
      case 'coin':
        audio.coin()
        break
      case 'deliver': {
        audio.deliver(e.combo)
        const c = e.gate.cabin
        this.at.set(c.x + Math.sin(c.rot) * 2.2, groundHeight(c.x, c.z) + 1.2, c.z + Math.cos(c.rot) * 2.2)
        this.parcels.throw(this.skier.packPosition(this.eye), this.at)
        this.skier.popPack()
        this.toast('送達', 'good', e.points)
        break
      }
      case 'miss':
        audio.miss()
        this.toast('漏送了，連續中斷', 'bad')
        break
      case 'jump':
        audio.jump()
        this.spray.burst(sim.x, sim.y, sim.z, 14, 3, sim.speed * 0.4)
        break
      case 'ramp':
        audio.ramp()
        this.spray.burst(sim.x, sim.y, sim.z, 20, 3, sim.speed * 0.5)
        break
      case 'land':
        audio.land(e.impact)
        this.shake = Math.max(this.shake, e.impact * 0.35)
        this.spray.burst(sim.x, sim.y, sim.z, 16 + e.impact * 40, 3 + e.impact * 4, sim.speed * 0.6)
        break
      case 'trick':
        audio.trick()
        this.toast(e.name, 'trick', e.points)
        break
      case 'near':
        audio.near()
        this.toast('擦身而過', 'good', e.points)
        break
      case 'crash':
        audio.crash()
        this.shake = 1
        this.spray.burst(sim.x, sim.y + 0.5, sim.z, 80, 8, 4)
        this.toast(e.kind === 'landing' ? '沒站穩！' : '撞到了！', 'bad')
        break
      case 'boost':
        audio.boost()
        break
      case 'caught':
        audio.caught()
        this.shake = 1
        this.pushHud()
        break
      case 'recover':
        break
    }
  }

  private animate(dt: number, active: boolean) {
    const { sim, time } = this
    const danger = active ? clamp(1 - sim.gap / 60, 0, 1) : 0
    const carving = sim.airborne || sim.crash > 0 || sim.over ? 0 : Math.abs(sim.heading) / 0.8 + (sim.braking ? 0.7 : 0)

    // 角色
    this.turnAround = damp(this.turnAround, active ? 0 : 1, 7, dt)
    const pitch = slopePitch(sim.x, sim.z)
    const facing = Math.PI * 0.86 * this.turnAround
    const buried = sim.over && sim.gap < -5
    this.at.set(sim.x, sim.y + 0.06, sim.z)
    this.skier.update({
      position: this.at,
      yaw: -sim.heading * 1.15 + facing + (active ? 0 : Math.sin(time * 0.6) * 0.12),
      pitch: -pitch * Math.cos(facing) * (sim.airborne ? 0.35 : 1),
      lean: -sim.steer * (sim.airborne ? 0.12 : 0.34) * (sim.crash > 0 ? 0 : 1) + (sim.braking ? Math.sin(time * 40) * 0.02 : 0),
      crouch: active ? clamp(0.42 + sim.charge * 0.6 + (sim.boosting ? 0.65 : 0) + Math.abs(sim.steer) * 0.25 - (sim.airborne ? 0.3 : 0), 0, 1) : 0,
      air: sim.airborne ? 1 : 0,
      spin: sim.spin, flip: sim.flip,
      tumble: sim.crash > 0 ? 1 - sim.crash / 1.2 : 0,
      speed: active ? sim.speed : 3,
      visible: !buried && !(sim.invulnerable > 0 && Math.floor(time * 12) % 2 === 0),
    }, time, dt, this.atmosphere.night)

    // 雪痕與雪花
    if (active && !sim.over) {
      if (sim.airborne || sim.crash > 0) this.trail.lift()
      else this.trail.mark(sim.x, sim.z + 0.4)
      const amount = carving * sim.speed * dt * 5 + (sim.boosting ? 90 * dt : 0)
      for (let n = Math.floor(amount + Math.random()); n > 0; n--) {
        const side = Math.abs(sim.heading) > 0.12 ? -Math.sign(sim.heading) : Math.random() < 0.5 ? -1 : 1
        const r = Math.random()
        this.spray.emit(
          sim.x + side * (0.25 + r * 0.3), sim.y + 0.12, sim.z + 0.5 + r,
          side * (1.5 + r * 5), 1.5 + Math.random() * 3.4, -sim.speed * (0.35 + Math.random() * 0.3),
          0.04 + Math.random() * 0.11, 0.45 + Math.random() * 0.4,
        )
      }
    }
    for (const p of this.parcels.update(dt)) this.spray.burst(p.x, p.y, p.z, 26, 5, 0)

    // 鏡頭
    const lookingBack = active && (sim.over || sim.time < INTRO_TIME || (this.held.has('look') && this.state.screen === 'playing'))
    this.orbit = damp(this.orbit, lookingBack ? Math.PI : 0, sim.over ? 14 : sim.time < 3 ? 4.5 : 12, dt)
    this.moveCamera(dt, active, danger)

    const front = -sim.avalanche
    const seen = active && (this.orbit > 0.25 || sim.gap < 32)
    this.avalanche.update(front, seen, time, this.spray)
    this.spray.update(dt)

    this.at.set(sim.x, sim.y, sim.z)
    this.atmosphere.update(sim.distance, this.at, this.camera, time)
    this.world.update(sim.distance, time, dt, this.atmosphere.lamps)
    this.snowfall.update(time, this.camera, this.renderer.domElement.height)

    const theme = themeAt(sim.distance)
    const id = theme.blend > 0.5 ? theme.next.id : theme.current.id
    if (id !== this.themeId) {
      this.themeId = id
      if (active && !sim.over) this.toast(theme.blend > 0.5 ? theme.next.name : theme.current.name, 'place')
    }
    if (this.state.screen !== 'menu') {
      this.audio.ambience(sim.over ? 0 : sim.speed, carving, sim.over ? Math.max(0, 1 - sim.overTime / 2.5) : danger)
    }
  }

  private moveCamera(dt: number, active: boolean, danger: number) {
    const { sim, camera } = this
    const portrait = camera.aspect < 1
    if (!active) {
      // 選單：角色站在右側，背景是整片山谷
      const sway = Math.sin(this.time * 0.25) * 0.5
      const shift = portrait ? 0 : -1.25 * Math.min(1.5, camera.aspect / 1.6)
      camera.position.set(sim.x + shift + sway, sim.y + 2.75, sim.z + 5.6)
      camera.lookAt(sim.x + shift + sway * 0.4, sim.y + (portrait ? 0.6 : 0.95), sim.z - 3)
      this.setFov(portrait ? 62 : 50)
      return
    }
    const ground = groundHeight(sim.x, sim.z)
    this.focusX = damp(this.focusX, sim.x, 9, dt)
    this.focusY = damp(this.focusY, lerp(ground, sim.y, 0.6), 14, dt)
    this.shake = damp(this.shake, 0, 5, dt)

    const front = (1 - Math.cos(this.orbit)) / 2
    const distance = lerp(clamp(sim.gap - 5, 3.6, 7.8), sim.over ? 18 : 6.6, front)
    const dx = Math.sin(this.orbit) * distance
    const dz = Math.cos(this.orbit) * distance
    const height = lerp(2.75, sim.over ? 4.2 : 1.55, front)
    this.eye.set(this.focusX + dx + front * -1.6, this.focusY + dz * 0.3 + height, sim.z + dz)
    // 結尾鏡頭離玩家較遠，放在沒有樹石的安全路線上才不會被擋住
    if (sim.over) this.eye.x = lerp(this.eye.x, sim.course.lane(this.eye.z), front)
    this.eye.y = Math.max(this.eye.y, groundHeight(this.eye.x, this.eye.z) + 1.1)

    const aheadZ = sim.z - 15
    const aheadX = lerp(sim.x, trackCenter(aheadZ), 0.3)
    this.look.set(
      lerp(lerp(this.focusX, aheadX, 0.6), this.focusX, front),
      lerp(this.focusY - 2.7, this.focusY + (sim.over ? 4 : 2.6), front),
      lerp(aheadZ, sim.z + 5, front),
    )
    const rattle = this.shake * 0.28 + danger * danger * 0.1
    const t = this.time * 38
    camera.position.set(this.eye.x + Math.sin(t) * rattle, this.eye.y + Math.sin(t * 1.3 + 1) * rattle, this.eye.z)
    camera.lookAt(this.look)
    camera.rotateZ(-sim.steer * 0.035 * (1 - front))
    const speed = clamp((sim.speed - avalancheSpeed(0)) / 25, 0, 1)
    this.setFov(damp(camera.fov, (portrait ? 74 : 60) + speed * 9 + (sim.boosting ? 8 : 0), 5, dt))
  }

  private setFov(fov: number) {
    if (Math.abs(this.camera.fov - fov) < 0.01) return
    this.camera.fov = fov
    this.camera.updateProjectionMatrix()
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
    this.camera.aspect = innerWidth / Math.max(1, innerHeight)
    this.camera.updateProjectionMatrix()
  }
}
