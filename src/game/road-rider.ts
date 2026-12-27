import { Rider, type Stage, type Toast } from './rider'
import { avalancheSpeed, Sim } from './sim'
import type { SimEvent } from './skater'
import { clamp, damp, groundHeight, lerp, slopePitch, trackCenter } from './terrain'
import { nightOf, themeAt } from './themes'
import { FlyingParcels } from './view/effects'
import { WorldView } from './view/world'

/** 介面需要知道的單一玩家狀態。 */
export interface PlayerState {
  score: number
  distance: number
  coins: number
  combo: number
  boost: number
  boosting: boolean
  gap: number
  buried: boolean
  finished: boolean
  /** 外套顏色，用來在進度線上辨認玩家 */
  color: string
  toasts: Toast[]
}

/** 這一幀的狀況，由引擎告訴每位玩家的畫面。 */
export interface Moment {
  time: number
  /** 正在滑（包含結算畫面），不是在選單擺姿勢 */
  active: boolean
  /** 開場鏡頭還在正面 */
  intro: boolean
  /** 倒數中，還沒出發 */
  waiting: boolean
  /** 選單鏡頭對準的 x */
  center: number
}

/** 雪崩山路上的一位玩家：賽道、投遞和雪崩。規則在 sim。 */
export class RoadRider extends Rider {
  sim = new Sim(1)
  readonly world: WorldView
  /** 舉手歡呼 */
  cheering = false
  /** 雪崩是否在這位玩家的視野裡 */
  seesAvalanche = false
  /** 給聲音用的危險程度 */
  danger = 0

  private readonly parcels: FlyingParcels
  private themeId = ''
  /** 鏡頭：0 在背後，π 在正面 */
  private orbit = 0
  private focusX = 0
  private focusY = 0

  constructor(stage: Stage) {
    super(stage, groundHeight, 0.1, 1000)
    this.world = new WorldView(stage.scene, stage.materials)
    this.parcels = new FlyingParcels(stage.scene)
  }

  /** 站上新賽道的起點。 */
  reset(sim: Sim) {
    this.sim = sim
    this.world.reset(sim.course, sim.goal)
    this.clear()
    this.themeId = themeAt(0).current.id
    this.focusX = sim.x
    this.focusY = sim.y
    this.shake = 0
    this.turnAround = 1
  }
  /** 這一局不上場。 */
  bench() {
    this.world.clear()
    this.world.visible = this.skier.root.visible = false
    this.clear()
  }
  protected clear() {
    super.clear()
    this.parcels.clear()
    this.cheering = false
  }
  startFromFront() { this.orbit = Math.PI }

  snapshot(): PlayerState {
    const { sim } = this
    this.toastsChanged = false
    return {
      score: sim.score, distance: Math.floor(sim.distance), coins: sim.coins, combo: sim.combo,
      boost: sim.boost, boosting: sim.boosting, gap: Math.max(0, Math.round(sim.gap)),
      buried: sim.buried > 0, finished: sim.finishTime !== null, color: this.color, toasts: this.toasts,
    }
  }

  protected toast(text: string, tone: Toast['tone'], points?: number) {
    // 比賽比的是速度，不顯示分數
    super.toast(text, tone, this.sim.goal === null ? points : undefined)
  }

  burst() { this.stage.spray.burst(this.sim.x, this.sim.y, this.sim.z, 50, 5, 0) }

  protected handle(e: SimEvent) {
    const { sim } = this
    const { audio, spray } = this.stage
    const racing = sim.goal !== null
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
        this.toast(racing ? '送達，加速補充' : '送達', 'good', e.points)
        break
      }
      case 'miss':
        audio.miss()
        this.toast(racing ? '漏送了' : '漏送了，連續中斷', 'bad')
        break
      case 'ramp':
        audio.ramp()
        spray.burst(sim.x, sim.y, sim.z, 20, 3, sim.speed * 0.5)
        break
      case 'trick':
        audio.trick()
        this.toast(e.name, 'trick', e.points)
        break
      case 'near':
        audio.near()
        this.toast('擦身而過', 'good', e.points)
        break
      case 'caught':
        audio.caught()
        this.shake = 1
        this.toastsChanged = true
        break
      case 'recover':
        // 從雪裡爬出來時鏡頭直接到位，不從旁邊滑過去
        if (racing && sim.speed > 10) {
          this.focusX = sim.x
          this.focusY = sim.y
          this.burst()
        }
        break
      case 'finish':
        this.burst()
        this.toastsChanged = true
        break
      default:
        this.handleMotion(e, 0)
    }
  }

  animate(dt: number, m: Moment) {
    const { sim } = this
    const { spray } = this.stage
    const { time, active } = m
    this.danger = active && !sim.coasting ? clamp(1 - sim.gap / 60, 0, 1) : 0
    this.carving = sim.airborne || sim.crash > 0 || sim.over ? 0 : Math.abs(sim.heading) / 0.8 + (sim.braking ? 0.7 : 0)

    // 角色
    this.turnAround = damp(this.turnAround, active ? 0 : 1, 7, dt)
    const pitch = slopePitch(sim.x, sim.z)
    const facing = this.turnBy(Math.PI * 0.86, this.turnAround), swing = this.swing(dt)
    const buried = sim.buried > 0 || (sim.over && sim.gap < -5)
    this.at.set(sim.x, sim.y + 0.06, sim.z)
    this.skier.update({
      position: this.at,
      yaw: -sim.heading * 1.15 - swing + facing + (active ? 0 : Math.sin(time * 0.6) * 0.12),
      pitch: -pitch * Math.cos(facing - swing) * (sim.airborne ? 0.35 : 1), roll: sim.toe ? -pitch * Math.sin(facing - swing) * (sim.airborne ? 0.35 : 1) : 0,
      lean: -sim.steer * (sim.airborne ? 0.12 : 0.34) * (sim.crash > 0 ? 0 : 1) + (sim.braking ? Math.sin(time * 40) * 0.02 : 0),
      crouch: active && !this.cheering ? clamp(0.42 + sim.charge * 0.6 + (sim.boosting ? 0.65 : 0) + Math.abs(sim.steer) * 0.25 - (sim.airborne ? 0.3 : 0), 0, 1) : 0,
      air: sim.airborne || this.cheering ? 1 : 0,
      spin: sim.spin, flip: sim.flip,
      tumble: sim.crash > 0 ? 1 - sim.crash / 1.2 : 0,
      speed: active && !m.waiting ? sim.speed : 3,
      visible: !buried && !(sim.invulnerable > 0 && !sim.coasting && Math.floor(time * 12) % 2 === 0), board: this.stand(swing, this.turnAround),
    }, time, dt, nightOf(themeAt(sim.distance)))

    // 雪痕與雪花
    if (active && !m.waiting && !sim.over && !buried) {
      if (sim.airborne || sim.crash > 0) this.trail.lift()
      else if (sim.toe) this.trail.mark(sim.x, sim.z + 0.4, 0.11, 0.11)
      else this.trail.mark(sim.x, sim.z + 0.4)
      const amount = this.carving * sim.speed * dt * 5 + (sim.boosting ? 90 * dt : 0)
      for (let n = Math.floor(amount + Math.random()); n > 0; n--) {
        const side = Math.abs(sim.heading) > 0.12 ? -Math.sign(sim.heading) : Math.random() < 0.5 ? -1 : 1
        const r = Math.random()
        spray.emit(
          sim.x + side * (0.25 + r * 0.3), sim.y + 0.12, sim.z + 0.5 + r,
          side * (1.5 + r * 5), 1.5 + Math.random() * 3.4, -sim.speed * (0.35 + Math.random() * 0.3),
          0.04 + Math.random() * 0.11, 0.45 + Math.random() * 0.4,
        )
      }
    } else if (buried) this.trail.lift()
    for (const p of this.parcels.update(dt)) spray.burst(p.x, p.y, p.z, 26, 5, 0)

    // 鏡頭
    const lookingBack = active && (sim.over || sim.coasting || m.intro || this.held.has('look'))
    this.orbit = damp(this.orbit, lookingBack ? Math.PI : 0, sim.over ? 14 : sim.time < 3 || sim.coasting ? 4.5 : 12, dt)
    this.moveCamera(dt, m)
    this.seesAvalanche = active && (this.orbit > 0.25 || sim.gap < 32)

    const theme = themeAt(sim.distance)
    const now = theme.blend > 0.5 ? theme.next : theme.current
    if (now.id !== this.themeId) {
      this.themeId = now.id
      if (active && !sim.over && !sim.coasting) this.toast(now.name, 'place')
    }
  }

  private moveCamera(dt: number, m: Moment) {
    const { sim, camera } = this
    const portrait = camera.aspect < 1
    if (!m.active) {
      // 選單：角色站在右側，背景是整片山谷
      const sway = Math.sin(m.time * 0.25) * 0.5
      const x = m.center + (portrait ? 0 : -1.25 * Math.min(1.5, camera.aspect / 1.6))
      camera.position.set(x + sway, sim.y + 2.75, sim.z + 5.6)
      camera.lookAt(x + sway * 0.4, sim.y + (portrait ? 0.6 : 0.95), sim.z - 3)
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
    const rattle = this.shake * 0.28 + this.danger * this.danger * 0.1
    const t = m.time * 38
    camera.position.set(this.eye.x + Math.sin(t) * rattle, this.eye.y + Math.sin(t * 1.3 + 1) * rattle, this.eye.z)
    camera.lookAt(this.look)
    camera.rotateZ(-sim.steer * 0.035 * (1 - front))
    const speed = clamp((sim.speed - avalancheSpeed(0)) / 25, 0, 1)
    this.setFov(damp(camera.fov, (portrait ? 74 : 60) + speed * 9 + (sim.boosting ? 8 : 0), 5, dt))
  }
}
