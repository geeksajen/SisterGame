import { BOARDS } from './carve'
import { SKID, type CarveRide } from './carve-ride'
import type { Stage } from './rider'
import { GRAVITY } from './skater'
import { clamp, damp } from './terrain'
import type { SkiTrail } from './view/effects'
import type { RacePose } from './view/skier'

/** 大迴轉板畫成平常的長度，其他兩塊照真實比例縮放 */
const USUAL = BOARDS.find((b) => b.id === 'gs')!.length
/** 刃壓到底時，雪板立起多少（弧度） */
const TILT = 0.95
/** 側滑每秒損失這麼多速度時，雪屑和刮雪聲開到最大 */
const LOUD = 9

/** 刻滑時的樣子：立刃、身體倒向彎內、雪痕、雪屑和刮雪的程度。競速練習和雪場的競速操控共用。 */
export class CarveLook {
  /** 給聲音用：壓著刃刻滑，以及打滑刮雪的程度 0..1 */
  carving = 0
  skidding = 0
  /** 身體往彎內倒多少（弧度），往右為正 */
  lean = 0
  /** 打滑時整個人微微抖動 */
  buzz = 0
  private tilt = 0

  reset() { this.carving = this.skidding = this.lean = this.buzz = this.tilt = 0 }

  update(dt: number, time: number, sim: CarveRide) {
    const gliding = !sim.airborne && sim.crash <= 0
    this.carving = gliding ? clamp(sim.load, 0, 1) * clamp(sim.speed / 9, 0, 1) : 0
    this.skidding = gliding && Math.abs(sim.slip) > SKID * 0.7 ? clamp(sim.scrub / LOUD, 0, 1) : 0
    this.tilt = damp(this.tilt, gliding ? sim.edge * TILT : 0, 18, dt)
    // 身體倒多少，剛好和彎的力道平衡
    this.lean = damp(this.lean, gliding ? Math.atan(sim.bite / GRAVITY) : 0, 13, dt)
    this.buzz = this.skidding * Math.sin(time * 70) * 0.05
  }

  pose({ board, slip, tuck }: CarveRide): RacePose {
    return { length: board.length / USUAL, tilt: this.tilt, lean: this.lean, twist: clamp(slip, -1.1, 1.1) * 0.7, tuck }
  }
  /** 蹲多低；放鬆站著時是 0.34。 */
  crouch(sim: CarveRide) {
    return clamp(0.34 + sim.tuck * 0.66 + Math.abs(sim.edge) * 0.22 + sim.charge * 0.6 - (sim.airborne ? 0.2 : 0), 0, 1)
  }

  /** 乾淨的刻滑只留兩條細線；打滑時雪痕變寬，雪往彎外噴。slope 是鏡頭方向的坡度。 */
  scatter(dt: number, sim: CarveRide, { spray }: Stage, trail: SkiTrail, slope: number) {
    const ski = sim.heading + sim.slip, sin = Math.sin(ski), cos = Math.cos(ski), gliding = !sim.airborne && sim.crash <= 0
    if (!gliding || sim.speed < 1.5) trail.lift()
    else trail.mark(sim.x - sin * 0.4, sim.z + cos * 0.4, 0.045 + Math.min(0.62, Math.abs(Math.sin(sim.slip)) * 1.1))
    if (!gliding || sim.speed < 2) return
    const out = -Math.sign(sim.bite) || 1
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
