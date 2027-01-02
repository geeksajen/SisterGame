import { BROADSIDE } from './carve'
import { SKID, type CarveRide } from './carve-ride'
import type { Stage } from './rider'
import { GRAVITY } from './skater'
import { clamp, damp, lerp } from './terrain'
import type { SkiTrail } from './view/effects'
import { USUAL_LENGTH, type RacePose } from './view/skier'

/** 刃壓到底時，雪板立起多少（弧度） */
const TILT = 0.95
/** 側滑每秒損失這麼多速度時，雪屑和刮雪聲開到最大 */
const LOUD = 9
/** 單板橫過來煞車時，後刃立起多少、人往後坐多少 */
const DIG = 0.5
const SIT_BACK = 0.36
/** 快滑倒時，身體左右晃多大（弧度）、多快 */
const SWAY = 0.34
const SWAY_SPEED = 17

/** 刻滑時的樣子：立刃、身體倒向彎內、雪痕、雪屑和刮雪的程度。競速練習和雪場的競速共用。 */
export class CarveLook {
  /** 給聲音用：壓著刃刻滑，以及打滑刮雪的程度 0..1 */
  carving = 0
  skidding = 0
  /** 身體往彎內倒多少（弧度），往右為正 */
  lean = 0
  /** 打滑時整個人微微抖動 */
  buzz = 0
  /** 快滑倒時身體左右晃，愈危險晃得愈大 */
  private sway = 0
  private tilt = 0

  reset() { this.carving = this.skidding = this.lean = this.buzz = this.sway = this.tilt = 0 }

  /** 和現在彎的力道剛好平衡時，身體該倒多少；還沒有慢半拍 */
  aim = 0

  update(dt: number, time: number, sim: CarveRide) {
    const gliding = !sim.airborne && sim.crash <= 0
    this.carving = gliding ? clamp(sim.load, 0, 1) * clamp(sim.speed / 9, 0, 1) : 0
    this.skidding = gliding && (Math.abs(sim.slip) > SKID * 0.7 || sim.sweep > 0.2) ? clamp(sim.scrub / LOUD + sim.wobble * 0.8, 0, 1) : 0
    const across = -sim.facing * sim.sweep
    this.tilt = damp(this.tilt, gliding ? sim.edge * TILT - across * DIG : 0, 18, dt)
    // 身體倒多少，剛好和彎的力道平衡
    this.aim = gliding ? Math.atan(sim.bite / GRAVITY) - across * SIT_BACK : 0
    this.lean = damp(this.lean, this.aim, 13, dt)
    this.buzz = this.skidding * Math.sin(time * 70) * 0.05
    this.sway = sim.wobble * Math.sin(time * SWAY_SPEED) * SWAY
  }

  pose({ board, slip, tuck }: CarveRide): RacePose {
    return { length: board.length / USUAL_LENGTH, tilt: this.tilt, lean: this.lean + this.sway, twist: clamp(slip, -1.1, 1.1) * 0.7 - this.sway * 0.8, tuck }
  }
  /** 蹲多低；放鬆站著時是 0.34。 */
  crouch(sim: CarveRide) {
    return clamp(0.34 + sim.tuck * 0.66 + Math.abs(sim.edge) * 0.22 + sim.charge * 0.6 - (sim.airborne ? 0.2 : 0), 0, 1)
  }

  /** 乾淨的刻滑只留兩條細線（單板是一條）；打滑時雪痕變寬，雪往彎外噴。slope 是鏡頭方向的坡度。 */
  scatter(dt: number, sim: CarveRide, { spray }: Stage, trail: SkiTrail, slope: number) {
    const ski = sim.pointing, sin = Math.sin(ski), cos = Math.cos(ski), gliding = !sim.airborne && sim.crash <= 0
    const wide = Math.abs(Math.sin(sim.slip)) * 1.1
    if (!gliding || sim.speed < 1.5) trail.lift()
    else if (sim.toe) {
      // 刃壓愈深痕跡愈細，而且偏向壓著的那一邊；橫過來煞車時和板子一樣寬
      const half = lerp(0.13, 0.04, Math.abs(sim.edge)) + Math.min(0.55, wide * 0.6 + sim.sweep * Math.sin(sim.sweep * BROADSIDE) * 0.6), aside = sim.edge * 0.16
      trail.mark(sim.x - Math.sin(sim.heading) * 0.4 + cos * aside, sim.z + Math.cos(sim.heading) * 0.4 + sin * aside, half, half)
    } else trail.mark(sim.x - sin * 0.4, sim.z + cos * 0.4, 0.045 + Math.min(0.62, wide))
    if (!gliding || sim.speed < 2) return
    // 單板煞車時，雪從靠山下的那一側噴出去
    const out = sim.sweep > 0.2 ? -sim.facing : -Math.sign(sim.bite) || 1
    const amount = (this.carving * sim.speed * 1.6 + this.skidding * 260) * dt
    const forwardX = Math.sin(sim.heading) * sim.speed, forwardZ = -Math.cos(sim.heading) * sim.speed
    for (let n = Math.floor(amount + Math.random()); n > 0; n--) {
      const r = Math.random(), along = (Math.random() - 0.62) * 1.7, away = out * (0.25 + r * 0.3)
      const push = out * (1.2 + r * (2.5 + this.skidding * 6)), keep = 0.3 + Math.random() * 0.4
      spray.emit(
        sim.x + cos * away + sin * along, sim.y + 0.1 + slope * -along, sim.z + sin * away - cos * along,
        cos * push + forwardX * keep, 1 + Math.random() * (1.4 + this.skidding * 3.6), sin * push + forwardZ * keep,
        0.035 + Math.random() * (0.05 + this.skidding * 0.1), 0.35 + Math.random() * 0.45,
      )
    }
  }
}
