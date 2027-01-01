import * as THREE from 'three'
import { findBoard, type BoardId } from '../carve'
import { Ghost, type Route } from '../ghost'
import type { Live } from '../live'
import { findOutfit } from '../outfits'
import type { Resort } from '../resort'
import { GRAVITY, type Stance } from '../skater'
import { clamp, damp } from '../terrain'
import { USUAL_LENGTH, SkierView } from './skier'

/** 影子是誰的、怎麼滑。board 是 null 代表放鬆；stance 是滑單板時哪隻腳在前，雙板是 null。 */
interface Look { name: string; outfit: string; board: BoardId | null; stance: Stance | null }
/** 重播錄好的路線，或是正在比賽的對手。 */
export type Shade = Look & ({ route: Route } | { live: Live })

/** 平常多濃；離自己這麼近就慢慢變淡，近到 GONE 就看不見，才不會擋住自己 */
const SOLID = 0.5
const CLEAR = 6
const GONE = 1.6
/** 名牌離雪面多高，以及離鏡頭多遠就不用再寫 */
const TAG_HEIGHT = 3
const TAG_REACH = 260
/** 站在起點等人時多濃：是真的站在那裡，不是影子 */
const PRESENT = 0.92

/** 影子：照著一條路線滑的半透明的人，也用來畫正在對戰的對手。所有玩法共用同一個，一次只出現一個。 */
export class GhostView {
  /** 影子在哪裡，給小地圖用；沒有影子時是 null */
  spot: { x: number; z: number } | null = null
  private readonly skier = new SkierView()
  private readonly at = new THREE.Vector3()
  private ghost: Ghost | Live | null = null
  private shade: Shade | null = null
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

  constructor(scene: THREE.Scene) {
    this.skier.haunt()
    this.hide()
    scene.add(this.skier.root)
  }

  /** 半透明的著色器要先編譯好，影子第一次出現時才不會卡一下。 */
  compile(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) { return renderer.compileAsync(this.skier.root, camera, scene) }

  hide() {
    this.skier.root.visible = false
    this.spot = null
  }

  /** 換一個影子，或是不要影子。站在起點，等 update 才開始動。 */
  begin(shade: Shade | null) {
    this.hide()
    this.below = false
    this.shade = shade
    this.ghost = shade && ('live' in shade ? shade.live : new Ghost(shade.route))
    this.clock = this.lean = this.pitch = this.roll = this.opacity = this.present = this.aside.x = this.aside.z = 0
    if (shade) this.skier.wear(findOutfit(shade.outfit))
  }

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
  update(dt: number, time: number, resort: Resort, me: { x: number; y: number; z: number }, night: number) {
    const { ghost, shade, skier } = this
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
    // 沒有記下有沒有蹲低，直直往前又快的時候就當作有
    const tuck = shade.board ? clamp((speed - 13) / 8, 0, 1) * clamp(1 - Math.abs(this.lean) * 3, 0, 1) : 0
    skier.update({
      position: this.at.set(x, y + 0.06, z), yaw: -heading, pitch: this.pitch, roll: this.roll,
      lean: shade.board ? 0 : -this.lean * 0.5, crouch: 0.4 + tuck * 0.5 + Math.abs(this.lean) * 0.25, air: airborne ? (shade.board ? 0.5 : 1) : 0,
      spin: 0, flip: 0, tumble: 0, speed, visible: this.opacity > 0.01,
      race: shade.board ? { length: findBoard(shade.board).length / USUAL_LENGTH, tilt: this.lean * 1.15, lean: this.lean, twist: 0, tuck } : undefined,
      board: shade.stance ? { id: shade.board ?? 'all', toe: shade.stance === 'regular' ? 1 : -1, switched: false, look: 0 } : undefined,
    }, time, dt, night)
    this.at.y = y + TAG_HEIGHT
  }

  /** 名牌要畫在畫面上的哪裡（像素）、多清楚；看不到影子時是 null。 */
  tag(camera: THREE.PerspectiveCamera) {
    if (!this.spot || !this.shade || this.opacity <= 0) return null
    const far = this.at.distanceTo(camera.position), p = this.at.clone().project(camera), foot = this.at.clone().setY(this.at.y - TAG_HEIGHT).project(camera)
    if (p.z > 1 || Math.abs(p.x) > 1.1 || Math.abs(p.y) > 1.1 || far > TAG_REACH) return null
    return { name: this.shade.name, x: ((p.x + 1) / 2) * innerWidth, y: ((1 - p.y) / 2) * innerHeight, foot: ((1 - foot.y) / 2) * innerHeight, clear: Math.min(1, this.opacity / SOLID, (TAG_REACH - far) / 60) }
  }
}
