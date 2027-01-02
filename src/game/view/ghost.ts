import * as THREE from 'three'
import { findBoard, type BoardId } from '../carve'
import { Company } from '../company'
import { Ghost, type Route } from '../ghost'
import { hopAt, type Act, type Line } from '../host'
import type { Live } from '../live'
import { findOutfit, type Sparks } from '../outfits'
import type { Resort } from '../resort'
import { GRAVITY, type Stance } from '../skater'
import { clamp, damp, lerp } from '../terrain'
import { billow, float, softAt, splash, type Depth } from './deep-snow'
import { GROOVE, PowderTrail, SkiTrail, SOFT_GROOVE, type SnowSpray } from './effects'
import type { Materials } from './atmosphere'
import { USUAL_LENGTH, SkierView } from './skier'

/** 影子是誰的、怎麼滑。board 是 null 代表放鬆；stance 是滑單板時哪隻腳在前，雙板是 null。 */
interface Look { name: string; outfit: string; board: BoardId | null; stance: Stance | null }
/** 重播錄好的路線，或是正在比賽的對手。together 是一起滑的朋友：會等人，畫成真的人；halts 是他只帶到半路，停在那裡揮手；guides 是小甯在帶路。 */
export type Shade = Look & ({ route: Route; together?: boolean; halts?: boolean; guides?: boolean } | { live: Live })

/** 平常多濃；離自己這麼近就慢慢變淡，近到 GONE 就看不見，才不會擋住自己 */
const SOLID = 0.5
const CLEAR = 6
const GONE = 1.6
/** 名牌離雪面多高，以及離鏡頭多遠就不用再寫 */
const TAG_HEIGHT = 3
/** 在終點站到玩家旁邊幾公尺；離得比 within 遠就不過去了 */
const MEET = { aside: 2.2, within: 40 }
const TAG_REACH = 260
/** 站在起點等人時多濃：是真的站在那裡，不是影子 */
const PRESENT = 0.92
/** 一起滑的朋友剛好在背後這麼近，會擋住鏡頭，這時多淡 */
const SCREEN = { back: 9, side: 1.5, faint: 0.3 }

/** 身體倒多少（弧度）就算把雪板壓到底 */
const PRESSED = 0.6
/** 朋友揚起的雪霧是玩家的幾成；愈遠愈少，到這麼遠（公尺）就不用了 */
const MIST = { share: 0.6, reach: 60 }

/** 影子：照著一條路線滑的半透明的人，也用來畫正在對戰的對手。所有玩法共用同一個，一次只出現一個。 */
export class GhostView {
  /** 影子在哪裡，給小地圖用；沒有影子時是 null */
  spot: { x: number; z: number } | null = null
  private readonly skier = new SkierView()
  private readonly at = new THREE.Vector3()
  private ghost: Ghost | Live | null = null
  /** 一起滑的朋友 */
  private mate: Company | null = null
  /** 停下來等的時候，轉過來多少 0..1 */
  private looking = 0
  private readonly trail: SkiTrail
  private readonly spray: SnowSpray
  /** 一起滑的朋友在鬆雪裡留下的深溝 */
  private readonly trench: PowderTrail
  /** 陷進鬆雪裡多深 */
  private readonly depth: Depth = { sunk: 0, sinking: 0, leaned: 0 }
  private shade: Shade | null = null
  /** 他的造型滑過會留下什麼 */
  private sparks: Sparks | null = null
  /** 出發後幾秒 */
  private clock = 0
  private opacity = 0
  private lean = 0
  private pitch = 0
  private roll = 0
  /** 站在起點時離路線的起點多遠；出發後慢慢靠回路線上 */
  private readonly aside = { x: 0, z: 0 }
  /** 站在起點時的濃度，出發後慢慢變回影子 */
  private present = 0

  constructor(scene: THREE.Scene, materials: Materials, spray: SnowSpray) {
    this.spray = spray
    this.trail = new SkiTrail(scene, materials, (x, z) => spray.ground(x, z))
    this.trench = new PowderTrail(scene, materials, (x, z) => spray.ground(x, z))
    this.skier.haunt()
    this.hide()
    scene.add(this.skier.root)
  }

  /** 半透明的著色器要先編譯好，影子第一次出現時才不會卡一下。 */
  compile(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) { return renderer.compileAsync(this.skier.root, camera, scene) }

  hide() {
    this.skier.root.visible = this.trail.mesh.visible = this.trench.mesh.visible = false
    this.spot = null
  }

  /** 換一個影子，或是不要影子。站在起點，等 update 才開始動。 */
  begin(shade: Shade | null) {
    this.hide()
    this.below = false
    this.shade = shade
    this.mate = shade && 'route' in shade && shade.together ? new Company(shade.route, shade.halts, shade.guides) : null
    this.ghost = !shade || this.mate ? null : 'live' in shade ? shade.live : new Ghost((shade as { route: Route }).route)
    this.trail.clear()
    this.trench.clear()
    this.depth.sunk = this.depth.sinking = this.depth.leaned = 0
    this.looking = this.turned = this.met = 0
    this.act = null
    this.skier.solid = !!this.mate
    this.clock = this.lean = this.pitch = this.roll = this.opacity = this.present = this.aside.x = this.aside.z = 0
    if (!shade) return
    const outfit = findOutfit(shade.outfit)
    this.skier.wear(outfit)
    this.sparks = outfit.sparks ?? null
  }

  /** 一起滑的朋友；沒有就是 null。 */
  get friend() { return this.mate }
  lineOf(line: (clock: number) => Line) { return this.mate && line(this.clock) }
  /** 從首頁站的地方滑出去；turned 是那時轉過身多少。要先 begin。 */
  depart({ x, z, turned }: { x: number; z: number; turned: number }) {
    const { now } = this.mate!
    this.aside.x = x - now.x
    this.aside.z = z - now.z
    this.turned = turned
    this.opacity = 1
  }
  private turned = 0
  /** 在終點走到玩家旁邊幾成了 */
  private met = 0
  /** 正在示範哪一招，以及開始示範了多久 */
  private act: Act = null
  private acted = 0
  show(act: Act) {
    if (act === this.act) return
    this.act = act
    this.acted = 0
  }

  /** 黃昏的橘燈有多亮，照在身上用 */
  lanterns = 0
  /** 正在橋底下的隧道裡 */
  private below = false

  /** 還沒出發，站在 place 等；turned 是身體轉過來面對鏡頭多少。 */
  wait(dt: number, time: number, resort: Resort, place: { x: number; z: number; heading: number }, turned: number, night: number) {
    const { ghost, shade, skier } = this
    if (!ghost || !shade) return
    const { x, z, heading } = place, start = ghost.now, y = resort.heightAt(x, z)
    this.aside.x = x - start.x
    this.aside.z = z - start.z
    this.spot = { x, z }
    skier.opacity = this.opacity = this.present = PRESENT
    const pitch = -Math.atan(resort.tiltAt(x, z, heading)), roll = -Math.atan(resort.tiltAt(x, z, heading + Math.PI / 2, 1))
    skier.warm = this.lanterns && this.lanterns * resort.lanternLight(x, z)
    skier.update({
      position: this.at.set(x, y + 0.06, z), yaw: -heading + turned + Math.sin(time * 0.7 + 1) * 0.08,
      pitch: pitch * Math.cos(turned) - roll * Math.sin(turned), roll: roll * Math.cos(turned) + pitch * Math.sin(turned),
      lean: 0, crouch: 0, air: 0, spin: 0, flip: 0, tumble: 0, speed: 3, visible: true,
      race: shade.board ? { length: findBoard(shade.board).length / USUAL_LENGTH, tilt: 0, lean: 0, twist: 0, tuck: 0 } : undefined,
      board: shade.stance ? { id: shade.board ?? 'all', toe: shade.stance === 'regular' ? 1 : -1, switched: false, look: 0 } : undefined,
    }, time, dt, night)
    this.at.y = y + TAG_HEIGHT
  }

  /** 往前播 dt 秒；me 是玩家的位置。 */
  update(dt: number, time: number, resort: Resort, me: { x: number; y: number; z: number; heading: number; speed: number; finished?: boolean }, night: number) {
    const { ghost, shade, skier, mate } = this
    if (mate && shade) {
      this.join(mate, shade, dt, time, resort, me, night)
      return
    }
    if (!ghost || !shade) return
    this.clock += dt
    const now = ghost.seek(this.clock), { heading, speed } = now, { aside } = this
    aside.x = damp(aside.x, 0, 1.6, dt)
    aside.z = damp(aside.z, 0, 1.6, dt)
    this.present = damp(this.present, 0, 1.6, dt)
    const x = now.x + aside.x, z = now.z + aside.z, high = () => resort.heightAt(x, z) + now.lift
    this.below = resort.dips(this.below, x, z, resort.level(this.below, high))
    const y = resort.level(this.below, high), tilt = (way: number, span?: number) => resort.level(this.below, () => resort.tiltAt(x, z, way, span))
    this.spot = { x, z }
    const near = clamp((Math.hypot(x - me.x, y - me.y, z - me.z) - GONE) / (CLEAR - GONE), 0, 1)
    this.opacity = Math.max(SOLID * near, this.present)
    skier.opacity = this.opacity

    const airborne = now.lift > 0.25, bite = airborne ? 0 : now.bite
    this.lean = damp(this.lean, Math.atan(bite / GRAVITY), 10, dt)
    this.pitch = damp(this.pitch, airborne ? 0 : -Math.atan(tilt(heading)), 16, dt)
    this.roll = damp(this.roll, airborne ? 0 : -Math.atan(tilt(heading + Math.PI / 2, 1)), 12, dt)
    this.sink(dt, resort, now, x, z, airborne)
    // 沒有記下有沒有蹲低，直直往前又快的時候就當作有
    const tuck = shade.board ? clamp((speed - 13) / 8, 0, 1) * clamp(1 - Math.abs(this.lean) * 3, 0, 1) : 0
    skier.warm = this.lanterns && this.lanterns * resort.lanternLight(x, z)
    skier.update({
      position: this.at.set(x, y + 0.06 - this.depth.sunk, z), yaw: -heading, pitch: this.pitch, roll: this.roll,
      lean: shade.board ? 0 : -this.lean * 0.5, crouch: 0.4 + tuck * 0.5 + Math.abs(this.lean) * 0.25, air: airborne ? (shade.board ? 0.5 : 1) : 0,
      spin: 0, flip: 0, tumble: 0, speed, visible: this.opacity > 0.01,
      race: shade.board ? { length: findBoard(shade.board).length / USUAL_LENGTH, tilt: this.lean * 1.15, lean: this.lean, twist: 0, tuck } : undefined,
      board: shade.stance ? { id: shade.board ?? 'all', toe: shade.stance === 'regular' ? 1 : -1, switched: false, look: 0 } : undefined,
    }, time, dt, night)
    this.at.y = y + TAG_HEIGHT
  }

  /** 一起滑的朋友往前 dt 秒。 */
  private join(mate: Company, shade: Shade, dt: number, time: number, resort: Resort, me: { x: number; y: number; z: number; heading: number; speed: number; finished?: boolean }, night: number) {
    const { skier } = this, now = mate.update(dt, me, (x, z) => !resort.solidAt(x, z) && !resort.bridges.some((b) => b.covers(x, z))), { heading, speed } = now, { aside, act } = this
    this.clock += dt
    this.acted += dt
    aside.x = damp(aside.x, 0, 1.6, dt)
    aside.z = damp(aside.z, 0, 1.6, dt)
    // 玩家到終點了，就過去站在旁邊一起歡呼
    if (me.finished && act === 'cheer' && (this.met || Math.hypot(now.x - me.x, now.z - me.z) < MEET.within)) this.met = damp(this.met, 1, 3, dt)
    this.turned = damp(this.turned, 0, 5, dt)
    const x = lerp(now.x + aside.x, me.x - Math.cos(me.heading) * MEET.aside, this.met), z = lerp(now.z + aside.z, me.z - Math.sin(me.heading) * MEET.aside, this.met), hop = act === 'jump' && now.lift < 0.25 ? hopAt(this.acted) : 0
    const high = () => resort.heightAt(x, z) + now.lift
    this.below = resort.dips(this.below, x, z, resort.level(this.below, high))
    const y = resort.level(this.below, high), tilt = (way: number, span?: number) => resort.level(this.below, () => resort.tiltAt(x, z, way, span))
    this.spot = { x, z }
    const sin = Math.sin(me.heading), cos = Math.cos(me.heading), back = -((x - me.x) * sin - (z - me.z) * cos), across = Math.abs((x - me.x) * cos + (z - me.z) * sin)
    const blocking = back > -0.5 && back < SCREEN.back && across < SCREEN.side && Math.abs(y - me.y) < 6
    this.opacity = damp(this.opacity, blocking ? SCREEN.faint : 1, 5, dt)
    skier.opacity = this.opacity > 0.98 ? 1 : this.opacity

    const airborne = now.lift + hop > 0.25, bite = airborne ? 0 : now.bite, waving = mate.waving || act === 'cheer', brace = act === 'brake' ? clamp(Math.sin(this.acted * 2.2) * 2.5, 0, 1) : 0
    this.lean = damp(this.lean, Math.atan(bite / GRAVITY), 10, dt)
    this.pitch = damp(this.pitch, airborne ? 0 : -Math.atan(tilt(heading)), 16, dt)
    this.roll = damp(this.roll, airborne ? 0 : -Math.atan(tilt(heading + Math.PI / 2, 1)), 12, dt)
    const loose = this.sink(dt, resort, now, x, z, airborne || this.below)
    // 等人的時候回頭看玩家，雪板還是朝原本的方向，所以只轉到側面多一點
    this.looking = damp(this.looking, mate.waiting ? 1 : 0, 4, dt)
    const toMe = Math.atan2(me.x - x, -(me.z - z)), turn = clamp(Math.atan2(Math.sin(toMe - heading), Math.cos(toMe - heading)), -2, 2) * this.looking
    skier.warm = this.lanterns && this.lanterns * resort.lanternLight(x, z)
    skier.update({
      position: this.at.set(x, y + hop + 0.06 - this.depth.sunk, z), yaw: -heading - turn + this.turned,
      pitch: this.pitch * Math.cos(turn) + this.roll * Math.sin(turn), roll: this.roll * Math.cos(turn) - this.pitch * Math.sin(turn),
      lean: -this.lean * 0.5, crouch: (0.4 + Math.abs(this.lean) * 0.25 + brace * 0.3) * (1 - this.looking * 0.8), brace, air: airborne || waving ? 1 : 0, spin: 0, flip: 0, tumble: 0, speed: Math.max(speed, this.looking * 3), visible: true,
      board: shade.stance ? { id: shade.board ?? 'all', toe: shade.stance === 'regular' ? 1 : -1, switched: false, look: 0 } : undefined,
    }, time, dt, night)
    this.at.y = y + TAG_HEIGHT
    this.trench.dye(resort.groves.length ? SOFT_GROOVE : GROOVE)
    if (brace && speed > 2) for (const s of [-1, 1]) if (Math.random() < dt * 22) this.spray.emit(x + Math.cos(heading) * s * 0.5, y + 0.1, z + Math.sin(heading) * s * 0.5, Math.cos(heading) * s * 2.5 + Math.sin(heading) * speed * 0.6, 1.2 + Math.random() * 1.6, Math.sin(heading) * s * 2.5 - Math.cos(heading) * speed * 0.6, 0.06 + Math.random() * 0.1, 0.5)
    this.carve(dt, { ...now, x, z }, y, airborne, loose, Math.hypot(x - me.x, z - me.z))
  }
  /** 踩在鬆雪上就陷下去，和玩家一樣浮浮沉沉；回傳雪有多鬆。 */
  private sink(dt: number, resort: Resort, { speed }: { speed: number }, x: number, z: number, off: boolean) {
    const { loose, swell } = off ? { loose: 0, swell: 0 } : softAt(resort, x, z)
    this.splashed = float(this.depth, dt, speed, loose, this.edge, swell)
    return loose
  }
  /** 往哪邊壓多少 -1..1，和玩家按左右一樣 */
  private get edge() { return clamp(this.lean / PRESSED, -1, 1) }
  /** 剛沉到底 */
  private splashed = false
  /** 朋友的雪痕和雪屑。 */
  private carve(dt: number, { x, z, heading, speed }: { x: number; z: number; heading: number; speed: number }, y: number, airborne: boolean, loose: number, far: number) {
    const { trail, trench, spray, shade } = this, sin = Math.sin(heading), cos = Math.cos(heading)
    trail.mesh.visible = trench.mesh.visible = true
    if (loose > 0.15 && speed > 0.5) trench.mark(x - sin * 0.6, z + cos * 0.6, loose)
    else trench.lift()
    // 鬆雪裡看到的是深溝，不是細細的雪痕
    if (airborne || this.below || loose > 0.5 || speed < 0.5) trail.lift()
    else trail.mark(x - sin * 0.4, z + cos * 0.4, 0.11, shade!.stance ? 0.11 : 0.28)
    if (airborne || speed < 2) return
    if (this.sparks) spray.sparks[this.sparks].follow(dt, x, y, z, heading, speed, Math.tan(this.pitch), spray.ground)
    if (loose > 0.15 && far < MIST.reach) {
      const at = { x, y, z, heading, speed }, share = MIST.share * (1 - far / MIST.reach)
      billow(spray, dt, at, loose, this.edge, Math.tan(this.pitch), share)
      if (this.splashed) splash(spray, at, Math.round(14 * share))
    }
    const edge = Math.min(1, Math.abs(this.lean) * 2.5) * (1 - loose * 0.6), side = -Math.sign(this.lean) || 1
    for (let n = Math.floor((1 + edge * speed * 4) * dt + Math.random()); n > 0; n--) {
      const r = Math.random(), out = side * (0.25 + r * 0.3), push = side * (1.5 + r * 4), back = 0.5 + r, along = speed * (0.35 + Math.random() * 0.3)
      spray.emit(x + cos * out - sin * back, y + 0.15, z + sin * out + cos * back, cos * push + sin * along, 1.5 + Math.random() * 3, sin * push - cos * along, 0.04 + Math.random() * 0.1, 0.45 + Math.random() * 0.4)
    }
  }

  /** 名牌要畫在畫面上的哪裡（像素）、多清楚；看不到影子時是 null。 */
  tag(camera: THREE.PerspectiveCamera) {
    if (!this.spot || !this.shade || this.opacity <= 0) return null
    const far = this.at.distanceTo(camera.position), p = this.at.clone().project(camera), foot = this.at.clone().setY(this.at.y - TAG_HEIGHT).project(camera)
    if (p.z > 1 || Math.abs(p.x) > 1.1 || Math.abs(p.y) > 1.1 || far > TAG_REACH) return null
    return { name: this.shade.name, x: ((p.x + 1) / 2) * innerWidth, y: ((1 - p.y) / 2) * innerHeight, foot: ((1 - foot.y) / 2) * innerHeight, clear: Math.min(1, this.opacity / (this.mate ? 0.6 : SOLID), (TAG_REACH - far) / 60) }
  }
}
