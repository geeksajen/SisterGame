import * as THREE from 'three'
import type { Outfit } from '../outfits'
import type { Materials } from './atmosphere'
import { discard } from './discard'
import { merged, placed, type Place } from './models'
import { SkierView, type Pose } from './skier'

/** 後面那面牆離人多遠、牆有多寬多高 */
const WALL = { z: -5.2, half: 16, high: 9 }
/** 一塊木板多寬；疊一點點，縫裡才不會透光 */
const PLANK = 0.62
/** 站在後面的兩個人：左右和前後，底座多高 */
const STANDS = [{ side: -1, turn: 0.86 }, { side: 1, turn: 1.14 }], BEHIND = -3.1
/** 離中間多遠；直拿的畫面窄，站近一點才看得到 */
const APART = { wide: 2.1, narrow: 1.5 }
const STEP = 0.5
/** 腳下的展示台多大 */
const DISC = 1.45
/** 雪板比地板高一點，才不會陷進去 */
const SOLE = 0.08

const box = (w: number, h: number, d: number, place: Place) => placed(new THREE.BoxGeometry(w, h, d), place)
const drum = (r: number, h: number, sides: number, place: Place) => placed(new THREE.CylinderGeometry(r, r, h, sides), place)
const hoop = (r: number, tube: number, at: [number, number, number]) => placed(new THREE.TorusGeometry(r, tube, 6, 32), { at, turn: [Math.PI / 2, 0, 0] })
const standing = (position: THREE.Vector3, yaw: number): Pose => ({ position, yaw, pitch: 0, lean: 0, crouch: 0.05, air: 0, spin: 0, flip: 0, tumble: 0, speed: 0, visible: true })

/** 更衣室：山上的木屋。人站在展示台上（原點），鏡頭在 +z；後面站著兩套其他的造型，點了就試穿。沒有另外放燈，才不會重編著色器。 */
export class ClosetView {
  private readonly root = new THREE.Group()
  private readonly shared: Materials
  private readonly guests = STANDS.map((stand) => ({ stand, id: '', view: new SkierView(), base: new THREE.Group() }))
  private readonly props = new THREE.Group()
  private readonly ray = new THREE.Raycaster()

  constructor(scene: THREE.Scene, shared: Materials, x: number, y: number, z: number) {
    this.shared = shared
    this.root.position.set(x, y, z)
    this.root.add(this.props)
    this.build()
    for (const { view, base } of this.guests) {
      this.root.add(view.root)
      this.props.add(base)
      this.add(base, '#8a5a34', [drum(0.85, STEP, 10, { at: [0, STEP / 2, BEHIND] })])
      this.add(base, '#ffc531', [hoop(0.85, 0.04, [0, STEP, BEHIND])], 0.3)
    }
    scene.add(this.root)
  }
  dispose() { discard(this.root, this.shared) }

  private add(parent: THREE.Object3D, color: string, parts: THREE.BufferGeometry[], glow = 0.12) {
    const mesh = new THREE.Mesh(merged(parts), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: glow, flatShading: true, roughness: 0.95 }))
    mesh.castShadow = mesh.receiveShadow = true
    parent.add(mesh)
  }
  private build() {
    const { root } = this, count = Math.ceil((WALL.half * 2) / PLANK), at = (i: number) => (i - (count - 1) / 2) * PLANK
    for (const odd of [0, 1]) {
      const some = Array.from({ length: count }, (_, i) => i).filter((i) => i % 2 === odd)
      this.add(root, odd ? '#b9814f' : '#c48d59', some.map((i) => box(PLANK + 0.01, WALL.high, 0.16, { at: [at(i), WALL.high / 2 - 0.5, WALL.z] })))
      this.add(root, odd ? '#a06c40' : '#aa7548', some.map((i) => box(PLANK + 0.01, 0.2, 18, { at: [at(i), -0.1, 3.5] })))
    }
    this.add(root, '#7a4d2c', [box(WALL.half * 2, 0.3, 0.3, { at: [0, 0.15, WALL.z + 0.15] }), box(WALL.half * 2, 0.32, 0.5, { at: [0, 5.6, WALL.z + 0.3] })])
    // 窗外的雪山
    for (const x of [-9.9, -3.3, 3.3, 9.9]) {
      const y = 3.9, z = WALL.z
      this.add(root, '#bfe0f7', [box(1.9, 1.7, 0.05, { at: [x, y, z + 0.1] })], 0.55)
      this.add(root, '#ffffff', [
        ...([[-0.25, -0.35, 0.75, 1], [0.42, -0.48, 0.6, 0.75]] as const).map(([dx, dy, r, h], i) => placed(new THREE.ConeGeometry(r, h, 4), { at: [x + dx, y + dy, z + 0.13 + i * 0.01], size: [1, 1, 0.03] })),
        box(1.9, 0.12, 0.3, { at: [x, y - 0.95, z + 0.28] }),
      ], 0.5)
      this.add(root, '#f4ead6', [
        ...[0.9, -0.88].map((dy) => box(2.1, 0.14, 0.16, { at: [x, y + dy, z + 0.16] })),
        ...[-1, 0, 1].map((k) => box(k ? 0.14 : 0.08, 1.8, 0.16, { at: [x + k * 0.98, y, z + 0.16] })),
      ], 0.2)
    }
    this.add(root, '#f6f9ff', [drum(DISC, 0.12, 28, { at: [0, -0.02, 0] })], 0.2)
    this.add(root, '#ffc531', [hoop(DISC, 0.06, [0, 0.03, 0])], 0.4)
  }

  /** 後面的人穿哪兩套。 */
  show(outfits: readonly Outfit[]) {
    this.guests.forEach((g, i) => {
      const outfit = outfits[i]
      if (outfit && outfit.id !== g.id) g.view.wear(outfit)
      g.id = outfit?.id ?? ''
    })
  }
  /** narrow 是直拿的畫面。 */
  update(time: number, dt: number, night: number, narrow: boolean) {
    for (const { view, base, stand, id } of this.guests) {
      const x = base.position.x = stand.side * (narrow ? APART.narrow : APART.wide)
      this.pose(view, x, STEP + SOLE, BEHIND, Math.PI * stand.turn + Math.sin(time * 0.5 + x) * 0.06, time, dt, night, !!id)
    }
  }
  private pose(view: SkierView, x: number, y: number, z: number, yaw: number, time: number, dt: number, night: number, visible = true) {
    view.update({ ...standing(view.root.position.clone().set(x, y, z), yaw), visible }, time, dt, night)
  }

  /** 點到後面哪一套；沒有點到是 null。x、y 是畫面上的位置（-1..1）。 */
  hit(camera: THREE.Camera, x: number, y: number) {
    this.ray.setFromCamera(new THREE.Vector2(x, y), camera)
    return this.guests.find(({ id, view }) => id && this.ray.intersectObject(view.root, true).length)?.id ?? null
  }

  /** 替每一套拍一張給卡片用的照片：一套呼叫一次 shoot，這時只有它站在展示台上。 */
  portraits(outfits: readonly Outfit[], camera: THREE.PerspectiveCamera, shoot: (i: number) => void) {
    const [model, other] = this.guests, { x, y, z } = this.root.position
    camera.position.set(x, y + 1.95, z + 6.1)
    camera.lookAt(x, y + 1.78, z)
    camera.updateMatrixWorld()
    this.props.visible = false
    other.view.root.visible = false
    outfits.forEach((outfit, i) => {
      model.view.wear(outfit)
      for (let n = 0; n < 12; n++) this.pose(model.view, 0, SOLE, 0, Math.PI * 0.86, 1, 1 / 30, 0)
      shoot(i)
    })
    this.props.visible = true
    for (const g of this.guests) g.id = ''
  }
}
