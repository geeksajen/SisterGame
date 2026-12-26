import { BOARDS } from './carve'
import type { Hint } from './freeride'
import { MISS_PENALTY, SKID, type GateRide } from './gate-ride'
import { centreOf, GATE_WIDTH, type Track } from './gates'
import { Rider, type Stage, type Toast } from './rider'
import { GRAVITY, type SimEvent } from './skater'
import { clamp, damp, lerp } from './terrain'
import { nightOf, type Look } from './themes'
import type { GatesView } from './view/gates'

/** 介面需要知道的競速狀態。 */
export interface GateState {
  /** 時速（公里） */
  speed: number
  /** 這一趟到目前為止的最高時速 */
  topSpeed: number
  /** 蹲多低 0..1 */
  tuck: number
  /** 倒數還剩幾拍，0 是已經出發 */
  beats: number
  /** 目前的成績（秒），包含漏門加的時間 */
  time: number
  passed: number
  total: number
  missed: number
  /** 過上一門時比最佳那一趟慢幾秒，負值是比較快；沒有得比時是 null */
  behind: number | null
  hint: Hint
  finished: boolean
  /** 每次重新出發就加一 */
  cut: number
  toasts: Toast[]
}

/** 大迴轉板畫成平常的長度，其他兩塊照真實比例縮放 */
const USUAL = BOARDS.find((b) => b.id === 'gs')!.length
/** 刃壓到底時，雪板立起多少（弧度） */
const TILT = 0.95
/** 鏡頭有多少跟著賽道的方向，其餘跟著自己的方向；偏向賽道，才看得到下一門 */
const STEADY = 0.55
/** 身體離旗子這麼近就會蹭到 */
const TOUCH = 0.85
/** 側滑每秒損失這麼多速度時，雪屑和刮雪聲開到最大 */
const LOUD = 9

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

/** 競速練習的一位玩家：刻滑的姿勢、雪痕、雪屑和鏡頭。規則在 GateRide。 */
export class GateRider extends Rider {
  sim: GateRide
  /** 給聲音用：雪板打滑刮雪的程度 */
  skidding = 0
  private readonly track: Track
  private readonly gates: GatesView
  /** 鏡頭朝向，以及繞到正面多少（0 在背後，π 在正面） */
  private aim = 0
  private orbit = 0
  private focusY = 0
  private slope = 0
  private pitch = 0
  private roll = 0
  private tilt = 0
  private lean = 0
  /** 站在起點選雪板時是 1，角色靠右、鏡頭拉近 */
  private posing = 1
  /** 過終點後站住多久了 */
  private rest = 0

  constructor(stage: Stage, track: Track, gates: GatesView, sim: GateRide) {
    super(stage, (x, z) => track.resort.heightAt(x, z), 0.3, 14000)
    this.track = track
    this.gates = gates
    this.sim = sim
  }

  /** 換一趟新的。posing 代表要站在起點選雪板，否則馬上要倒數。 */
  reset(sim: GateRide, posing: boolean) {
    this.sim = sim
    this.clear()
    this.gates.straighten()
    this.shake = this.orbit = this.rest = this.tilt = this.lean = 0
    this.posing = this.turnAround = posing ? 1 : 0
    this.settle()
  }
  /** 鏡頭直接到位，不從遠處滑過去。 */
  private settle() {
    this.trail.lift()
    this.aim = this.facing()
    this.focusY = this.sim.y
    this.slope = this.slopeAhead()
  }

  /** 鏡頭想看的方向：賽道和自己各占一部分，左右刻滑時畫面才不會一直甩。過終點後固定看著賽道的方向。 */
  private facing() {
    const { sim, track } = this
    if (sim.finished) return track.finish.heading
    const here = track.resort.near(sim.x, sim.z).find((n) => n.run === track.run)
    if (!here) return sim.heading
    const course = centreOf(track.resort, track.run, Math.min(here.along + 14, track.run.length)).heading
    return sim.heading + wrap(course - sim.heading) * STEADY
  }
  private slopeAhead() {
    const { sim: { x, z }, track: { resort } } = this, dx = Math.sin(this.aim), dz = -Math.cos(this.aim)
    return (resort.heightAt(x - dx * 7, z - dz * 7) - resort.heightAt(x + dx * 17, z + dz * 17)) / 24
  }

  snapshot(): Omit<GateState, 'behind' | 'cut'> {
    const { sim, track, toasts } = this
    this.toastsChanged = false
    return {
      speed: Math.round(Math.abs(sim.speed) * 3.6), topSpeed: Math.round(sim.log.fastest.speed * 3.6), tuck: sim.tuck,
      beats: sim.beats, time: sim.total, passed: sim.next, total: track.gates.length, missed: sim.missed,
      hint: sim.hint, finished: sim.finished, toasts,
    }
  }

  protected handle(e: SimEvent) {
    const { sim } = this
    const { audio, spray } = this.stage
    switch (e.type) {
      case 'count':
        if (e.left) audio.tick()
        else audio.go()
        this.toastsChanged = true
        break
      case 'gate':
        this.touch(e.index, e.aside)
        if (e.missed) {
          audio.miss()
          this.toast(`漏門，加 ${MISS_PENALTY} 秒`, 'bad')
        } else audio.gate()
        this.toastsChanged = true
        break
      case 'finish':
        audio.win()
        this.toastsChanged = true
        break
      case 'return':
        this.settle()
        spray.burst(sim.x, sim.y, sim.z, 50, 5, 0)
        this.toast('帶你回賽道', e.lost ? 'bad' : 'good')
        break
      case 'jump': case 'land': case 'crash':
        this.handleMotion(e, sim.heading)
        break
    }
  }

  /** 貼著旗子過去時，旗子會被身體撞彎。 */
  private touch(index: number, aside: number) {
    const { side } = this.track.gates[index]
    for (const outer of [false, true]) {
      if (Math.abs(aside - side * (outer ? 1 : -1) * (GATE_WIDTH / 2)) > TOUCH) continue
      this.gates.brush(index, outer)
      this.stage.audio.brush()
    }
  }

  animate(dt: number, time: number, look: Look) {
    const { sim, track: { resort } } = this
    const ski = sim.heading + sim.slip, gliding = !sim.airborne && sim.crash <= 0
    this.carving = gliding ? clamp(sim.load, 0, 1) * clamp(sim.speed / 9, 0, 1) : 0
    this.skidding = gliding && Math.abs(sim.slip) > SKID * 0.7 ? clamp(sim.scrub / LOUD, 0, 1) : 0
    this.posing = damp(this.posing, sim.waiting ? 1 : 0, 3.2, dt)
    if (sim.finished && sim.speed < 1) this.rest += dt
    const cheering = this.rest > 0

    // 站在起點時半側身面對鏡頭，賽道就在身後
    this.turnAround = damp(this.turnAround, sim.waiting ? 1 : 0, 7, dt)
    const turned = Math.PI * 0.82 * this.turnAround
    this.pitch = damp(this.pitch, Math.atan(resort.gradeAlong(sim.x, sim.z, ski, 1.2)), 16, dt)
    this.roll = damp(this.roll, -Math.atan(resort.gradeAlong(sim.x, sim.z, ski + Math.PI / 2, 1)), 12, dt)
    this.tilt = damp(this.tilt, gliding ? sim.edge * TILT : 0, 18, dt)
    // 身體倒多少，剛好和彎的力道平衡
    this.lean = damp(this.lean, gliding ? Math.atan(sim.bite / GRAVITY) : 0, 13, dt)
    const grip = sim.airborne ? 0.35 : 1, buzz = this.skidding * Math.sin(time * 70) * 0.05
    const pitch = -this.pitch * grip, roll = this.roll * grip
    this.at.set(sim.x, sim.y + 0.06, sim.z)
    this.skier.update({
      position: this.at,
      yaw: -ski + turned + buzz + (sim.waiting ? Math.sin(time * 0.6) * 0.1 : 0),
      // 轉過身時，前後左右的坡度也跟著換邊
      pitch: pitch * Math.cos(turned) - roll * Math.sin(turned), roll: roll * Math.cos(turned) + pitch * Math.sin(turned),
      lean: buzz * 0.5,
      crouch: cheering || sim.waiting ? 0 : clamp(0.34 + sim.tuck * 0.66 + Math.abs(sim.edge) * 0.22 + sim.charge * 0.6 - (sim.airborne ? 0.2 : 0), 0, 1),
      air: cheering ? 1 : sim.airborne ? 0.5 : 0,
      spin: 0, flip: 0,
      tumble: sim.crash > 0 ? 1 - sim.crash / 1.1 : 0,
      speed: sim.waiting ? 3 : Math.abs(sim.speed),
      visible: sim.finished || !(sim.invulnerable > 0 && Math.floor(time * 12) % 2 === 0),
      race: { length: sim.board.length / USUAL, tilt: this.tilt, lean: this.lean, twist: clamp(sim.slip, -1.1, 1.1) * 0.7, tuck: sim.tuck },
    }, time, dt, nightOf(look))

    this.scatter(dt, ski, gliding)
    this.gates.update(dt, nightOf(look))
    this.moveCamera(dt, time)
  }

  /** 雪痕和雪屑。乾淨的刻滑只留兩條細線；打滑時雪痕變寬，雪往彎外噴。 */
  private scatter(dt: number, ski: number, gliding: boolean) {
    const { sim } = this
    const sin = Math.sin(ski), cos = Math.cos(ski)
    if (!gliding || sim.speed < 1.5) this.trail.lift()
    else this.trail.mark(sim.x - sin * 0.4, sim.z + cos * 0.4, 0.045 + Math.min(0.62, Math.abs(Math.sin(sim.slip)) * 1.1))
    if (!gliding || sim.speed < 2) return
    const out = -Math.sign(sim.bite) || 1
    const amount = (this.carving * sim.speed * 1.6 + this.skidding * 260) * dt
    const forwardX = Math.sin(sim.heading) * sim.speed, forwardZ = -Math.cos(sim.heading) * sim.speed
    for (let n = Math.floor(amount + Math.random()); n > 0; n--) {
      const r = Math.random(), along = (Math.random() - 0.62) * 1.7, away = out * (0.25 + r * 0.3)
      const push = out * (1.2 + r * (2.5 + this.skidding * 6)), keep = 0.3 + Math.random() * 0.4
      this.stage.spray.emit(
        sim.x + cos * away + sin * along, sim.y + 0.1 + this.slope * -along, sim.z + sin * away - cos * along,
        cos * push + forwardX * keep, 1 + Math.random() * (1.4 + this.skidding * 3.6), sin * push + forwardZ * keep,
        0.035 + Math.random() * (0.05 + this.skidding * 0.1), 0.35 + Math.random() * 0.45,
      )
    }
  }

  private moveCamera(dt: number, time: number) {
    const { sim, camera, track: { resort } } = this
    const wide = camera.aspect >= 1
    const back = sim.finished && this.rest > 0 ? Math.PI * 0.86 : this.held.has('look') ? Math.PI * 0.94 : 0
    this.orbit = damp(this.orbit, back, sim.finished ? 2.6 : 10, dt)
    if (sim.crash <= 0) this.aim += wrap(this.facing() - this.aim) * (1 - Math.exp(-4.5 * dt))
    this.slope = damp(this.slope, this.slopeAhead(), 3.2, dt)
    this.focusY = damp(this.focusY, lerp(resort.heightAt(sim.x, sim.z), sim.y, 0.6), 16, dt)
    this.shake = damp(this.shake, 0, 5, dt)

    const front = (1 - Math.cos(this.orbit)) / 2, pose = this.posing
    // 選雪板和看成績時，左邊有面板，角色移到右邊
    const shift = wide ? Math.max(pose, clamp(this.rest * 1.2, 0, 1)) * 1.35 * Math.min(1.5, camera.aspect / 1.6) : 0
    const yaw = this.aim + this.orbit
    const dx = Math.sin(yaw), dz = -Math.cos(yaw), rx = -dz, rz = dx
    const rush = clamp((sim.speed - 12) / 20, 0, 1)
    const distance = lerp(lerp(6.6 + rush * 1.2, 6.2, front), 5.4, pose)
    const rise = lerp(this.slope * distance + lerp(2.7, 1.5, pose), -this.slope * distance + 1.7, front)
    this.eye.set(sim.x - dx * distance - rx * shift, this.focusY + rise, sim.z - dz * distance - rz * shift)
    this.eye.y = Math.max(this.eye.y, resort.heightAt(this.eye.x, this.eye.z) + 1)
    const reach = lerp(lerp(15, 1, front), 7, pose)
    this.look.set(sim.x + dx * reach - rx * shift, this.focusY + lerp(lerp(1.5, 1.35, pose) - this.slope * reach, 1.4, front), sim.z + dz * reach - rz * shift)

    const rattle = this.shake * 0.28 + this.skidding * 0.035 + rush * rush * 0.012, t = time * 38
    camera.position.set(this.eye.x + Math.sin(t) * rattle, this.eye.y + Math.sin(t * 1.3 + 1) * rattle, this.eye.z)
    camera.lookAt(this.look)
    camera.rotateZ(-this.lean * 0.13 * (1 - front))
    const usual = wide ? lerp(60 + rush * 13 + sim.tuck * 4, 52, Math.max(pose, front)) : 74
    this.setFov(damp(camera.fov, usual, 5, dt))
  }
}
