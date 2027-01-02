import * as THREE from 'three'
import { findBoard, type BoardId } from '../carve'
import type { Outfit } from '../outfits'
import type { Materials } from './atmosphere'
import { discard } from './discard'
import { merged, placed } from './models'
import { GLOW, TUCK } from './rack'
import { deckParts } from './snowboard'

/** 插著的板子多寬、多高，以及按鈕掛在多高，給介面用 */
export const STAND = { half: 0.5, high: 2.05, low: 0.56 }
/** 比角色腳下的板子大多少，遠遠的也認得出是什麼 */
const BIGGER = 1.2
const SNOW = '#f6f9ff', BINDING = '#1d3261'

/** 首頁插在人旁邊雪地上的另一種板子：滑雙板時是一塊單板，滑單板時是一對雙板。「換單板」是介面的按鈕（ui/Home.tsx），和衣架上的「換造型」同一種做法。只有畫面，不擋路。原點在雪面上，正面朝 +z。 */
export class StandView {
  readonly root = new THREE.Group()
  private readonly shared: Materials
  private gear = new THREE.Group()
  private shown = ''
  private night = 0
  /** 插在那裡了沒有；收起來時會縮回雪裡 */
  out = false

  constructor(scene: THREE.Scene, shared: Materials) {
    this.shared = shared
    this.root.visible = false
    this.add(this.root, SNOW, placed(new THREE.IcosahedronGeometry(0.34, 1), { size: [1.3, 0.55, 1] }))
    this.root.add(this.gear)
    scene.add(this.root)
  }
  dispose() { discard(this.root, this.shared) }

  private add(parent: THREE.Object3D, color: string, geometry: THREE.BufferGeometry) {
    const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: this.glow, flatShading: true, roughness: 0.85 }))
    mesh.castShadow = mesh.receiveShadow = true
    parent.add(mesh)
  }
  /** 晚上的雪山很暗，自己亮一點才看得出顏色；不能放燈。 */
  private get glow() { return GLOW.day + (GLOW.night - GLOW.day) * this.night }

  /** 插上哪一塊板，顏色照站在旁邊那個人的造型。 */
  show(board: BoardId, { accent, trim, glow = accent }: Outfit) {
    const key = [board, accent, trim, glow].join()
    if (key === this.shown) return
    this.shown = key
    discard(this.gear, this.shared)
    this.gear = new THREE.Group()
    if (findBoard(board).sport === 'board') {
      const deck = new THREE.Group(), colors = { accent, trim, dark: BINDING }
      for (const { slot, geometry } of deckParts(board)) this.add(deck, colors[slot], geometry)
      // 板面朝外立起來，板尾插進雪裡
      deck.rotation.x = Math.PI / 2
      deck.scale.setScalar(BIGGER)
      deck.position.y = -new THREE.Box3().setFromObject(deck).min.y - 0.25
      this.gear.add(deck)
      this.gear.rotation.z = 0.1
    } else for (const s of [-1, 1]) {
      const ski = new THREE.Group()
      this.add(ski, glow, merged([
        placed(new THREE.BoxGeometry(0.17, 2.1, 0.05), { at: [0, 0.72, 0] }),
        placed(new THREE.BoxGeometry(0.17, 0.34, 0.05), { at: [0, 1.9, 0.07], turn: [0.45, 0, 0] }),
      ]))
      this.add(ski, BINDING, placed(new THREE.BoxGeometry(0.19, 0.36, 0.14), { at: [0, 0.95, 0.07] }))
      ski.position.x = s * 0.17
      ski.rotation.z = -s * 0.07
      this.gear.add(ski)
    }
    this.root.add(this.gear)
  }

  place(x: number, y: number, z: number, yaw: number) {
    this.root.position.set(x, y, z)
    this.root.rotation.y = yaw
  }
  update(dt: number, night: number) {
    const { root } = this, size = this.out ? 1 : Math.max(0, root.scale.y - dt / TUCK)
    root.visible = size > 0
    // 完全是 0 會算不出法線
    root.scale.setScalar(Math.max(size, 0.001))
    if (night === this.night) return
    this.night = night
    root.traverse((o) => { if (o instanceof THREE.Mesh) (o.material as THREE.MeshStandardMaterial).emissiveIntensity = this.glow })
  }
  /** 直接收掉，不縮。 */
  stow() {
    this.out = this.root.visible = false
    this.root.scale.setScalar(0.001)
  }
}
