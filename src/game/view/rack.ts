import * as THREE from 'three'
import type { Outfit } from '../outfits'
import type { Materials } from './atmosphere'
import { discard } from './discard'
import { merged, placed, type Place } from './models'
import { clothesTexture } from './signs'

/** 兩根柱子離中間多遠、橫桿多高，衣服一件隔多遠 */
const POST = 1.02, RAIL = 1.84, SPACE = 0.61
/** 帽子放在橫桿上面多高 */
const CAP = 2.12
/** 整個衣架多高、多寬，給介面放按鈕用 */
export const RACK = { half: 1.14, high: 2.42 }
/** 衣服自己亮多少：白天、晚上；晚上的雪山很暗，不亮一點看不出顏色 */
const GLOW = { day: 0.06, night: 0.42 }
/** 出發時縮回雪裡要幾秒 */
const TUCK = 0.3
const WOOD = '#9a6238', SNOW = '#f6f9ff'

const drum = (top: number, bottom: number, h: number, sides: number, place: Place) => placed(new THREE.CylinderGeometry(top, bottom, h, sides), place)
const lump = (r: number, place: Place) => placed(new THREE.IcosahedronGeometry(r, 1), place)
const spike = (r: number, h: number, place: Place) => placed(new THREE.ConeGeometry(r, h, 5), place)
const box = (w: number, h: number, d: number, place: Place) => placed(new THREE.BoxGeometry(w, h, d), place)
const SIDES = [-1, 1]

/** 首頁站在人旁邊的木頭衣架：掛著三套還沒穿的造型，下面的木牌寫「換造型」。只有畫面，不擋路；沒有另外放燈。原點在雪面上，正面朝 +z。 */
export class RackView {
  readonly root = new THREE.Group()
  private readonly shared: Materials
  private clothes = new THREE.Group()
  /** 柱子底下的雪堆，留在雪面上 */
  private readonly piles = new THREE.Group()
  private shown = ''
  private readonly glowing: THREE.MeshStandardMaterial[] = []
  /** 擺出來了沒有；收起來時會縮回雪裡 */
  out = false

  constructor(scene: THREE.Scene, shared: Materials) {
    this.shared = shared
    this.root.visible = false
    this.add(this.root, WOOD, [
      // 柱子往下多留一截，斜坡上才不會懸空
      ...SIDES.map((s) => drum(0.05, 0.06, 3, 6, { at: [s * POST, 0.46, 0] })),
      drum(0.045, 0.045, POST * 2 + 0.16, 6, { at: [0, RAIL, 0], turn: [0, 0, Math.PI / 2] }),
      box(1.5, 0.54, 0.08, { at: [0, 0.56, 0.3], turn: [-0.12, 0, 0] }),
      ...SIDES.map((s) => box(0.08, 0.08, 0.42, { at: [s * 0.62, 0.56, 0.12] })),
      box(POST * 2, 0.08, 0.08, { at: [0, 0.56, 0] }),
    ])
    this.add(this.root, SNOW, SIDES.map((s) => lump(0.1, { at: [s * POST, 1.97, 0], size: [1.1, 0.6, 1.1] })))
    this.add(this.piles, SNOW, SIDES.map((s) => lump(0.2, { at: [s * POST, 0.02, 0.04], size: [1.5, 0.6, 1.5] })))
    const face = new THREE.Mesh(new THREE.PlaneGeometry(1.38, 0.43), new THREE.MeshBasicMaterial({ map: clothesTexture() }))
    face.position.set(0, 0.565, 0.345)
    face.rotation.x = -0.12
    this.root.add(face, this.clothes, this.piles)
    scene.add(this.root)
  }
  dispose() { discard(this.root, this.shared) }

  private add(parent: THREE.Object3D, color: string, parts: THREE.BufferGeometry[]) {
    const material = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: GLOW.day, flatShading: true, roughness: 0.9 }), mesh = new THREE.Mesh(merged(parts), material)
    mesh.castShadow = mesh.receiveShadow = true
    this.glowing.push(material)
    parent.add(mesh)
  }

  /** 掛上哪三套。 */
  show(outfits: readonly Outfit[]) {
    const key = outfits.map((o) => o.id).join()
    if (key === this.shown) return
    this.shown = key
    const old = new Set((this.clothes.children as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[]).map((m) => m.material))
    this.glowing.splice(0, Infinity, ...this.glowing.filter((m) => !old.has(m)))
    discard(this.clothes, this.shared)
    this.clothes = new THREE.Group()
    outfits.forEach((o, i) => this.hang(o, (i - (outfits.length - 1) / 2) * SPACE))
    this.root.add(this.clothes)
  }
  private hang({ jacket, trim, accent, hat, lens, hatShape, set }: Outfit, x: number) {
    const add = (color: string, parts: THREE.BufferGeometry[]) => this.add(this.clothes, color, parts)
    add(jacket, [drum(0.15, 0.28, 0.62, 7, { at: [x, 1.38, 0] }), ...SIDES.map((s) => drum(0.085, 0.11, 0.54, 6, { at: [x + s * 0.27, 1.39, 0], turn: [0, 0, s * 0.28] }))])
    add(trim, [drum(0.27, 0.29, 0.09, 7, { at: [x, 1.08, 0] }), ...SIDES.map((s) => lump(0.1, { at: [x + s * 0.35, 1.11, 0] }))])
    add(accent, [drum(0.17, 0.17, 0.11, 8, { at: [x, 1.69, 0] })])
    const crown = lump(0.2, { at: [x, CAP, 0], size: [1.1, 0.9, 1.1] })
    if (set === 'space') {
      add(hat, [lump(0.24, { at: [x, CAP + 0.03, 0] })])
      add(lens, [lump(0.17, { at: [x, CAP + 0.04, 0.12] })])
    } else if (set === 'yeti') {
      add(jacket, [crown, spike(0.07, 0.2, { at: [x, CAP + 0.2, 0] })])
      add('#f4e3b4', SIDES.map((s) => spike(0.055, 0.24, { at: [x + s * 0.21, CAP + 0.14, 0], turn: [0, 0, -s * 0.5] })))
    } else {
      const ears = hatShape === 'fox' ? SIDES.map((s) => spike(0.09, 0.2, { at: [x + s * 0.12, CAP + 0.2, 0] }))
        : hatShape === 'bear' ? SIDES.map((s) => lump(0.085, { at: [x + s * 0.17, CAP + 0.15, 0] }))
          : hatShape === 'bunny' ? SIDES.map((s) => lump(0.07, { at: [x + s * 0.09, CAP + 0.27, 0], size: [0.9, 2.3, 0.7] })) : []
      add(hat, [crown, ...ears])
      add(trim, [drum(0.215, 0.215, 0.09, 8, { at: [x, CAP - 0.1, 0] }), ...(ears.length ? [] : [lump(0.085, { at: [x, CAP + 0.22, 0] })])])
    }
  }

  /** y 是那裡的雪面；斜坡往下太多時柱子露長一點，least 是最低擺在多高，木牌才不會掉到「開始滑」後面。 */
  place(x: number, y: number, z: number, yaw: number, least: number) {
    this.root.position.set(x, Math.max(y, least), z)
    this.piles.position.y = Math.min(0, y - least)
    this.root.rotation.y = yaw
  }
  update(dt: number, night: number) {
    const { root } = this, size = this.out ? 1 : Math.max(0, root.scale.y - dt / TUCK)
    root.visible = size > 0
    // 完全是 0 會算不出法線
    root.scale.setScalar(Math.max(size, 0.001))
    for (const m of this.glowing) m.emissiveIntensity = GLOW.day + (GLOW.night - GLOW.day) * night
  }
  /** 直接收掉，不縮。 */
  stow() {
    this.out = this.root.visible = false
    this.root.scale.setScalar(0.001)
  }
}
