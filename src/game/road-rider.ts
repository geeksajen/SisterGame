import * as THREE from 'three'
import { Body, ROAD } from './body'
import { Rider, type Stage, type Toast } from './rider'
import { Sim } from './sim'
import type { SimEvent } from './skater'
import { clamp, damp, groundHeight, lerp, slopePitch, trackCenter } from './terrain'
import { nightOf, themeAt } from './themes'
import { ClosetView } from './view/closet'
import { FlyingParcels } from './view/effects'
import { fitPit, roughPit, type Pit } from './view/pit'
import { WorldView } from './view/world'
import { say } from '../text'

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

/** 出發前站在哪裡給人看：road 是雪崩山路的入口，closet 是更衣室。 */
export type Scene = 'road' | 'closet' | 'profile'
/** 拱門的名牌、顏色和位置（更衣室是木屋，沒有拱門，用牆後面的一個點決定鏡頭）；half 是柱子離中央多遠，出發時鏡頭繞到背後才不會撞上；鏡頭離人多遠、多高（負的 back 是在人的下坡，回頭看得到雪崩），看向哪裡。aside 是直拿時人往右站多少，左邊放小卡片；turn 是人要轉多少才面對鏡頭。 */
const SCENES = {
  road: { name: say.common.road, small: say.signs.road, color: '#e8402f', arch: 5, half: 7, back: -10.5, rise: 1.8, reach: 9, look: 4.4, aside: 0, turn: Math.PI * -0.14 },
  closet: { name: say.common.closet, small: say.signs.closet, color: '#1f6fd6', arch: -12, half: 4.6, back: 6.2, rise: 2.3, reach: 9, look: 0.9, aside: -0.3, turn: Math.PI * 0.86 },
  profile: { name: say.common.me, small: say.signs.profile, color: '#1f6fd6', arch: -7.5, half: 4.6, back: 6, rise: 3.7, reach: 9, look: -1.6, aside: -0.95, turn: Math.PI * 0.86 },
}
const SCENE_FOV = 66
/** 滑出賽道多遠，雪就完全是鬆的（公尺） */
const DEEP = 5
/** 鏡頭看到的坡度 */
const SLOPE = 0.3
/** 在入口時，雪崩畫得比規則裡近幾公尺，才看得出就在背後 */
const LOOM = 27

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

  /** 身體的重量、速度感和腳下的雪 */
  readonly body: Body
  private readonly parcels: FlyingParcels
  private themeId = ''
  /** 鏡頭：0 在背後，π 在正面 */
  private orbit = 0
  /** 出發前的畫面；posing 是還有幾成，出發後慢慢變成 0 */
  private scene: Scene = 'road'
  private posing = 0
  /** 雪崩要畫得比規則裡近幾公尺；出發後鏡頭轉開時退回真正的位置 */
  looming = 0
  private sign = new THREE.Vector3()
  private readonly pitCamera = new THREE.PerspectiveCamera(SCENE_FOV)
  pit: Pit | null = null
  /** 在更衣室時，四周的木屋 */
  room: ClosetView | null = null
  /** 在更衣室被轉了多少，慢慢轉到 turning */
  private turning = 0
  private turned = 0
  private focusX = 0
  private focusY = 0

  constructor(stage: Stage) {
    super(stage, groundHeight, 0.1, 1000)
    this.world = new WorldView(stage.scene, stage.materials)
    // 雪粒跟著自己那份賽道，兩人比賽時才不會畫到對方的畫面
    this.body = new Body(stage, this.world.stage, ROAD)
    this.parcels = new FlyingParcels(stage.scene)
    this.skier.delivering = true
  }

  /** 站上新賽道的起點。 */
  reset(sim: Sim) {
    this.sim = sim
    this.leaveRoom()
    this.world.reset(sim.course, sim.goal)
    this.clear()
    this.themeId = themeAt(0).current.id
    this.focusX = sim.x
    this.focusY = sim.y
    this.shake = 0
    this.turnAround = 1
    this.posing = this.looming = 0
  }
  /** 站在起點的拱門前面，當入口或更衣室的背景。 */
  pose(scene: Scene, center: number) {
    const { name, small, color, arch, half } = SCENES[scene]
    this.scene = scene
    this.posing = 1
    this.looming = scene === 'road' ? LOOM : 0
    this.turnAround = 1
    const z = this.sim.z + arch
    if (scene === 'closet') {
      this.room = new ClosetView(this.stage.scene, this.stage.materials, center, this.sim.y, this.sim.z)
      this.skier.delivering = false
      this.turning = this.turned = 0
      this.sign = new THREE.Vector3(center, this.sim.y + 4.5, z)
    } else this.sign = this.world.raise(name, small, color, center, z, half)
  }
  private leaveRoom() {
    this.room?.dispose()
    this.room = null
    this.skier.delivering = true
  }
  /** 在更衣室轉身，看得到背後。 */
  turn(by: number) { this.turning += by }
  /** 畫面空出 pit 這塊地方。回傳拱門到第幾個像素，下面才放東西。 */
  frame(pit: Pit, center: number) {
    this.pit = pit
    return this.pitShape(center).arch
  }
  private pitShape(center: number) {
    const { sim, pitCamera: view } = this, { back, rise, reach, look, aside: shift } = SCENES[this.scene]
    const way = Math.sign(back), aside = innerWidth < innerHeight ? shift : 0
    view.position.set(center + aside, sim.y + rise, sim.z + back)
    view.lookAt(center + aside, sim.y + look, sim.z - way * reach)
    return fitPit(view, this.sign, { x: center, y: sim.y, z: sim.z - (way < 0 ? 0.9 : 0) }, this.pit ?? roughPit())
  }
  /** 站在起點時換成拱門的鏡頭，出發後再慢慢回到平常的。 */
  private standIn(center: number) {
    const { camera, pitCamera, posing } = this
    if (posing < 0.001) {
      if (camera.view?.enabled) camera.clearViewOffset()
      return
    }
    const { scale, x, y } = this.pitShape(center), size = lerp(1, scale, posing)
    camera.position.lerp(pitCamera.position, posing)
    camera.quaternion.slerp(pitCamera.quaternion, posing)
    camera.fov = lerp(camera.fov, SCENE_FOV, posing)
    camera.setViewOffset(innerWidth * size, innerHeight * size, x * posing, y * posing, innerWidth, innerHeight)
  }
  /** 這一局不上場。 */
  bench() {
    this.leaveRoom()
    this.world.clear()
    this.world.visible = this.skier.root.visible = false
    this.clear()
  }
  protected clear() {
    super.clear()
    this.body.still()
    this.body.surface()
    this.parcels.clear()
    this.cheering = false
  }
  /** 出發時鏡頭在正面。分割畫面時鏡頭的形狀不一樣，直接換過去。 */
  startFromFront(split: boolean) {
    this.orbit = Math.PI
    if (split) this.posing = 0
  }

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
        this.toast(racing ? say.toasts.deliveredBoost : say.toasts.delivered, 'good', e.points)
        break
      }
      case 'miss':
        audio.miss()
        this.toast(racing ? say.toasts.undelivered : say.toasts.comboLost, 'bad')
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
        this.toast(say.toasts.nearMiss, 'good', e.points)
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
    const { body } = this, scrape = Math.max(body.scrape(sim), body.halting(sim))
    this.carving = sim.airborne || sim.crash > 0 || sim.over ? 0 : Math.max(Math.abs(sim.heading) / 0.92 + (sim.braking ? 0.7 : 0), scrape * 1.6)
    this.skidding = scrape

    // 角色
    this.turnAround = damp(this.turnAround, active ? 0 : 1, 7, dt)
    if (active) this.posing = damp(this.posing, 0, 5, dt)
    const { room } = this, pitch = room ? 0 : slopePitch(sim.x, sim.z), night = nightOf(themeAt(sim.distance))
    if (room) {
      this.turned = damp(this.turned, this.turning, 12, dt)
      room.update(time, dt, night, innerWidth < innerHeight)
    }
    const facing = this.turnBy(SCENES[this.scene].turn, this.turnAround), swing = this.swing(dt, 0) + body.halt(sim)
    const buried = sim.buried > 0 || (sim.over && sim.gap < -5)
    const riding = active && !m.waiting && !this.cheering && !buried && !sim.over && !sim.coasting
    // 滑到賽道外就是沒壓過的深雪
    const loose = sim.airborne || !riding ? 0 : clamp(sim.deep / DEEP, 0, 1)
    if (riding) {
      body.float(dt, sim, loose, sim.steer)
      body.press(sim, loose)
    } else {
      body.surface()
      body.underfoot = null
    }
    body.stoke(dt, sim, riding, SLOPE)
    const w = body.weigh(dt, sim, null, !riding)
    this.at.set(sim.x, sim.y + 0.06 - body.sunk, sim.z)
    this.skier.update({
      position: this.at,
      yaw: -sim.heading * 1.15 - sim.slant - swing - (w ? sim.steer * 0.08 : 0) + facing + this.turned * this.turnAround + (active ? 0 : Math.sin(time * 0.6) * 0.12),
      pitch: -pitch * Math.cos(facing - swing) * (sim.airborne ? 0.35 : 1), roll: sim.toe ? -pitch * Math.sin(facing - swing) * (sim.airborne ? 0.35 : 1) : 0,
      lean: w ? w.lean : -sim.steer * (sim.airborne ? 0.12 : 0.34) * (sim.crash > 0 ? 0 : 1) + (sim.braking ? Math.sin(time * 40) * 0.02 : 0),
      crouch: w ? w.crouch : active && !this.cheering ? clamp(0.42 + sim.charge * 0.6 + (sim.boosting ? 0.65 : 0) + Math.abs(sim.steer) * 0.25 - (sim.airborne ? 0.3 : 0), 0, 1) : 0,
      air: sim.airborne || this.cheering ? 1 : 0,
      spin: sim.spin, flip: sim.flip,
      tumble: sim.crash > 0 ? 1 - sim.crash / 1.2 : 0,
      speed: active && !m.waiting ? sim.speed : 3,
      visible: !buried && !(sim.invulnerable > 0 && !sim.coasting && Math.floor(time * 12) % 2 === 0), board: this.stand(sim.slant + swing, this.turnAround),
      style: w ? body.gesture(sim) : undefined, firm: !!w && !sim.airborne, race: w?.race,
    }, time, dt, night)

    // 雪痕與雪花
    if (active && !m.waiting && !sim.over && !buried) {
      if (sim.airborne || sim.crash > 0) this.trail.lift()
      else if (sim.toe) this.trail.mark(sim.x, sim.z + 0.4, body.groove, body.groove)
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
    if (active) this.looming = Math.min(this.looming, (LOOM * (1 - Math.cos(this.orbit))) / 2)
    this.moveCamera(dt, m)
    this.standIn(active ? sim.x : m.center)
    this.seesAvalanche = active ? this.orbit > 0.25 || sim.gap < 32 : this.scene === 'road'

    const theme = themeAt(sim.distance)
    const now = theme.blend > 0.5 ? theme.next : theme.current
    if (now.id !== this.themeId) {
      this.themeId = now.id
      if (active && !sim.over && !sim.coasting) this.toast(now.name, 'place')
    }
  }

  private moveCamera(dt: number, m: Moment) {
    const { sim, camera } = this
    const portrait = camera.aspect < 1, { body } = this
    if (!m.active) {
      // 還沒出發，鏡頭由 standIn 決定
      this.focusX = sim.x
      this.focusY = sim.y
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
    // 雪崩貼得很近時鏡頭本來就在身後，不再往前靠
    const keep = clamp((distance - 4.6) / 3, 0, 1) * (1 - front)
    body.follow(dt, sim, this.eye, this.look, { dx: -Math.sin(this.orbit), dz: -Math.cos(this.orbit) }, SLOPE, {
      moving: !m.waiting && !sim.over && !sim.coasting && sim.buried <= 0, close: keep, high: keep, front, floor: groundHeight,
    })
    const rattle = this.shake * 0.28 + this.skidding * 0.035 + this.danger * this.danger * 0.1
    const t = m.time * 38
    camera.position.set(this.eye.x + Math.sin(t) * rattle, this.eye.y + Math.sin(t * 1.3 + 1) * rattle, this.eye.z)
    camera.lookAt(this.look)
    camera.rotateZ(-sim.steer * 0.035 * (1 - front))
    this.setFov(damp(camera.fov, (portrait ? 74 : 60) + body.wider + (sim.boosting ? 8 : 0), 5, dt))
  }
}
