import * as THREE from 'three'
import type { GameAudio } from './audio'
import type { Body } from './body'
import { braceTo, broadside, type BoardId } from './carve'
import type { Outfit } from './outfits'
import type { Input, SimEvent, Skater } from './skater'
import { clamp, damp, lerp } from './terrain'
import type { Materials } from './view/atmosphere'
import { discard } from './view/discard'
import { SkiTrail, type Ground, type SnowSpray } from './view/effects'
import type { GhostView } from './view/ghost'
import { SkierView, type BoardPose } from './view/skier'
import { mountOf } from './view/snowboard'
import { say } from '../text'

export interface Toast { id: number; text: string; points?: number; badge?: string; tone: 'good' | 'trick' | 'bad' | 'place' }

export type Action = 'left' | 'right' | 'up' | 'down' | 'jump' | 'look'

/** 所有玩家共用的舞台。 */
export interface Stage { scene: THREE.Scene; materials: Materials; spray: SnowSpray; audio: GameAudio; ghost: GhostView; /** 首頁揮手、第一趟帶路的小甯 */ host: GhostView }

const TOAST_LIFE = 1.7
/** 轉過身面對鏡頭時，板頭至少側這麼多（弧度），才看得出是哪一種板 */
const SHOW_BOARD = 1.05
let toastId = 0

/** 一位玩家的角色、鏡頭、按鍵和提示。各場地怎麼滑、鏡頭怎麼跟，由子類別決定。 */
export abstract class Rider {
  abstract sim: Skater
  /** 身體的重量、速度感和腳下的雪 */
  abstract readonly body: Body
  readonly camera: THREE.PerspectiveCamera
  readonly skier = new SkierView()
  readonly held = new Set<Action>()
  /** 極短的輕按可能在兩幀之間就放開，記下來才不會漏掉 */
  jumpTapped = false
  /** 提示有變動，介面需要立刻更新 */
  toastsChanged = false
  /** 給聲音用的刻滑程度，以及競速時雪板打滑刮雪的程度 */
  carving = 0
  skidding = 0
  /** 滑單板時，放鬆的玩法沒有選是哪一塊，畫這一塊 */
  deck: BoardId = 'all'
  /** 放鬆的單板這次煞車往哪一邊橫：1 右、-1 左、0 沒在煞 */
  private braced = 0

  protected readonly stage: Stage
  protected readonly trail: SkiTrail
  protected toasts: Toast[] = []
  /** 每個提示還要顯示幾秒 */
  private readonly toastLeft = new Map<number, number>()
  protected color = ''

  /** 身邊的霧有多濃 0..1，在樹林區裡才有 */
  mist = 0

  protected shake = 0
  /** 1 是在選單轉身面對鏡頭，0 是滑行中 */
  protected turnAround = 1
  protected readonly look = new THREE.Vector3()
  protected readonly eye = new THREE.Vector3()
  protected readonly at = new THREE.Vector3()

  constructor(stage: Stage, ground: Ground, near: number, far: number) {
    this.stage = stage
    this.camera = new THREE.PerspectiveCamera(58, 1, near, far)
    this.trail = new SkiTrail(stage.scene, stage.materials, ground)
    stage.scene.add(this.skier.root)
  }

  protected clear() {
    this.trail.clear()
    this.release()
    this.toasts = []
    this.toastLeft.clear()
  }

  /** 不再使用，從場景移除。 */
  dispose() {
    this.clear()
    discard(this.skier.root, this.stage.materials)
    discard(this.trail.mesh, this.stage.materials)
  }

  wear(outfit: Outfit) {
    this.color = outfit.jacket
    this.body.sparks = outfit.sparks ?? null
    this.skier.wear(outfit)
  }
  release() {
    this.slide = null
    this.held.clear()
    this.jumpTapped = false
  }

  /** 單手滑的手指滑了多遠，介面每次碰到都會更新；沒按著是 null。 */
  slide: Input['slide'] = null

  readInput(): Input {
    const h = this.held
    return {
      steer: (h.has('right') ? 1 : 0) - (h.has('left') ? 1 : 0),
      up: h.has('up'), down: h.has('down'), jump: h.has('jump') || this.jumpTapped, slide: this.slide,
    }
  }

  protected toast(text: string, tone: Toast['tone'], points?: number, badge?: string, life = TOAST_LIFE) {
    const id = ++toastId
    this.toastLeft.set(id, life)
    this.toasts = [...this.toasts.slice(-2), { id, text, tone, points, badge }]
    this.toastsChanged = true
  }
  ageToasts(dt: number) {
    if (!this.toasts.length) return
    for (const t of this.toasts) this.toastLeft.set(t.id, this.toastLeft.get(t.id)! - dt)
    const alive = this.toasts.filter((t) => this.toastLeft.get(t.id)! > 0)
    if (alive.length === this.toasts.length) return
    this.toasts = alive
    this.toastsChanged = true
  }

  /** 處理這一幀發生的所有事件。 */
  handleEvents() {
    for (const e of this.sim.events) this.handle(e)
    this.sim.events = []
  }
  protected abstract handle(e: SimEvent): void

  /** 每種場地都會發生的動作：起跳、落地、摔倒、加速。 */
  protected handleMotion(e: SimEvent, forward: number) {
    const { sim } = this
    const { audio, spray } = this.stage
    switch (e.type) {
      case 'jump':
        audio.jump()
        spray.burst(sim.x, sim.y, sim.z, 14, 3, sim.speed * 0.4, forward)
        break
      case 'land':
        audio.land(e.impact)
        this.shake = Math.max(this.shake, e.impact * 0.35)
        spray.burst(sim.x, sim.y, sim.z, 16 + e.impact * 40, 3 + e.impact * 4, sim.speed * 0.6, forward)
        break
      case 'crash':
        if (e.tree) {
          // 撞到樹只是頓一下，不說話；雪從樹上掉下來由雪場畫
          audio.trunk(e.tree.hard)
          this.shake = Math.max(this.shake, e.tree.hard ? 0.55 : 0.32)
          spray.burst(sim.x, sim.y + 0.3, sim.z, e.tree.hard ? 60 : 26, e.tree.hard ? 5 : 3, sim.speed * 0.6, forward)
          break
        }
        if (e.kind === 'person') {
          const blow = e.blow ?? 'bump'
          audio.bump(blow)
          this.shake = { bump: 0.25, spill: 0.6, blast: 1.3 }[blow]
          if (blow === 'bump') spray.burst(sim.x, sim.y, sim.z, 24, 3, 1, forward)
          else spray.burst(sim.x, sim.y + 0.4, sim.z, blow === 'blast' ? 150 : 70, blow === 'blast' ? 10 : 6, sim.speed * 0.6, forward)
          this.toast(say.toasts[blow], 'bad')
          break
        }
        audio.crash()
        this.shake = e.kind === 'slip' ? 0.6 : 1
        spray.burst(sim.x, sim.y + 0.5, sim.z, 80, 8, 4, forward)
        this.toast(e.kind === 'landing' ? say.toasts.landing : e.kind === 'slip' ? say.toasts.slip : say.toasts.crash, 'bad')
        break
      case 'boost':
        audio.boost()
        break
      case 'settled':
        if (e.heavy) this.shake = Math.max(this.shake, 0.35 + e.heavy * 0.35)
        this.body.react(e, sim)
        break
      case 'flow':
        this.body.react(e, sim)
        break
    }
  }

  /** 剛撞到樹時身體的樣子：頓一下是往前縮起來、偏向滑開的那一邊；撞得重是坐進雪裡，最後才站起來。 */
  protected flinch({ struck, crash, down }: { struck: { side: number; hard: boolean } | null; crash: number; down: number }) {
    if (!struck || crash <= 0) return null
    const k = Math.sin(clamp(1 - crash / down, 0, 1) * Math.PI)
    return { sit: struck.hard && crash > 0.22 ? 1 : 0, crouch: 0.6 + k * 0.25, lean: -struck.side * k * (struck.hard ? 0.12 : 0.24), fall: { turn: struck.hard ? 0 : k * 0.14, flat: 0, bare: false } }
  }

  /** 放鬆的單板煞車時，把板子橫過來：往哪邊轉就往哪邊橫，直直滑時用後刃。downhill 是山下的方向。回傳板頭比前進方向往右偏多少。 */
  protected swing(dt: number, downhill: number) {
    const { body, sim: { toe, braking, steer, heading } } = this
    this.braced = toe && braking ? braceTo(steer, this.braced, toe) : 0
    body.broad = damp(body.broad, broadside(this.braced, heading - downhill), this.braced ? 9 : 7, dt)
    return body.broad
  }
  /** 滑單板的站姿；滑雙板時沒有。away 是板頭比前進方向往右偏多少，posing 是轉過身面對鏡頭的程度 0..1。 */
  protected stand(away: number, posing: number, id = this.deck, toe = this.sim.toe): BoardPose | undefined {
    const { switched } = this.sim
    return toe ? { id, toe, switched, look: lerp(away, -toe * Math.max(SHOW_BOARD, mountOf(id).facing), posing) } : undefined
  }
  /** 轉身面對鏡頭 angle 這麼多，轉到 posing 這個程度；單板要再多轉一點，面對鏡頭的才會是身體，不是板頭。 */
  protected turnBy(angle: number, posing: number, id = this.deck, toe = this.sim.toe) {
    const all = toe ? angle + toe * Math.max(SHOW_BOARD, mountOf(id).facing) : angle
    // 走比較近的那一邊轉回來
    return (all > Math.PI ? all - Math.PI * 2 : all) * posing
  }

  protected setFov(fov: number) {
    if (Math.abs(this.camera.fov - fov) < 0.01) return
    this.camera.fov = fov
    this.camera.updateProjectionMatrix()
  }
  setAspect(aspect: number) {
    if (this.camera.aspect === aspect) return
    this.camera.aspect = aspect
    this.camera.updateProjectionMatrix()
  }
}
