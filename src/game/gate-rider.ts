import * as THREE from 'three'
import { CarveLook } from './carve-look'
import type { Hint } from './freeride'
import type { GateRide } from './gate-ride'
import { centreOf, GATE_WIDTH, MISS_PENALTY, type Track } from './gates'
import { Rider, type Stage, type Toast } from './rider'
import type { SimEvent } from './skater'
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
  /** 過上一門時比最佳那一趟（或正在挑戰的朋友）慢幾秒，負值是比較快；沒有得比時是 null */
  behind: number | null
  hint: Hint
  finished: boolean
  /** 每次重新出發就加一 */
  cut: number
  toasts: Toast[]
}

/** 鏡頭有多少跟著賽道的方向，其餘跟著自己的方向；偏向賽道，才看得到下一門 */
const STEADY = 0.55
/** 選雪板時的鏡頭：在人後面多遠、多高，看向前方多遠、多低的地方，以及視角；直拿時人站在右邊一點，左邊放賽道 */
const PIT = { back: 7, rise: 2.8, reach: 9, drop: -1.3, aside: -0.7, fov: 66 }
/** 起點名牌一半的寬和高（公尺），橫樑比它再低一點 */
const SIGN = { half: 2.3, above: 1.05, below: 1.05 }
/** 身體離旗子這麼近就會蹭到 */
const TOUCH = 0.85

/** 選雪板的畫面裡，沒有被按鈕和雪板架蓋住的地方（像素）。名牌靠上緣，人站在下緣；widest 是名牌最寬多少。 */
export interface Pit { top: number; bottom: number; left: number; right: number; widest: number }

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

/** 競速練習的一位玩家：鏡頭、旗門和提示。刻滑的樣子在 CarveLook，規則在 GateRide。 */
export class GateRider extends Rider {
  sim: GateRide
  private readonly track: Track
  private readonly gates: GatesView
  /** 鏡頭朝向，以及繞到正面多少（0 在背後，π 在正面） */
  private aim = 0
  private orbit = 0
  private focusY = 0
  private slope = 0
  private pitch = 0
  private roll = 0
  /** 滑行時的視角 */
  private usual = 0
  private readonly style = new CarveLook()
  /** 站在起點選雪板時是 1，鏡頭讓名牌和人剛好放進 pit */
  private posing = 1
  pit: Pit | null = null
  private readonly pitCamera = new THREE.PerspectiveCamera(PIT.fov)
  private readonly spot = new THREE.Vector3()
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
    this.shake = this.orbit = this.rest = 0
    this.style.reset()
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
    const slipped = sim.crash > 0 && sim.fell === 'slip'
    const { style } = this, ski = sim.pointing, { id } = sim.board
    style.update(dt, time, sim)
    this.carving = style.carving
    this.skidding = style.skidding
    this.posing = damp(this.posing, sim.waiting ? 1 : 0, 3.2, dt)
    if (sim.finished && sim.speed < 1) this.rest += dt
    const cheering = this.rest > 0

    // 站在起點時半側身面對鏡頭，賽道就在身後
    this.turnAround = damp(this.turnAround, sim.waiting ? 1 : 0, 7, dt)
    const turned = this.turnBy(Math.PI * 0.82, this.turnAround, id)
    this.pitch = damp(this.pitch, Math.atan(resort.gradeAlong(sim.x, sim.z, ski, 1.2)), 16, dt)
    this.roll = damp(this.roll, -Math.atan(resort.gradeAlong(sim.x, sim.z, ski + Math.PI / 2, 1)), 12, dt)
    const grip = sim.airborne ? 0.35 : 1, { buzz } = style
    const pitch = -this.pitch * grip, roll = this.roll * grip
    this.at.set(sim.x, sim.y + 0.06, sim.z)
    this.skier.update({
      position: this.at,
      yaw: -ski + turned + buzz + (sim.waiting ? Math.sin(time * 0.6) * 0.1 : 0),
      // 轉過身時，前後左右的坡度也跟著換邊
      pitch: pitch * Math.cos(turned) - roll * Math.sin(turned), roll: roll * Math.cos(turned) + pitch * Math.sin(turned),
      lean: buzz * 0.5,
      crouch: cheering || sim.waiting ? 0 : style.crouch(sim),
      air: cheering ? 1 : sim.airborne ? 0.5 : 0,
      spin: 0, flip: 0,
      // 滑倒是坐在雪上滑出去再站起來，撞到東西才會翻滾
      tumble: sim.crash > 0 && !slipped ? 1 - sim.crash / 1.1 : 0,
      sit: slipped && sim.crash > 0.25 ? 1 : 0,
      speed: sim.waiting ? 3 : Math.abs(sim.speed),
      visible: sim.finished || !(sim.invulnerable > 0 && Math.floor(time * 12) % 2 === 0),
      race: style.pose(sim), board: this.stand(ski - sim.heading, this.turnAround, id),
    }, time, dt, nightOf(look))

    style.scatter(dt, sim, this.stage, this.trail, this.slope)
    if (slipped) this.stage.spray.burst(sim.x, sim.y + 0.1, sim.z, Math.floor(sim.speed * 12 * dt + Math.random()), 3, sim.speed * 0.5, sim.heading)
    this.gates.update(dt, nightOf(look))
    this.moveCamera(dt, time)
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

    const front = (1 - Math.cos(this.orbit)) / 2
    // 看成績時，左邊有面板，角色移到右邊
    const shift = wide ? clamp(this.rest * 1.2, 0, 1) * 1.35 * Math.min(1.5, camera.aspect / 1.6) : 0
    const yaw = this.aim + this.orbit
    const dx = Math.sin(yaw), dz = -Math.cos(yaw), rx = -dz, rz = dx
    const rush = clamp((sim.speed - 12) / 20, 0, 1)
    const distance = lerp(6.6 + rush * 1.2, 6.2, front)
    const rise = lerp(this.slope * distance + 2.7, -this.slope * distance + 1.7, front)
    this.eye.set(sim.x - dx * distance - rx * shift, this.focusY + rise, sim.z - dz * distance - rz * shift)
    this.eye.y = Math.max(this.eye.y, resort.heightAt(this.eye.x, this.eye.z) + 1)
    const reach = lerp(15, 1, front)
    this.look.set(sim.x + dx * reach - rx * shift, this.focusY + lerp(1.5 - this.slope * reach, 1.4, front), sim.z + dz * reach - rz * shift)

    const rattle = this.shake * 0.28 + this.skidding * 0.035 + rush * rush * 0.012, t = time * 38
    camera.position.set(this.eye.x + Math.sin(t) * rattle, this.eye.y + Math.sin(t * 1.3 + 1) * rattle, this.eye.z)
    camera.lookAt(this.look)
    camera.rotateZ(-this.style.lean * 0.13 * (1 - front))
    const usual = wide ? lerp(60 + rush * 13 + sim.tuck * 4, 52, front) : 74
    this.usual = this.usual ? damp(this.usual, usual, 5, dt) : usual
    this.setFov(this.usual)
    this.standIn()
  }

  /** 選雪板時的鏡頭。shape 是畫面要放大幾倍、左上角從哪裡開始，名牌和人才會剛好在空出來的地方。 */
  private pitShape() {
    const { sim, pitCamera: view, spot, gates: { sign } } = this
    const { top, bottom, left, right, widest } = this.pit ?? { top: 0, bottom: innerHeight * 0.6, left: 0, right: innerWidth, widest: innerWidth * 0.7 }
    const dx = Math.sin(this.aim), dz = -Math.cos(this.aim), aside = innerWidth < innerHeight ? PIT.aside : 0
    view.position.set(sim.x - dx * PIT.back - dz * aside, sim.y + PIT.rise, sim.z - dz * PIT.back + dx * aside)
    view.lookAt(sim.x + dx * PIT.reach - dz * aside, sim.y + PIT.drop, sim.z + dz * PIT.reach + dx * aside)
    view.updateMatrixWorld()
    const pixel = innerHeight / 2 / Math.tan(THREE.MathUtils.degToRad(PIT.fov / 2))
    /** 沒有放大時，離畫面正中央多少像素 */
    const seen = (x: number, y: number, z: number) => {
      spot.set(x, y, z).applyMatrix4(view.matrixWorldInverse)
      return { x: (spot.x / -spot.z) * pixel, y: (spot.y / spot.z) * pixel, size: pixel / -spot.z }
    }
    const lintel = seen(sign.x, sign.y + SIGN.above, sign.z), feet = seen(sim.x, sim.y - 0.35, sim.z)
    const scale = Math.min((bottom - top) / Math.max(1, feet.y - lintel.y), widest / (SIGN.half * 2 * lintel.size))
    return {
      scale, x: (scale * innerWidth) / 2 + scale * lintel.x - (left + right) / 2, y: (scale * innerHeight) / 2 + scale * lintel.y - top,
      arch: top + scale * (seen(sign.x, sign.y - SIGN.below, sign.z).y - lintel.y),
    }
  }
  /** 選雪板的畫面空出 pit 這塊地方。回傳拱門的橫樑到第幾個像素，下面才放東西。 */
  frame(pit: Pit) {
    this.pit = pit
    return this.pitShape().arch
  }
  /** 站在起點時換成選雪板的鏡頭，出發後再慢慢回到背後。 */
  private standIn() {
    const { camera, pitCamera, posing } = this
    if (posing < 0.001) {
      if (camera.view?.enabled) camera.clearViewOffset()
      return
    }
    const { scale, x, y } = this.pitShape(), size = lerp(1, scale, posing)
    camera.position.lerp(pitCamera.position, posing)
    camera.quaternion.slerp(pitCamera.quaternion, posing)
    camera.fov = lerp(camera.fov, PIT.fov, posing)
    camera.setViewOffset(innerWidth * size, innerHeight * size, x * posing, y * posing, innerWidth, innerHeight)
  }
}
