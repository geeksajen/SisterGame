import * as THREE from 'three'
import { findBoard, type BoardId } from '../carve'
import { Ghost, type Route } from '../ghost'
import type { Live } from '../live'
import { findOutfit } from '../outfits'
import type { Resort } from '../resort'
import { GRAVITY, type Stance } from '../skater'
import { clamp, damp } from '../terrain'
import { USUAL_LENGTH, SkierView } from './skier'

/** 影子是誰的、怎麼滑。board 是 null 代表輕鬆操控；stance 是滑單板時哪隻腳在前，雙板是 null。 */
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
    this.shade = shade
    this.ghost = shade && ('live' in shade ? shade.live : new Ghost(shade.route))
    this.clock = this.lean = this.pitch = this.roll = this.opacity = 0
    if (shade) this.skier.wear(findOutfit(shade.outfit))
  }

  /** 往前播 dt 秒；me 是玩家的位置。 */
  update(dt: number, time: number, resort: Resort, me: { x: number; y: number; z: number }, night: number) {
    const { ghost, shade, skier } = this
    if (!ghost || !shade) return
    this.clock += dt
    const now = ghost.seek(this.clock), { x, z, heading, speed } = now, y = resort.heightAt(x, z) + now.lift
    this.spot = { x, z }
    const near = clamp((Math.hypot(x - me.x, y - me.y, z - me.z) - GONE) / (CLEAR - GONE), 0, 1)
    this.opacity = SOLID * near
    skier.opacity = this.opacity

    const airborne = now.lift > 0.25, bite = airborne ? 0 : now.bite
    this.lean = damp(this.lean, Math.atan(bite / GRAVITY), 10, dt)
    this.pitch = damp(this.pitch, airborne ? 0 : -Math.atan(resort.tiltAt(x, z, heading)), 16, dt)
    this.roll = damp(this.roll, airborne ? 0 : -Math.atan(resort.tiltAt(x, z, heading + Math.PI / 2, 1)), 12, dt)
    // 沒有記下有沒有蹲低，直直往前又快的時候就當作有
    const tuck = shade.board ? clamp((speed - 13) / 8, 0, 1) * clamp(1 - Math.abs(this.lean) * 3, 0, 1) : 0
    skier.update({
      position: this.at.set(x, y + 0.06, z), yaw: -heading, pitch: this.pitch, roll: this.roll,
      lean: shade.board ? 0 : -this.lean * 0.5, crouch: 0.4 + tuck * 0.5 + Math.abs(this.lean) * 0.25, air: airborne ? (shade.board ? 0.5 : 1) : 0,
      spin: 0, flip: 0, tumble: 0, speed, visible: near > 0,
      race: shade.board ? { length: findBoard(shade.board).length / USUAL_LENGTH, tilt: this.lean * 1.15, lean: this.lean, twist: 0, tuck } : undefined,
      board: shade.stance ? { id: shade.board ?? 'all', toe: shade.stance === 'regular' ? 1 : -1, switched: false, look: 0 } : undefined,
    }, time, dt, night)
    this.at.y = y + TAG_HEIGHT
  }

  /** 名牌要畫在畫面上的哪裡（像素）、多清楚；看不到影子時是 null。 */
  tag(camera: THREE.PerspectiveCamera) {
    if (!this.spot || !this.shade || this.opacity <= 0) return null
    const far = this.at.distanceTo(camera.position), p = this.at.clone().project(camera)
    if (p.z > 1 || Math.abs(p.x) > 1.1 || Math.abs(p.y) > 1.1 || far > TAG_REACH) return null
    return { name: this.shade.name, x: ((p.x + 1) / 2) * innerWidth, y: ((1 - p.y) / 2) * innerHeight, clear: Math.min(1, this.opacity / SOLID, (TAG_REACH - far) / 60) }
  }
}
