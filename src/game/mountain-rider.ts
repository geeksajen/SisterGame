import type { FreeRide, Hint } from './freeride'
import type { Level, Resort } from './resort'
import { Rider, type Stage, type Toast } from './rider'
import type { SimEvent } from './skater'
import { clamp, damp, lerp } from './terrain'
import { nightOf, type Look } from './themes'

/** 介面需要知道的自由滑狀態。 */
export interface RideState {
  /** 時速（公里） */
  speed: number
  /** 海拔 */
  altitude: number
  run: { name: string; level: Level } | null
  boost: number
  boosting: boolean
  hint: Hint
  elapsed: number
  finished: boolean
  toasts: Toast[]
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

/** 真實雪場裡的一位玩家：可以朝任何方向滑，鏡頭跟在身後轉。 */
export class MountainRider extends Rider {
  sim: FreeRide
  private readonly resort: Resort
  /** 鏡頭朝向，慢慢追上滑行方向 */
  private aim = 0
  /** 0 在背後，π 在正面 */
  private orbit = 0
  private focusY = 0
  /** 鏡頭看到的平均坡度，濾掉小起伏 */
  private slope = 0
  private pitch = 0
  private roll = 0
  /** 停下後鏡頭慢慢繞到正面 */
  private rest = 0

  constructor(stage: Stage, resort: Resort, sim: FreeRide) {
    super(stage, (x, z) => resort.heightAt(x, z), 0.3, 14000)
    this.resort = resort
    this.sim = sim
  }

  reset(sim: FreeRide) {
    this.sim = sim
    this.clear()
    this.shake = this.orbit = this.rest = 0
    this.settle()
  }
  /** 鏡頭直接到位，不從遠處滑過去。 */
  private settle() {
    const { sim } = this
    this.trail.lift()
    this.aim = sim.heading
    this.focusY = sim.y
    this.slope = this.slopeAhead()
  }
  hide() {
    this.clear()
    this.skier.root.visible = false
  }

  /** 鏡頭方向前後一段距離的平均坡度。 */
  private slopeAhead() {
    const { x, z } = this.sim
    const dx = Math.sin(this.aim), dz = -Math.cos(this.aim)
    return (this.resort.heightAt(x - dx * 7, z - dz * 7) - this.resort.heightAt(x + dx * 17, z + dz * 17)) / 24
  }

  snapshot(): RideState {
    const { sim } = this
    this.toastsChanged = false
    const run = sim.visited.at(-1)
    return {
      speed: Math.round(Math.abs(sim.speed) * 3.6), altitude: Math.round(sim.altitude),
      run: run && sim.clearance < 12 ? { name: run.name, level: run.level } : null,
      boost: sim.boost, boosting: sim.boosting, hint: sim.hint, elapsed: sim.time, finished: sim.finishTime !== null, toasts: this.toasts,
    }
  }

  protected handle(e: SimEvent) {
    const { sim } = this
    const { audio, spray } = this.stage
    switch (e.type) {
      case 'trick':
        audio.trick()
        this.toast(e.name, 'trick')
        break
      case 'near':
        audio.near()
        this.toast('擦身而過', 'good')
        break
      case 'run':
        this.toast(e.run.name, 'place')
        break
      case 'return':
        this.settle()
        spray.burst(sim.x, sim.y, sim.z, 50, 5, 0)
        this.toast(e.lost ? '滑出雪場了，帶你回滑道' : '回到滑道', e.lost ? 'bad' : 'good')
        break
      case 'finish':
        audio.win()
        spray.burst(sim.x, sim.y, sim.z, 70, 6, sim.speed * 0.4, sim.heading)
        this.toastsChanged = true
        break
      default:
        this.handleMotion(e, sim.heading)
    }
  }

  animate(dt: number, time: number, look: Look) {
    const { sim, resort } = this
    const { spray } = this.stage
    const sin = Math.sin(sim.heading), cos = Math.cos(sim.heading)
    this.carving = sim.airborne || sim.crash > 0 ? 0 : Math.abs(sim.steer) * 0.9 + (sim.braking ? 0.7 : 0)
    if (sim.finishTime !== null) this.rest += dt
    const cheering = this.rest > 0.7

    // 角色貼合雪面的前後與左右坡度
    this.pitch = damp(this.pitch, Math.atan(resort.gradeAlong(sim.x, sim.z, sim.heading, 1.2)), 16, dt)
    this.roll = damp(this.roll, -Math.atan(resort.gradeAlong(sim.x, sim.z, sim.heading + Math.PI / 2, 1)), 12, dt)
    const grip = sim.airborne ? 0.35 : 1
    this.at.set(sim.x, sim.y + 0.06, sim.z)
    this.skier.update({
      position: this.at,
      yaw: -sim.heading - sim.steer * 0.16,
      pitch: -this.pitch * grip, roll: this.roll * grip,
      lean: -sim.steer * (sim.airborne ? 0.12 : 0.36) * (sim.crash > 0 ? 0 : 1) + (sim.braking ? Math.sin(time * 40) * 0.02 : 0),
      crouch: cheering ? 0 : clamp(0.42 + sim.charge * 0.6 + (sim.boosting ? 0.65 : 0) + Math.abs(sim.steer) * 0.25 - (sim.airborne ? 0.3 : 0), 0, 1),
      air: sim.airborne || cheering ? 1 : 0,
      spin: sim.spin, flip: sim.flip,
      tumble: sim.crash > 0 ? 1 - sim.crash / 1.1 : 0,
      speed: Math.abs(sim.speed),
      visible: !(sim.invulnerable > 0 && !sim.coasting && Math.floor(time * 12) % 2 === 0),
    }, time, dt, nightOf(look))

    // 雪痕與雪花
    if (sim.airborne || sim.crash > 0 || sim.speed < 0.5) this.trail.lift()
    else this.trail.mark(sim.x - sin * 0.4, sim.z + cos * 0.4)
    const amount = (this.carving * sim.speed * 5 + (sim.boosting ? 90 : 0)) * dt
    for (let n = Math.floor(amount + Math.random()); n > 0; n--) {
      const side = Math.abs(sim.steer) > 0.15 ? -Math.sign(sim.steer) : Math.random() < 0.5 ? -1 : 1
      const r = Math.random(), out = side * (0.25 + r * 0.3), push = side * (1.5 + r * 5), back = 0.5 + r
      const along = sim.speed * (0.35 + Math.random() * 0.3)
      spray.emit(
        sim.x + cos * out - sin * back, sim.y + 0.12 + this.slope * back, sim.z + sin * out + cos * back,
        cos * push + sin * along, 1.5 + Math.random() * 3.4, sin * push - cos * along,
        0.04 + Math.random() * 0.11, 0.45 + Math.random() * 0.4,
      )
    }
    this.moveCamera(dt, time)
  }

  private moveCamera(dt: number, time: number) {
    const { sim, camera, resort } = this
    const front = this.rest > 0.4 || this.held.has('look')
    this.orbit = damp(this.orbit, front ? Math.PI * 0.94 : 0, front && this.rest ? 3 : 10, dt)
    // 摔倒時方向會亂，先停住
    if (sim.crash <= 0) this.aim += wrap(sim.heading - this.aim) * (1 - Math.exp(-3.6 * dt))
    this.slope = damp(this.slope, this.slopeAhead(), 3.2, dt)
    const ground = resort.heightAt(sim.x, sim.z)
    this.focusY = damp(this.focusY, lerp(ground, sim.y, 0.6), 16, dt)
    this.shake = damp(this.shake, 0, 5, dt)

    const facing = (1 - Math.cos(this.orbit)) / 2
    const yaw = this.aim + this.orbit
    const dx = Math.sin(yaw), dz = -Math.cos(yaw)
    const distance = lerp(7.4, 6.2, facing)
    // 在背後時沿著坡面抬高；繞到正面時人在上坡側，鏡頭要放低
    const rise = lerp(this.slope * distance + 2.9, -this.slope * distance + 1.9, facing)
    this.eye.set(sim.x - dx * distance, this.focusY + rise, sim.z - dz * distance)
    this.eye.y = Math.max(this.eye.y, resort.heightAt(this.eye.x, this.eye.z) + 1.2)
    const reach = lerp(15, 1, facing)
    this.look.set(sim.x + dx * reach, this.focusY + lerp(1.7 - this.slope * reach, 1.5, facing), sim.z + dz * reach)

    const rattle = this.shake * 0.28, t = time * 38
    camera.position.set(this.eye.x + Math.sin(t) * rattle, this.eye.y + Math.sin(t * 1.3 + 1) * rattle, this.eye.z)
    camera.lookAt(this.look)
    camera.rotateZ(-sim.steer * 0.04 * (1 - facing))
    const rush = clamp((Math.abs(sim.speed) - 14) / 24, 0, 1)
    this.setFov(damp(camera.fov, (camera.aspect < 1 ? 74 : 60) + rush * 10 + (sim.boosting ? 7 : 0), 5, dt))
  }
}
