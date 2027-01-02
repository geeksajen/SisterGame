import * as THREE from 'three'
import { Body } from './body'
import type { BoardId } from './carve'
import { CarveLook } from './carve-look'
import type { Hint } from './freeride'
import type { GateRide } from './gate-ride'
import { centreOf, GATE_WIDTH, MISS_PENALTY, type Track } from './gates'
import type { Pose } from './view/skier'
import { Rider, type Stage, type Toast } from './rider'
import type { SimEvent, Stance } from './skater'
import { clamp, damp, lerp } from './terrain'
import { lanternsOf, nightOf, type Look } from './themes'
import type { GatesView } from './view/gates'
import { fitPit, roughPit, type Pit } from './view/pit'
import { say } from '../text'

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
  /** 腳下的坡度（度，正的是下坡）和離終點還有多少落差（公尺） */
  slope: number
  drop: number
  hint: Hint
  finished: boolean
  /** 每次重新出發就加一 */
  cut: number
  toasts: Toast[]
}

/** 鏡頭有多少跟著賽道的方向，其餘跟著自己的方向；偏向賽道，才看得到下一門 */
const STEADY = 0.55
/** 選雪板時的鏡頭：在人後面多遠、多高，看向前方多遠、多低的地方，以及視角；直拿時人站在右邊一點，左邊放賽道，或站著朋友（beside） */
const PIT = { back: 7, rise: 2.8, reach: 9, drop: -1.3, aside: -0.7, beside: -1.25, fov: 66 }
/** 要挑戰的朋友站在自己的左邊和前面多遠 */
const FRIEND = { left: 1.75, ahead: 1.2 }
/** 身體離旗子這麼近就會蹭到 */
const TOUCH = 0.85

/** 過門時的樣子，成績圖要用 */
interface Snap { pose: Pose; time: number; heading: number; side: number; /** 多值得拍：身體倒得愈低愈好 */ score: number }
/** 拍成績圖的鏡頭：在前面多遠、往旁邊多少、離雪面多高、看著人旁邊多遠和多高的地方。人會在照片的右邊 */
const PRESS = { ahead: 5, aside: 2.2, rise: 0.8, past: 1.45, aim: 1.25, fov: 44 }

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
  /** 身體的重量、速度感和腳下的雪 */
  readonly body: Body
  /** 站在起點選雪板時是 1，鏡頭讓名牌和人剛好放進 pit */
  private posing = 1
  pit: Pit | null = null
  private readonly pitCamera = new THREE.PerspectiveCamera(PIT.fov)
  /** 正在挑戰朋友的紀錄，起點要留位置給他 */
  accompanied = false
  /** 正在頒獎，自己的角色站到台上去了，這裡的先收起來 */
  offstage = false
  /** 每過一門留一個樣子；passed 是這一幀剛過的那一門 */
  private snaps: Snap[] = []
  private passed: { index: number; missed: boolean } | null = null
  private pose: Pose | null = null
  private kept: THREE.PerspectiveCamera | null = null
  /** 過終點後站住多久了 */
  private rest = 0

  constructor(stage: Stage, track: Track, gates: GatesView, sim: GateRide) {
    super(stage, (x, z) => track.resort.heightAt(x, z), 0.3, 14000)
    this.track = track
    this.gates = gates
    this.sim = sim
    this.body = new Body(stage)
  }
  dispose() {
    super.dispose()
    this.body.dispose()
  }
  protected clear() {
    super.clear()
    this.body.still()
  }

  /** 換一趟新的。posing 代表要站在起點選雪板，否則馬上要倒數。 */
  reset(sim: GateRide, posing: boolean) {
    this.sim = sim
    this.clear()
    this.gates.straighten()
    this.shake = this.orbit = this.rest = 0
    this.style.reset()
    this.posing = this.turnAround = posing ? 1 : 0
    this.offstage = false
    this.snaps = []
    this.passed = null
    this.settle()
  }
  /** 朋友站在起點的哪裡，以及轉過來面對鏡頭多少。 */
  beside(board: BoardId, stance: Stance | null) {
    const { sim: { x, z, heading } } = this, sin = Math.sin(heading), cos = Math.cos(heading)
    return {
      place: { x: x - cos * FRIEND.left + sin * FRIEND.ahead, z: z - sin * FRIEND.left - cos * FRIEND.ahead, heading },
      turned: this.turnBy(Math.PI * 0.86, this.turnAround, board, stance ? (stance === 'regular' ? 1 : -1) : 0),
    }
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
      slope: Math.round((Math.atan(track.resort.gradeAlong(sim.x, sim.z, sim.heading, 5)) * 180) / Math.PI),
      drop: Math.max(0, Math.round(sim.y - track.resort.heightAt(track.finish.x, track.finish.z))),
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
        this.passed = e
        if (e.missed) {
          audio.miss()
          this.toast(say.toasts.missed(MISS_PENALTY), 'bad')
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
        this.toast(say.toasts.toCourse, e.lost ? 'bad' : 'good')
        break
      case 'trick':
        audio.trick()
        this.toast(e.name, 'trick')
        break
      case 'jump': case 'land': case 'crash': case 'flow': case 'settled':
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
    const { style, body } = this, ski = sim.pointing + sim.slant + body.halt(sim), scrape = Math.max(body.scrape(sim), body.halting(sim)), { id } = sim.board
    style.update(dt, time, sim)
    // 斜著落地時雪板橫著刮雪
    this.carving = Math.max(style.carving, scrape * 1.6)
    this.skidding = Math.max(style.skidding, scrape)
    this.posing = damp(this.posing, sim.waiting ? 1 : 0, 3.2, dt)
    if (sim.finished && sim.speed < 1) this.rest += dt
    const cheering = this.rest > 0

    // 站在起點時半側身面對鏡頭，賽道就在身後
    this.turnAround = damp(this.turnAround, sim.waiting ? 1 : 0, 7, dt)
    const turned = this.turnBy(Math.PI * 0.82, this.turnAround, id)
    this.pitch = damp(this.pitch, Math.atan(resort.gradeAlong(sim.x, sim.z, ski, 1.2)), 16, dt)
    this.roll = damp(this.roll, -Math.atan(resort.gradeAlong(sim.x, sim.z, ski + Math.PI / 2, 1)), 12, dt)
    const gliding = !sim.waiting && sim.beats <= 0 && !cheering && sim.crash <= 0
    if (gliding) body.press(sim, 0, sim)
    else body.underfoot = null
    body.stoke(dt, sim, gliding && !sim.finished, this.slope)
    const w = body.weigh(dt, sim, { ride: sim, style }, !gliding)
    const grip = sim.airborne ? 0.35 : 1, { buzz } = style
    const pitch = -this.pitch * grip, roll = this.roll * grip
    this.at.set(sim.x, sim.y + 0.06, sim.z)
    const pose: Pose = {
      position: this.at,
      yaw: -ski + turned + buzz + (sim.waiting ? Math.sin(time * 0.6) * 0.1 : 0),
      // 轉過身時，前後左右的坡度也跟著換邊
      pitch: pitch * Math.cos(turned) - roll * Math.sin(turned), roll: roll * Math.cos(turned) + pitch * Math.sin(turned),
      lean: w ? w.lean : buzz * 0.5,
      crouch: cheering || sim.waiting ? 0 : w ? w.crouch : style.crouch(sim),
      air: cheering ? 1 : sim.airborne ? 0.5 : 0,
      spin: sim.spin, flip: sim.flip, style: gliding ? body.gesture(sim) : undefined, firm: !!w && !sim.airborne,
      // 滑倒是坐在雪上滑出去再站起來，撞到東西才會翻滾
      tumble: sim.crash > 0 && !slipped && !sim.struck ? 1 - sim.crash / 1.1 : 0,
      sit: slipped && sim.crash > 0.25 ? 1 : 0, ...this.flinch(sim),
      speed: sim.waiting ? 3 : Math.abs(sim.speed),
      visible: !this.offstage && (sim.finished || !(sim.invulnerable > 0 && !sim.struck && Math.floor(time * 12) % 2 === 0)),
      race: w ? w.race : style.pose(sim), board: this.stand(ski - sim.heading, this.turnAround, id),
    }
    this.skier.warm = lanternsOf(look) && this.track.resort.lanternLight(pose.position.x, pose.position.z)
    this.skier.update(pose, time, dt, nightOf(look))
    this.pose = pose
    if (this.passed) this.keep(pose, time, this.passed)

    style.scatter(dt, sim, this.stage, this.trail, this.slope)
    if (slipped) this.stage.spray.burst(sim.x, sim.y + 0.1, sim.z, Math.floor(sim.speed * 12 * dt + Math.random()), 3, sim.speed * 0.5, sim.heading)
    this.gates.update(dt, nightOf(look))
    this.moveCamera(dt, time)
  }

  // ---- 成績圖 ----
  private keep(pose: Pose, time: number, { index, missed }: { index: number; missed: boolean }) {
    const { sim, track: { gates } } = this, { heading, side } = gates[index]
    this.passed = null
    this.snaps.push({
      pose: { ...pose, position: pose.position.clone(), visible: true }, time, heading, side,
      score: Math.abs(this.style.lean) - (missed ? 1 : 0) - (sim.airborne ? 2 : 0) - (sim.crash > 0 ? 4 : 0) - sim.wobble,
    })
  }
  /** 鏡頭和人之間有沒有樹、柱子或房子。 */
  private isOpen({ pose: { position }, heading }: Snap) {
    const { ahead, aside } = PRESS, sin = Math.sin(heading), cos = -Math.cos(heading)
    for (let t = 0.2; t <= 1.1; t += 0.1) for (const wide of [-1, 0, 1]) {
      if (this.track.resort.solidAt(position.x + sin * ahead * t - cos * (aside * t + wide), position.z + cos * ahead * t + sin * (aside * t + wide))) return false
    }
    return true
  }
  /** 擺出過門時最好看的樣子，鏡頭移到他的前面。回傳人在哪裡；還沒過門是 null。 */
  strike(night: number) {
    const best = [...this.snaps].sort((a, b) => b.score - a.score), snap = best.find((s) => this.isOpen(s)) ?? best[0]
    if (!snap) return null
    const { pose, time, heading } = snap, { camera, stage: { spray }, track: { resort } } = this, { x, y, z } = pose.position
    const dx = Math.sin(heading), dz = -Math.cos(heading), rx = -dz, rz = dx, { ahead, aside, rise, past, aim, fov } = PRESS
    this.skier.update(pose, time, 1, night)
    this.kept = camera.clone()
    const eyeX = x + dx * ahead + rx * aside, eyeZ = z + dz * ahead + rz * aside
    camera.clearViewOffset()
    camera.fov = fov
    camera.position.set(eyeX, resort.heightAt(eyeX, eyeZ) + rise, eyeZ)
    camera.lookAt(x + rx * past, y + aim, z + rz * past)
    camera.updateMatrixWorld()
    // 雪往身後和兩邊飛，不要擋住腳
    spray.burst(x - dx * 1.2, y, z - dz * 1.2, 34, 5, -2, heading)
    spray.update(0.16)
    return { x, y, z, time }
  }
  /** 拍完了，鏡頭和角色換回現在的樣子。 */
  relax(night: number) {
    if (this.kept) this.camera.copy(this.kept, false)
    this.kept = null
    if (this.pose) this.skier.update(this.pose, 0, 1, night)
  }

  private moveCamera(dt: number, time: number) {
    const { sim, camera, body, track: { resort } } = this
    const wide = camera.aspect >= 1
    const back = sim.finished && this.rest > 0 ? Math.PI * 0.86 : this.held.has('look') ? Math.PI * 0.94 : 0
    this.orbit = damp(this.orbit, back, sim.finished ? 2.6 : 10, dt)
    if (sim.crash <= 0) this.aim += wrap(this.facing() - this.aim) * (1 - Math.exp(-4.5 * dt))
    this.slope = damp(this.slope, this.slopeAhead(), 3.2, dt)
    this.focusY = damp(this.focusY, lerp(resort.heightAt(sim.x, sim.z), sim.y, 0.6), 16, dt)
    this.shake = damp(this.shake, 0, 5, dt)

    const front = (1 - Math.cos(this.orbit)) / 2
    const yaw = this.aim + this.orbit
    const dx = Math.sin(yaw), dz = -Math.cos(yaw)
    const rush = clamp((sim.speed - 12) / 20, 0, 1)
    const distance = lerp(7, 6.2, front)
    const rise = lerp(this.slope * distance + 2.7, -this.slope * distance + 1.7, front)
    this.eye.set(sim.x - dx * distance, this.focusY + rise, sim.z - dz * distance)
    this.eye.y = Math.max(this.eye.y, resort.heightAt(this.eye.x, this.eye.z) + 1)
    const reach = lerp(15, 1, front)
    this.look.set(sim.x + dx * reach, this.focusY + lerp(1.5 - this.slope * reach, 1.4, front), sim.z + dz * reach)

    const behind = (1 - front) * (1 - this.posing)
    body.follow(dt, sim, this.eye, this.look, { dx, dz }, this.slope, {
      moving: !sim.waiting && !sim.finished, close: behind, high: behind, front, floor: (x, z) => resort.heightAt(x, z),
    })
    const rattle = this.shake * 0.28 + this.skidding * 0.035 + rush * rush * 0.012, t = time * 38
    camera.position.set(this.eye.x + Math.sin(t) * rattle, this.eye.y + Math.sin(t * 1.3 + 1) * rattle, this.eye.z)
    camera.lookAt(this.look)
    camera.rotateZ(-this.style.lean * 0.13 * (1 - front))
    const usual = wide ? lerp(60 + body.wider + sim.tuck * 4, 52, front) : 74 + (body.wider + sim.tuck * 4) * (1 - front)
    this.usual = this.usual ? damp(this.usual, usual, 5, dt) : usual
    this.setFov(this.usual)
    this.standIn()
  }

  /** 選雪板時的鏡頭，讓名牌和人剛好在空出來的地方。 */
  private pitShape() {
    const { sim, pitCamera: view } = this
    const dx = Math.sin(this.aim), dz = -Math.cos(this.aim), aside = innerWidth < innerHeight ? (this.accompanied ? PIT.beside : PIT.aside) : 0
    view.position.set(sim.x - dx * PIT.back - dz * aside, sim.y + PIT.rise, sim.z - dz * PIT.back + dx * aside)
    view.lookAt(sim.x + dx * PIT.reach - dz * aside, sim.y + PIT.drop, sim.z + dz * PIT.reach + dx * aside)
    return fitPit(view, this.gates.sign, sim, this.pit ?? roughPit())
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
