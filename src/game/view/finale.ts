import * as THREE from 'three'
import type { Gear } from '../duel'
import { findOutfit } from '../outfits'
import { beside, type PodiumSpot } from '../podium'
import type { Resort } from '../resort'
import type { Materials } from './atmosphere'
import { discard } from './discard'
import { aimStage, type Frame } from './podium'
import { SkierView } from './skier'
import { mountOf } from './snowboard'

/** 兩個人站在中線左右各幾公尺；自己一個人就站中間 */
const APART = 0.95
/** 一定要放進畫面的範圍（公尺）：左右各多寬、從多低到多高 */
const PAIR = { half: 2.2, low: -0.3, high: 3.1 }
/** 說話的泡泡在多高的地方 */
const OVERHEAD = 2.55
/** 旁邊的人會說話時，頭上要多留一點 */
const CHATTY = { ...PAIR, high: 3.7 }
const ALONE = { ...PAIR, half: 1.35 }

/** 其中一個人：side 是站在鏡頭看過去的哪一邊，揮外側的那隻手 */
interface Friend { view: SkierView; gear: Gear; side: -1 | 0 | 1 }

/** 滑完一趟，轉過來對著鏡頭揮手的人；朋友是一起滑的時候才有。只有畫面，不影響成績。 */
export class FinaleView {
  private readonly scene: THREE.Scene
  private readonly materials: Materials
  private readonly resort: Resort
  private readonly spot: PodiumSpot
  private readonly people: Friend[]
  private readonly at = new THREE.Vector3()
  private readonly chatty: boolean
  private clock = 0

  constructor(scene: THREE.Scene, materials: Materials, resort: Resort, spot: PodiumSpot, me: Gear, mate: Gear | null, chatty = false) {
    this.chatty = chatty
    this.scene = scene
    this.materials = materials
    this.resort = resort
    this.spot = spot
    this.people = mate ? [this.stand(mate, -1), this.stand(me, 1)] : [this.stand(me, 0)]
    // 姿勢是慢慢變過去的，先跑一下，一出現就站好
    for (let i = 0; i < 40; i++) this.update(1 / 30, 0)
  }
  private stand(gear: Gear, side: Friend['side']): Friend {
    const view = new SkierView()
    view.wear(findOutfit(gear.outfit))
    this.scene.add(view.root)
    return { view, gear, side }
  }
  dispose() { for (const { view } of this.people) discard(view.root, this.materials) }

  update(dt: number, night: number) {
    const { resort, spot, people } = this, t = this.clock += dt
    people.forEach(({ view, gear: { board, stance }, side }, i) => {
      // 鏡頭在坡下看上來，畫面的右邊是面向坡下的左邊
      const { x, z } = beside(spot, 0, -side * APART), { heading } = spot
      const toe = stance ? (stance === 'regular' ? 1 : -1) : 0, turned = toe && toe * mountOf(board).facing, turn = side * 0.28 + Math.sin(t * 0.9 + i * 2) * 0.06
      const look = turn + turned, pitch = -Math.atan(resort.tiltAt(x, z, heading)), roll = -Math.atan(resort.tiltAt(x, z, heading + Math.PI / 2, 1))
      view.update({
        position: this.at.set(x, resort.heightAt(x, z) + 0.06, z), yaw: -heading + look,
        pitch: pitch * Math.cos(look) - roll * Math.sin(look), roll: roll * Math.cos(look) + pitch * Math.sin(look),
        lean: 0, crouch: 0.08 + Math.max(0, Math.sin(t * 2.6 + i)) * 0.1, air: 0, spin: 0, flip: 0, tumble: 0, speed: 2, visible: true, wave: side < 0 ? 1 : -1,
        board: stance ? { id: board, toe, switched: false, look: -turned } : undefined,
      }, t + i * 0.4, dt, night)
    })
  }

  /** 旁邊那個人的頭頂在畫面上哪裡（像素）；自己一個人就是 null。 */
  over(camera: THREE.PerspectiveCamera) {
    if (this.people.length < 2) return null
    const p = this.people[0].view.root.position.clone()
    p.setY(p.y + OVERHEAD).project(camera)
    return { x: ((p.x + 1) / 2) * innerWidth, y: ((1 - p.y) / 2) * innerHeight }
  }

  /** 站的那塊雪地，附近要畫得最仔細。 */
  get focus() { return { x: this.spot.x, y: this.resort.heightAt(this.spot.x, this.spot.z), z: this.spot.z } }

  film(camera: THREE.PerspectiveCamera, frame: Frame) { aimStage(camera, this.resort, this.spot, frame, this.people.length > 1 ? (this.chatty ? CHATTY : PAIR) : ALONE) }
}
