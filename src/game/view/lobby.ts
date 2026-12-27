import * as THREE from 'three'
import { sportOf, type BoardId } from '../carve'
import { BACK, DOOR, FRONT, FURNITURE, HALF_WIDTH, type FurnitureKind, type Lobby } from '../lobby'
import type { Outfit } from '../outfits'
import { clamp, createRandom, damp, lerp } from '../terrain'
import { nightOf, type Look } from '../themes'
import type { Materials } from './atmosphere'
import { discard } from './discard'
import { merged, painted, placed } from './models'
import { signTexture } from './signs'
import { SkierView } from './skier'
import { deckParts } from './snowboard'

/**
 * 飯店大廳的畫面，自己一個場景，所以燈光不會影響雪場。
 * 像娃娃屋一樣從靠鏡頭的這一側看進去，這一側沒有牆，鏡頭永遠不會被擋住。
 */

type Vec3 = [number, number, number]
const HEIGHT = 6.4
/** 窗戶從哪裡到哪裡（x）、多高（y） */
const WINDOWS: [number, number][] = [[-5, -1], [4.3, 10]]
const SILL = 0.9, LINTEL = 4.9
/** 角色在室內要比在雪地上小一點，才和家具相稱 */
const SCALE = 0.98
/** 窗外風景的寬高比 */
const VIEW_ASPECT = 3.2
/** 拍窗外的山時，上下看得到多寬（度）；要裝得下山腳到山頂 */
const VIEW_FOV = 52

const WOOD = '#8a5a3c', DARK_WOOD = '#5d3b2a', CREAM = '#f3e3c8', STONE = '#9a8f8c', DARK = '#26324d'

const box = (color: string, size: Vec3, at: Vec3, turn?: Vec3) => painted(new THREE.BoxGeometry(...size), color, { at, turn })
const tube = (color: string, top: number, bottom: number, height: number, at: Vec3, sides = 10, turn?: Vec3) => painted(new THREE.CylinderGeometry(top, bottom, height, sides), color, { at, turn })
const ball = (color: string, r: number, at: Vec3, detail = 1) => painted(new THREE.IcosahedronGeometry(r, detail), color, { at })

function sofa(length: number, color: string) {
  const cushions = Math.max(1, Math.round(length / 1.3)), each = (length - 0.5) / cushions
  return [
    box(color, [length, 0.42, 1.2], [0, 0.34, 0]), box(color, [length, 0.95, 0.32], [0, 0.8, -0.46]),
    ...[-1, 1].map((s) => box(color, [0.28, 0.55, 1.2], [s * (length / 2 - 0.14), 0.68, 0])),
    ...Array.from({ length: cushions }, (_, i) => box('#fff1d6', [each - 0.05, 0.16, 0.8], [(i - (cushions - 1) / 2) * each, 0.62, 0.12])),
    ...(cushions > 1 ? [box('#e8402f', [0.46, 0.46, 0.16], [-length / 2 + 0.6, 0.9, -0.16], [-0.3, 0.15, 0.1])] : []),
  ]
}

/** 每種家具的形狀，原點在地板上，正面朝 +z。會發光或會動的另外做。 */
const SHAPES: Record<FurnitureKind, () => THREE.BufferGeometry[]> = {
  hearth: () => [
    ...[-1, 1].map((s) => box(STONE, [0.7, 2.1, 1.6], [s * 1.35, 1.05, 0])),
    box(STONE, [2.1, 0.6, 1.6], [0, 1.8, 0]), box('#2b2024', [2.1, 1.5, 0.2], [0, 0.75, -0.6]), box('#6d6462', [3.6, 0.16, 1.8], [0, 0.08, 0]),
    box(DARK_WOOD, [3.7, 0.22, 1.85], [0, 2.2, 0]), box('#b0a5a1', [2.4, HEIGHT - 2.3, 1.1], [0, 2.3 + (HEIGHT - 2.3) / 2, -0.25]),
    // 石塊深淺不一
    ...[[-0.7, 2.9], [0.4, 3.4], [-0.3, 4], [0.7, 4.5], [-0.8, 5]].map(([x, y], i) => box(i % 2 ? '#9a8f8c' : '#bfb5b0', [0.7, 0.36, 0.08], [x, y, 0.32])),
    ...[-0.25, 0.25].map((x) => tube(DARK_WOOD, 0.13, 0.13, 1.2, [x, 0.34, -0.05], 7, [Math.PI / 2, 0, x])),
    tube('#7a5443', 0.13, 0.13, 1.3, [0, 0.56, -0.05], 7, [0, 0.4, Math.PI / 2]),
    // 壁爐架上的擺設
    ball('#2f7f5a', 0.22, [-1.3, 2.52, 0.2]), tube('#e8402f', 0.09, 0.09, 0.4, [1.2, 2.5, 0.2]), tube('#ffc531', 0.09, 0.09, 0.28, [1.45, 2.44, 0.3]),
  ],
  sofa: () => sofa(3, '#b8432f'),
  armchair: () => sofa(1.4, '#2f7f8a'),
  table: () => [
    tube(WOOD, 0.85, 0.85, 0.1, [0, 0.52, 0], 14), tube(DARK_WOOD, 0.12, 0.3, 0.5, [0, 0.25, 0], 8),
    ...([[-0.35, 0.2, '#e8402f'], [0.3, -0.25, '#ffffff'], [0.35, 0.35, '#39a7e0']] as const).flatMap(([x, z, c]) => [
      tube(c, 0.11, 0.09, 0.2, [x, 0.67, z], 9), tube('#6b3f28', 0.09, 0.09, 0.02, [x, 0.775, z], 9), ball('#ffffff', 0.045, [x + 0.02, 0.79, z], 0),
    ]),
  ],
  counter: () => [
    box(WOOD, [4.6, 1.15, 1], [0, 0.58, 0]), box(DARK_WOOD, [4.8, 0.12, 1.2], [0, 1.21, 0]), box(DARK_WOOD, [4.6, 0.16, 1.06], [0, 0.08, 0]),
    ...[-1.7, -0.57, 0.57, 1.7].map((x) => box('#a3704d', [0.95, 0.75, 0.06], [x, 0.62, 0.51])),
    tube('#ffc531', 0.03, 0.14, 0.12, [0.2, 1.33, 0.2]), ball('#ffc531', 0.04, [0.2, 1.42, 0.2], 0),
    box('#ffffff', [0.6, 0.03, 0.42], [-0.8, 1.29, 0.1], [0, 0.2, 0]), tube('#2f7f8a', 0.1, 0.13, 0.3, [1.8, 1.42, -0.1]),
    ...[[-0.06, 0], [0.07, 0.03], [0, -0.07]].map(([x, z], i) => ball(['#ff86a8', '#ffc531', '#ffffff'][i], 0.09, [1.8 + x, 1.68 + i * 0.05, z - 0.1], 0)),
  ],
  shelf: () => [
    box(DARK_WOOD, [4.2, 3.4, 0.5], [0, 1.7, -0.1]),
    // 一格一格的鑰匙
    ...Array.from({ length: 24 }, (_, i) => i).flatMap((i) => {
      const x = (i % 6 - 2.5) * 0.65, y = 1.35 + Math.floor(i / 6) * 0.52
      return [box('#c99a6b', [0.56, 0.43, 0.06], [x, y, 0.15]), ...(i % 5 === 2 ? [] : [box('#ffc531', [0.07, 0.2, 0.04], [x, y - 0.02, 0.2]), ball('#e8402f', 0.05, [x, y + 0.1, 0.21], 0)])]
    }),
  ],
  tree: () => [
    tube(DARK_WOOD, 0.16, 0.2, 0.7, [0, 0.35, 0], 7), tube('#b8432f', 0.45, 0.36, 0.45, [0, 0.23, 0], 10),
    ...[[1.3, 1.7, 1.4], [1.05, 1.6, 2.3], [0.78, 1.4, 3.15], [0.5, 1.1, 3.9]].map(([r, h, y], i) => painted(new THREE.ConeGeometry(r, h, 9), i % 2 ? '#2f7f5a' : '#27704f', { at: [0, y, 0], turn: [0, i * 0.4, 0] })),
    ...([[0.95, 0.75, '#39a7e0', 0.55], [-0.85, 0.8, '#ffc531', 0.45], [0.1, 1.05, '#ff86a8', 0.5]] as const).flatMap(([x, z, c, s]) => [
      box(c, [s, s * 0.8, s], [x, s * 0.4, z], [0, x, 0]), box('#ffffff', [s * 0.2, s * 0.82, s * 1.02], [x, s * 0.4, z], [0, x, 0]),
    ]),
  ],
  rack: () => [
    ...[0.55, 1.5].map((y) => box(DARK_WOOD, [2.6, 0.12, 0.14], [0, y, -0.4])), ...[-1.25, 1.25].map((x) => box(DARK_WOOD, [0.12, 1.7, 0.5], [x, 0.85, -0.3])),
    // 玩家的包裹放在旁邊
    box('#cf955c', [0.72, 0.62, 0.5], [0.75, 0.31, 0.1], [0, 0.2, 0]), box('#e8402f', [0.735, 0.07, 0.52], [0.75, 0.3, 0.1], [0, 0.2, 0]),
  ],
  bench: () => [box(WOOD, [2.8, 0.14, 0.9], [0, 0.55, 0]), ...[-1.15, 1.15].map((x) => box(DARK_WOOD, [0.16, 0.5, 0.8], [x, 0.25, 0])), box('#5b7fc4', [1.2, 0.1, 0.84], [-0.6, 0.66, 0])],
  plant: () => [
    tube('#ffffff', 0.36, 0.27, 0.55, [0, 0.28, 0], 9),
    ...[0, 1, 2, 3, 4, 5].map((i) => painted(new THREE.ConeGeometry(0.17, 1.2, 4), i % 2 ? '#3f9a5f' : '#2f7f5a', { at: [Math.sin(i * 1.05) * 0.28, 1.05 + (i % 3) * 0.12, Math.cos(i * 1.05) * 0.28], turn: [Math.cos(i * 1.05) * 0.4, 0, -Math.sin(i * 1.05) * 0.4] })),
  ],
  lamp: () => [tube(DARK_WOOD, 0.28, 0.32, 0.08, [0, 0.04, 0]), tube(DARK_WOOD, 0.04, 0.04, 2.3, [0, 1.15, 0], 6)],
}

const pictureVertex = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`
/** 照片已經是螢幕上的顏色，直接照樣畫出來。 */
const pictureFragment = /* glsl */ `uniform sampler2D map; varying vec2 vUv; void main() { gl_FragColor = vec4(texture2D(map, vUv).rgb, 1.0); }`

export class LobbyView {
  private readonly scene = new THREE.Scene()
  /** 整個大廳，離開雪場時一起清掉 */
  private readonly root = new THREE.Group()
  private readonly shared: Materials
  private readonly camera = new THREE.PerspectiveCamera(40, 1, 0.3, 90)
  private readonly skier = new SkierView()
  private readonly paint = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9 })
  private readonly ambient = new THREE.HemisphereLight('#ffe9cf', '#8a6248', 1.5)
  private readonly key = new THREE.DirectionalLight('#fff0dc', 1.7)
  private readonly fire = new THREE.PointLight('#ff8a3b', 40, 13, 1.7)
  private readonly flames: THREE.Mesh[] = []
  private readonly bulbs: THREE.MeshBasicMaterial[] = []
  private readonly doors: THREE.Mesh[] = []
  /** 玩家的雪板靠在架子上，顏色跟著造型 */
  private readonly own = new THREE.Group()
  private readonly ownColors = Object.fromEntries((['accent', 'trim', 'dark'] as const).map((slot) => [slot, new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.9, color: DARK })])) as Record<'accent' | 'trim' | 'dark', THREE.MeshStandardMaterial>
  private hung: BoardId | null = null
  private readonly picture = { map: { value: null as THREE.Texture | null } }
  private readonly flakes: THREE.InstancedMesh
  private readonly at = new THREE.Vector3()
  private readonly eye = new THREE.Vector3()
  private readonly look = new THREE.Vector3()
  private readonly dummy = new THREE.Object3D()
  private ajar = 0
  /** 0 是看整個大廳，1 是看自己的正面 */
  private close = 0
  private night = 0

  constructor(shared: Materials, name: string) {
    this.shared = shared
    this.scene.background = new THREE.Color('#2a1c18')
    this.scene.add(this.root)
    this.key.position.set(-5, 13, 9)
    this.key.castShadow = true
    this.key.shadow.mapSize.set(1024, 1024)
    this.key.shadow.bias = -0.0008
    this.key.shadow.normalBias = 0.04
    Object.assign(this.key.shadow.camera, { left: -14, right: 14, top: 12, bottom: -12, near: 1, far: 32 })
    this.fire.position.set(1.6, 1.1, -4.9)
    this.skier.root.scale.setScalar(SCALE)
    this.root.add(this.ambient, this.key, this.key.target, this.fire, this.skier.root)

    this.build()
    this.addGlowing()
    this.addSigns(name)
    this.root.add(this.scenery())
    this.flakes = this.addFlakes()
  }

  private add(geometry: THREE.BufferGeometry, material: THREE.Material, shadow = true) {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.castShadow = mesh.receiveShadow = shadow
    this.root.add(mesh)
    return mesh
  }

  /** 房間和家具全部合併成一個網格。 */
  private build() {
    const parts: THREE.BufferGeometry[] = [], random = createRandom(5)
    // 木地板：一條一條，深淺稍微不同
    const boards = ['#b98458', '#c18d60', '#b17c51', '#c69467']
    for (let x = -HALF_WIDTH; x < HALF_WIDTH; x++) {
      let z = BACK - random() * 3
      while (z < FRONT + 4) {
        const length = 2.6 + random() * 2
        parts.push(box(boards[Math.floor(random() * 4)], [0.97, 0.1, length - 0.03], [x + 0.5, -0.05, z + length / 2]))
        z += length
      }
    }
    parts.push(box('#7d5236', [HALF_WIDTH * 2, 0.1, FRONT + 5 - BACK], [0, -0.1, (FRONT + 4 + BACK) / 2]))
    // 地毯
    for (const [r, color, y] of [[3.1, '#a8392b', 0.01], [2.75, '#f3e3c8', 0.02], [2.45, '#b8432f', 0.03], [1.2, '#e8a04a', 0.04]] as const) parts.push(tube(color, r, r, 0.02, [1.6, y, -2.4], 28))
    parts.push(box('#3f6f8a', [2.5, 0.03, 1.7], [DOOR.x, 0.015, BACK + 1.1]), box('#5b8fb0', [2.2, 0.03, 1.4], [DOOR.x, 0.025, BACK + 1.1]))

    // 面向雪山的牆：門和窗戶挖空，下半是木板、上半是灰泥
    const gaps = [[DOOR.x - DOOR.width / 2, DOOR.x + DOOR.width / 2, 0, 3.3] as const, ...WINDOWS.map(([a, b]) => [a, b, SILL, LINTEL] as const)]
    const wall = (x0: number, x1: number, y0: number, y1: number) => {
      const middle = clamp(1.3, y0, y1)
      if (middle > y0) parts.push(box(WOOD, [x1 - x0, middle - y0, 0.3], [(x0 + x1) / 2, (y0 + middle) / 2, BACK - 0.15]))
      if (y1 > middle) parts.push(box(CREAM, [x1 - x0, y1 - middle, 0.26], [(x0 + x1) / 2, (middle + y1) / 2, BACK - 0.15]))
    }
    let from = -HALF_WIDTH
    for (const [a, b, low, high] of gaps) {
      wall(from, a, 0, HEIGHT)
      if (low) wall(a, b, 0, low)
      wall(a, b, high, HEIGHT)
      // 窗框與窗格
      const w = b - a, h = high - low, x = (a + b) / 2, panes = low ? Math.round(w / 1.9) : 0
      parts.push(...[a, b].map((e) => box(DARK_WOOD, [0.18, h + 0.18, 0.42], [e, low + h / 2, BACK - 0.13])), box(DARK_WOOD, [w + 0.2, 0.18, 0.42], [x, high, BACK - 0.13]))
      if (low) parts.push(box(DARK_WOOD, [w + 0.4, 0.14, 0.6], [x, low, BACK]), box(DARK_WOOD, [w, 0.09, 0.12], [x, low + h * 0.72, BACK - 0.13]))
      for (let i = 1; i < panes; i++) parts.push(box(DARK_WOOD, [0.09, h, 0.12], [a + (w * i) / panes, low + h / 2, BACK - 0.13]))
      // 窗簾
      if (low) parts.push(...[a, b].flatMap((e, s) => [0, 1, 2].map((i) => box(i % 2 ? '#b8432f' : '#c9553f', [0.2, h + 0.5, 0.16], [e + (s ? 1 : -1) * (0.02 + i * 0.17), low + h / 2 - 0.1, BACK + 0.14]))), box('#ffc531', [w + 1.1, 0.1, 0.1], [x, high + 0.22, BACK + 0.16]))
      from = b
    }
    wall(from, HALF_WIDTH, 0, HEIGHT)
    // 左右兩面牆
    const depth = FRONT + 5 - BACK, z = BACK + depth / 2
    for (const s of [-1, 1]) {
      parts.push(
        box(CREAM, [0.3, HEIGHT, depth], [s * (HALF_WIDTH + 0.15), HEIGHT / 2, z]), box(WOOD, [0.1, 1.3, depth], [s * (HALF_WIDTH - 0.02), 0.65, z]),
        box(DARK_WOOD, [0.18, 0.12, depth], [s * (HALF_WIDTH - 0.04), 1.32, z]),
      )
      for (let i = 0; i < 5; i++) parts.push(box(DARK_WOOD, [0.34, HEIGHT, 0.3], [s * HALF_WIDTH, HEIGHT / 2, BACK + 0.1 + i * 4.2]))
    }
    parts.push(box(DARK_WOOD, [HALF_WIDTH * 2, 0.4, 0.5], [0, HEIGHT - 0.1, BACK + 0.1]))
    // 左邊牆上的畫：雪山和太陽
    parts.push(
      box(DARK_WOOD, [0.12, 1.7, 2.5], [0.12 - HALF_WIDTH, 3.4, 0.2]), box('#8fc7f0', [0.06, 1.45, 2.25], [0.18 - HALF_WIDTH, 3.4, 0.2]),
      ...([[0.7, 0.65, '#ffffff'], [-0.4, 0.8, '#dbeaff']] as const).map(([dz, r, c]) => painted(new THREE.ConeGeometry(r, r * 1.4, 3), c, { at: [0.22 - HALF_WIDTH, 2.68 + r * 0.7, 0.2 + dz], size: [0.08, 1, 1] })),
      painted(new THREE.SphereGeometry(0.2, 10, 8), '#ffc531', { at: [0.23 - HALF_WIDTH, 3.8, -0.6], size: [0.2, 1, 1] }),
    )

    for (const f of FURNITURE) {
      const turned = new THREE.Matrix4().makeRotationY((f.turn * Math.PI) / 2).setPosition(f.x, 0, f.z)
      parts.push(...SHAPES[f.kind]().map((g) => g.applyMatrix4(turned)))
    }
    this.add(merged(parts), this.paint)

    const rack = FURNITURE.find((f) => f.kind === 'rack')!
    this.own.position.set(rack.x - 0.12, 1.06, rack.z + 0.5)
    this.own.rotation.z = 0.12
    this.root.add(this.own)

    // 玻璃拉門，走近會自己打開
    for (const s of [-1, 1]) {
      const width = DOOR.width / 2
      const leaf = this.add(merged([
        ...[-1, 1].map((e) => box(DARK_WOOD, [0.12, 3.2, 0.1], [e * (width / 2 - 0.06), 1.6, 0])),
        ...[0.12, 1.1, 3.14].map((y) => box(DARK_WOOD, [width, 0.14, 0.1], [0, y, 0])), box('#ffc531', [0.07, 0.6, 0.16], [-s * (width / 2 - 0.2), 1.5, 0.02]),
      ]), this.paint)
      leaf.position.set(DOOR.x + s * width / 2, 0, BACK - 0.2)
      this.doors.push(leaf)
    }
  }

  /** 火、燈泡和燈罩：自己會亮，不受燈光影響。 */
  private addGlowing() {
    const hearth = FURNITURE.find((f) => f.kind === 'hearth')!, tree = FURNITURE.find((f) => f.kind === 'tree')!, lamp = FURNITURE.find((f) => f.kind === 'lamp')!
    const glow = (color: string) => new THREE.MeshBasicMaterial({ color })
    for (const [x, r, h, color] of [[-0.42, 0.26, 0.85, '#ff6a2b'], [0.4, 0.28, 0.95, '#ff6a2b'], [0, 0.36, 1.2, '#ff8a2b'], [0.02, 0.2, 0.75, '#ffd257']] as const) {
      const flame = this.add(placed(new THREE.ConeGeometry(r, h, 6), { at: [0, h / 2, 0] }), glow(color), false)
      flame.position.set(hearth.x + x, 0.55, hearth.z + (color === '#ffd257' ? 0.3 : 0.05))
      this.flames.push(flame)
    }
    // 聖誕樹上的燈分兩組，輪流亮
    const colors = ['#ffd257', '#ff6a5c', '#7fd4ff']
    colors.forEach((color, n) => {
      const spots = Array.from({ length: 12 }, (_, i) => {
        const k = i * 3 + n, t = k / 36, y = 0.95 + t * 3.1, r = lerp(1.22, 0.32, t) * (0.9 + 0.1 * Math.cos(k)), a = k * 2.4
        return placed(new THREE.IcosahedronGeometry(0.075, 0), { at: [tree.x + Math.sin(a) * r, y, tree.z + Math.cos(a) * r] })
      })
      const material = glow(color)
      this.bulbs.push(material)
      this.add(merged(spots), material, false)
    })
    this.add(merged([0, Math.PI / 5].map((a) => placed(new THREE.CylinderGeometry(0.3, 0.3, 0.12, 5), { at: [tree.x, 4.6, tree.z], turn: [Math.PI / 2, a, 0] }))), glow('#ffc531'), false)
    this.add(placed(new THREE.CylinderGeometry(0.3, 0.5, 0.6, 10), { at: [lamp.x, 2.45, lamp.z] }), glow('#ffe1a3'), false)
    // 掛在牆上的一串小燈
    const string = Array.from({ length: 34 }, (_, i) => placed(new THREE.IcosahedronGeometry(0.07, 0), { at: [-10.6 + i * 0.64, HEIGHT - 0.55 - Math.abs(Math.sin((i / 34) * Math.PI * 5)) * 0.42, BACK + 0.35] }))
    this.add(merged(string), glow('#ffdf8a'), false)
  }

  private addSigns(name: string) {
    const board = (map: THREE.Texture, width: number, at: Vec3) => {
      this.add(box(DARK_WOOD, [width + 0.16, width * 0.375 + 0.16, 0.1], [at[0], at[1], at[2] - 0.07]), this.paint)
      const face = this.add(new THREE.PlaneGeometry(width, width * 0.375), new THREE.MeshBasicMaterial({ map }), false)
      face.position.set(...at)
    }
    board(signTexture('出口', '往滑雪場', '#1c9c56'), 2, [DOOR.x, 4.1, BACK + 0.12])
    board(signTexture(name, 'ロビー　LOBBY', '#c25a0a'), 2, [1.6, 3.35, BACK + 1.4])
    board(signTexture('櫃台', 'フロント　FRONT', '#8a5a3c'), 1.9, [9.8, 4.4, 1.6])
  }

  /** 窗外的風景；比窗戶遠一段距離，走動時會稍微移動。 */
  private scenery() {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(33, 33 / VIEW_ASPECT), new THREE.ShaderMaterial({ uniforms: this.picture, vertexShader: pictureVertex, fragmentShader: pictureFragment }))
    mesh.position.set(0, 1.9, BACK - 6)
    return mesh
  }

  private addFlakes() {
    const mesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.045), new THREE.MeshBasicMaterial({ color: '#ffffff' }), 130)
    mesh.frustumCulled = false
    this.root.add(mesh)
    return mesh
  }

  wear(outfit: Outfit, board: BoardId) {
    this.skier.wear(outfit)
    this.ownColors.accent.color.set(outfit.accent)
    this.ownColors.trim.color.set(outfit.trim)
    if (board === this.hung) return
    this.hung = board
    for (const mesh of [...this.own.children] as THREE.Mesh[]) {
      mesh.geometry.dispose()
      this.own.remove(mesh)
    }
    // 單板的板面朝外、板頭朝上
    const parts = sportOf(board) === 'board'
      ? deckParts(board).map(({ slot, geometry }) => ({ slot, geometry: placed(placed(geometry, { turn: [Math.PI / 2, 0, 0], size: 1.12 }), { turn: [0, Math.PI / 2, 0] }) }))
      : [{ slot: 'accent' as const, geometry: merged([-0.15, 0.15].map((z) => placed(new THREE.BoxGeometry(0.05, 2.1, 0.17), { at: [0, 0, z] }))) }]
    for (const { slot, geometry } of parts) {
      const mesh = new THREE.Mesh(geometry, this.ownColors[slot])
      mesh.castShadow = mesh.receiveShadow = true
      this.own.add(mesh)
    }
  }

  dispose() {
    this.picture.map.value?.dispose()
    this.key.dispose()
    discard(this.root, this.shared)
  }

  compile(renderer: THREE.WebGLRenderer) { return renderer.compileAsync(this.scene, this.camera) }

  /** 走進來的瞬間，鏡頭直接到位。 */
  enter(lobby: Lobby) {
    this.close = this.ajar = 0
    this.animate(lobby, 0, 0, false)
    this.frame(lobby, 1)
  }

  /** 拍下窗外的雪場：先照一般的方式畫在螢幕上，再複製成貼圖，這樣不用另外編譯著色器。 */
  photograph(renderer: THREE.WebGLRenderer, at: THREE.Vector3, heading: number, paint: (camera: THREE.PerspectiveCamera) => void) {
    // 畫面是滿版的，只取中間橫的一條
    const camera = new THREE.PerspectiveCamera(20, innerWidth / Math.max(1, innerHeight), 1, 14000)
    const strip = Math.min(1, camera.aspect / VIEW_ASPECT)
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(VIEW_FOV / 2)) / strip))
    camera.position.set(at.x, at.y + 11, at.z)
    camera.lookAt(at.x + Math.sin(heading) * 100, at.y + 11 + 17, at.z - Math.cos(heading) * 100)
    camera.updateProjectionMatrix()
    paint(camera)

    const size = renderer.getDrawingBufferSize(new THREE.Vector2())
    const height = Math.floor(size.y * strip), width = Math.min(size.x, height * VIEW_ASPECT)
    this.picture.map.value?.dispose()
    const texture = new THREE.FramebufferTexture(width, height)
    texture.minFilter = texture.magFilter = THREE.LinearFilter
    renderer.copyFramebufferToTexture(texture, new THREE.Vector2(Math.floor((size.x - width) / 2), Math.floor((size.y - height) / 2)))
    this.picture.map.value = texture
  }

  animate(lobby: Lobby, dt: number, time: number, close: boolean) {
    const { dummy } = this
    this.at.set(lobby.x, lobby.y, lobby.z)
    // 看自己時轉過來面向鏡頭
    this.close = damp(this.close, close ? 1 : 0, 7, dt)
    const turn = Math.PI - lobby.heading
    this.skier.update({
      position: this.at, yaw: -lobby.heading - Math.atan2(Math.sin(turn), Math.cos(turn)) * this.close, pitch: 0, lean: 0, crouch: 0, air: lobby.y > 0.05 ? 0.6 : 0, spin: 0, flip: 0, tumble: 0,
      speed: lobby.speed, visible: true, walk: { stride: lobby.stride, pace: clamp(lobby.speed / 3, 0, 1) },
    }, time, dt, this.night)

    this.flames.forEach((f, i) => {
      f.scale.set(1 + Math.sin(time * 9 + i * 2) * 0.12, 1 + Math.sin(time * 13 + i * 1.7) * 0.16 + Math.sin(time * 7.3 + i) * 0.12, 1)
      f.rotation.y = time * 1.5 + i
    })
    this.fire.intensity = 40 + Math.sin(time * 11) * 4 + Math.sin(time * 17.3) * 5
    this.bulbs.forEach((m, i) => {
      if (m.userData.color === undefined) m.userData.color = m.color.clone()
      m.color.copy(m.userData.color as THREE.Color).multiplyScalar(0.62 + 0.38 * Math.sin(time * 2.4 + i * 2.1))
    })
    this.ajar = damp(this.ajar, lobby.atDoor ? 1 : 0, 6, dt)
    this.doors.forEach((d, i) => { d.position.x = DOOR.x + (i ? 1 : -1) * (DOOR.width / 4 + this.ajar * DOOR.width * 0.44) })
    for (let i = 0; i < this.flakes.count; i++) {
      const fall = (time * (0.5 + (i % 7) * 0.07) + i * 1.37) % 8
      dummy.position.set(((i * 7.31) % 30) - 15 + Math.sin(time * 0.7 + i) * 0.3, 6 - fall, BACK - 0.8 - (i % 5) * 0.8)
      dummy.updateMatrix()
      this.flakes.setMatrixAt(i, dummy.matrix)
    }
    this.flakes.instanceMatrix.needsUpdate = true

    this.frame(lobby, 1 - Math.exp(-5 * dt))
  }

  /** 鏡頭留在靠外的這一側，跟著人稍微移動；窄視窗要退遠一點。 */
  private frame(lobby: Lobby, follow: number) {
    const back = lerp(13.2, 10.6, clamp((this.camera.aspect - 1.2) / 0.6, 0, 1))
    this.eye.lerp(this.at.set(lobby.x * 0.62, 4.7, lobby.z * 0.55 + back), follow)
    this.look.lerp(this.at.set(lobby.x * 0.78, 1.5, lobby.z * 0.6 - 1.2), follow)
    const { camera, close } = this
    // 從沒有牆的這一側靠近，比沙發椅背高一點，才不會被家具擋住
    camera.position.copy(this.eye).lerp(this.at.set(lobby.x, 2.25, lobby.z + 4), close)
    camera.lookAt(this.at.set(lobby.x, 1.25, lobby.z).lerp(this.look, 1 - close))
  }

  draw(renderer: THREE.WebGLRenderer, look: Look) {
    const { camera } = this, aspect = innerWidth / Math.max(1, innerHeight)
    if (camera.aspect !== aspect) {
      camera.aspect = aspect
      camera.updateProjectionMatrix()
    }
    // 天黑後室內的光比較暗、比較黃，爐火更明顯
    this.night = nightOf(look)
    const { lamps } = look.current
    this.ambient.intensity = lerp(1.7, 1.15, lamps)
    this.key.intensity = lerp(1.9, 1.25, lamps)
    renderer.setViewport(0, 0, innerWidth, innerHeight)
    renderer.setScissorTest(false)
    renderer.render(this.scene, camera)
  }
}
