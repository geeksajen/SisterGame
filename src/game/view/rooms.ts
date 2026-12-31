import * as THREE from 'three'
import type { Lobby } from '../lobby'
import { doorway, perchesOf, ROOMS, type CosyKind, type Door, type Furniture, type Room, type RoomId } from '../rooms'
import { clamp, createRandom, damp } from '../terrain'
import { blob, box, capybara, cloud, DARK_WOOD, duck, moved, puppyHead, SHAPES, tit, tube, WOOD, type Vec3 } from './furniture'
import { merged, painted, placed } from './models'
import { signTexture } from './signs'
import { say } from '../../text'

/** 大耳狗的房間、長尾山雀的房間和露天溫泉的畫面。第一次走進去時才建。 */

type Parts = THREE.BufferGeometry[]
/** 溫泉的水面多高 */
const WATER = 0.52
const DOOR_HEIGHT = 2.6

/** 每種房間的門板長什麼樣子；門面朝 +z，寬 w。 */
function leafOf(to: RoomId, w: number): Parts {
  const h = DOOR_HEIGHT, panel = (color: string) => box(color, [w, h, 0.08], [0, h / 2, 0])
  const handle = box('#ffc531', [0.07, 0.42, 0.1], [w / 2 - 0.2, 1.15, 0.05])
  if (to === 'puppy') return [panel('#6fb7ee'), ...cloud([0, 0.55, 0.06], 0.72, '#ffffff', 0.12), ...cloud([0.3, 2.3, 0.06], 0.36, '#ffffff', 0.12), ...moved(puppyHead(), [0, 1.55, 0.05], 0.46).map((g) => g.scale(1, 1, 0.32).translate(0, 0, 0.06)), handle]
  if (to === 'bird') return [panel('#efe6d8'), ...[-0.62, 0.1, 0.55].flatMap((x, i) => [box('#ffffff', [0.17, h, 0.02], [x, h / 2, 0.05]), ...[0.3, 0.9, 1.6, 2.2].map((y) => box('#4a4140', [0.1, 0.03, 0.02], [x + 0.03, y + i * 0.17, 0.065]))]), ...moved(tit(), [-0.05, 1.05, 0.02], 0.72).map((g) => g.scale(1, 1, 0.35).translate(0, 0, 0.05)), handle]
  const bars = [-0.3, 0, 0.3].map((k) => box(DARK_WOOD, [0.05, h, 0.1], [k * w, h / 2, 0.01])), rails = [0.05, 0.9, 1.7, h - 0.05].map((y) => box(DARK_WOOD, [w, 0.08, 0.1], [0, y, 0.01]))
  return [panel(to === 'onsen' ? '#f7efdc' : '#c99a6b'), ...bars, ...rails]
}
/** 溫泉門口的暖簾，中間是溫泉的記號。 */
const noren = (w: number): Parts => [
  tube(DARK_WOOD, 0.04, 0.04, w + 0.5, [0, 2.66, 0.44], 7, [0, 0, Math.PI / 2]), ...[-1, 0, 1].map((k) => box(k ? '#2f5fa8' : '#3569b5', [w / 3 - 0.03, 0.86, 0.03], [(k * w) / 3, 2.2, 0.44])),
  painted(new THREE.TorusGeometry(0.2, 0.032, 6, 16, Math.PI * 1.25), '#ffffff', { at: [0, 2.06, 0.47], turn: [0, 0, Math.PI * 0.875], size: [1.15, 0.72, 0.5] }),
  ...[-0.1, 0, 0.1].map((x, i) => box('#ffffff', [0.034, i === 1 ? 0.32 : 0.25, 0.02], [x, 2.28, 0.465], [0, 0, 0.12])),
]

/** 左右兩面牆上的門：走近會往旁邊滑開，露出另一邊的燈光。 */
export class SideDoor {
  readonly root = new THREE.Group()
  readonly door: Door
  private readonly leaf: THREE.Mesh
  private open = 0

  constructor(room: Room, door: Door, paint: THREE.Material) {
    this.door = door
    const to = door.to as RoomId, w = door.width, { x, z, heading } = doorway(room, door)
    this.root.position.set(x, 0, z)
    this.root.rotation.y = Math.PI - heading
    const frame = new THREE.Mesh(merged([
      ...[-1, 1].map((s) => box(DARK_WOOD, [0.16, DOOR_HEIGHT + 0.1, 0.52], [s * (w / 2 + 0.06), DOOR_HEIGHT / 2, 0.12])), box(DARK_WOOD, [w + 0.3, 0.18, 0.56], [0, DOOR_HEIGHT + 0.08, 0.12]),
      box(ROOMS[to].color, [w - 0.2, 0.03, 0.9], [0, 0.03, 0.85]), ...(to === 'onsen' ? noren(w) : []),
    ]), paint)
    const beyond = new THREE.Mesh(placed(new THREE.PlaneGeometry(w, DOOR_HEIGHT), { at: [0, DOOR_HEIGHT / 2, 0.15] }), new THREE.MeshBasicMaterial({ color: '#ffe2ae' }))
    this.leaf = new THREE.Mesh(merged(leafOf(to, w)), paint)
    this.leaf.position.z = 0.24
    frame.castShadow = frame.receiveShadow = this.leaf.receiveShadow = true
    this.root.add(frame, beyond, this.leaf)
  }

  slide(near: Door | null, dt: number) {
    this.open = damp(this.open, near === this.door ? 1 : 0, 7, dt)
    // 往遠離鏡頭的那一邊滑開
    this.leaf.position.x = this.open * this.door.width * (this.door.wall === 'left' ? 0.86 : -0.86)
  }
}

/** 掛在牆上、門旁邊的門牌，面向鏡頭。 */
export function doorSign(id: RoomId, name: string, at: Vec3, width: number, paint: THREE.Material) {
  const group = new THREE.Group(), face = new THREE.Mesh(new THREE.PlaneGeometry(width, width * 0.375), new THREE.MeshBasicMaterial({ map: signTexture(name, ROOMS[id].ja, ROOMS[id].color) }))
  group.add(new THREE.Mesh(box(DARK_WOOD, [width + 0.14, width * 0.375 + 0.14, 0.1], [0, 0, -0.07]), paint), face)
  group.position.set(...at)
  return group
}

interface Shell {
  height: number
  /** 地板、牆的上下兩半、木條 */
  floor: readonly string[]
  wall: string
  low: string
  trim: string
  windows: readonly [number, number][]
  curtain?: readonly [string, string]
}
const SILL = 1.62, LINTEL = 3.8, RAIL = 1.15

/** 地板和三面牆，靠鏡頭的那一面不用做。 */
function shell({ half, back, front }: Room, { height, floor, wall, low, trim, windows, curtain }: Shell): Parts {
  const parts: Parts = [], random = createRandom(9), depth = front + 5 - back, middle = back + depth / 2
  for (let x = -half; x < half - 0.01; x++) {
    let z = back - random() * 2
    while (z < front + 4) {
      const length = 1.8 + random() * 1.6
      parts.push(box(floor[Math.floor(random() * floor.length)], [0.98, 0.1, length - 0.02], [x + 0.5, -0.05, z + length / 2]))
      z += length
    }
  }
  const panel = (x0: number, x1: number, y0: number, y1: number) => {
    const split = clamp(RAIL, y0, y1)
    if (split > y0) parts.push(box(low, [x1 - x0, split - y0, 0.3], [(x0 + x1) / 2, (y0 + split) / 2, back - 0.15]))
    if (y1 > split) parts.push(box(wall, [x1 - x0, y1 - split, 0.26], [(x0 + x1) / 2, (split + y1) / 2, back - 0.15]))
  }
  let from = -half
  for (const [a, b] of windows) {
    const w = b - a, x = (a + b) / 2, h = LINTEL - SILL
    panel(from, a, 0, height)
    panel(a, b, 0, SILL)
    panel(a, b, LINTEL, height)
    parts.push(...[a, b, x].map((e, i) => box(trim, [i === 2 ? 0.07 : 0.14, h + 0.14, i === 2 ? 0.12 : 0.36], [e, SILL + h / 2, back - 0.12])), ...[SILL, LINTEL].map((y) => box(trim, [w + 0.3, 0.13, 0.46], [x, y, back - 0.06])), box(trim, [w, 0.07, 0.12], [x, SILL + h * 0.55, back - 0.12]))
    if (curtain) parts.push(...[a, b].flatMap((e, s) => [0, 1, 2].map((i) => box(curtain[i % 2], [0.17, h + 0.35, 0.12], [e + (s ? 1 : -1) * (0.06 + i * 0.14), SILL + h / 2, back + 0.1]))), box(trim, [w + 1, 0.07, 0.07], [x, LINTEL + 0.2, back + 0.14]))
    from = b
  }
  panel(from, half, 0, height)
  parts.push(box(trim, [half * 2, 0.1, 0.1], [0, RAIL, back + 0.03]), box(trim, [half * 2, 0.2, 0.2], [0, height - 0.1, back + 0.05]))
  for (const s of [-1, 1]) parts.push(box(wall, [0.3, height, depth + 0.4], [s * (half + 0.15), height / 2, middle - 0.2]), box(low, [0.1, RAIL, depth], [s * (half - 0.01), RAIL / 2, middle]), box(trim, [0.16, 0.1, depth], [s * (half - 0.02), RAIL, middle]))
  return parts
}

/** 五角星，厚度朝 z。 */
const star = (r: number, at: Vec3, turn = 0) => {
  const shape = new THREE.Shape(Array.from({ length: 10 }, (_, i) => new THREE.Vector2(Math.sin((i * Math.PI) / 5) * (i % 2 ? r * 0.46 : r), Math.cos((i * Math.PI) / 5) * (i % 2 ? r * 0.46 : r))))
  return placed(new THREE.ExtrudeGeometry(shape, { depth: r * 0.3, bevelEnabled: false }), { at, turn: [0, 0, turn] })
}

/** 布置好的一個房間。 */
export class RoomView {
  readonly root = new THREE.Group()
  /** 房間裡的小燈 */
  lamp = { at: new THREE.Vector3(0, 2, 0), color: '#ffd9a0', power: 14 }
  /** 大燈的顏色：從上面來的、從地板反射的、直射的 */
  tint = { sky: '#ffffff', ground: '#a9c4dc', key: '#ffffff' }
  private readonly room: Room<CosyKind>
  private readonly paint: THREE.Material
  private readonly doors: SideDoor[]
  private readonly moves: ((time: number, dt: number, lobby: Lobby) => void)[] = []

  constructor(id: Exclude<RoomId, 'lobby'>, paint: THREE.Material) {
    this.room = ROOMS[id]
    this.paint = paint
    this.doors = this.room.doors.map((d) => new SideDoor(this.room, d, paint))
    this.root.add(...this.doors.map((d) => d.root))
    const { half, doors: [exit] } = this.room
    this.root.add(doorSign('lobby', say.signs.toLobby, [half - 0.95, 3.2, exit.at - 0.2], 1.5, paint))
    this[id]()
  }

  animate(lobby: Lobby, time: number, dt: number) {
    for (const d of this.doors) d.slide(lobby.door, dt)
    for (const move of this.moves) move(time, dt, lobby)
  }

  private add(parts: Parts, material: THREE.Material = this.paint, shadow = true) {
    const mesh = new THREE.Mesh(merged(parts), material)
    mesh.castShadow = mesh.receiveShadow = shadow
    this.root.add(mesh)
    return mesh
  }
  /** 自己會亮的東西 */
  private glow(color: string, parts: Parts) { return this.add(parts, new THREE.MeshBasicMaterial({ color }), false) }
  private find(kind: CosyKind) { return this.room.furniture.find((f) => f.kind === kind)! }
  private stand({ kind, x, z, turn }: Furniture<CosyKind>) { return moved(SHAPES[kind](), [x, 0, z], 1, [0, (turn * Math.PI) / 2, 0]) }

  /** 被子：沒有人時是平的，有人躺進去就鼓起來。 */
  private quilt(bed: Furniture<CosyKind>, color: string, edge: string, flat: Parts) {
    const { x, z } = perchesOf(bed)[0]
    this.add(moved(flat, [bed.x, 0, bed.z]))
    const bump = this.add([blob(color, 1, [0, 0, 0], [0.82, 0.6, 1.08], 3), blob(edge, 1, [0, 0.02, -0.12], [0.8, 0.585, 1.03], 3)])
    // 鳥巢的邊比較高，被子要收在裡面
    bump.position.set(x, 0.6, z - (bed.kind === 'nestbed' ? 0.77 : 0.62))
    this.moves.push((time, _, lobby) => {
      const k = lobby.rest?.how === 'lie' ? lobby.ease : 0
      bump.visible = k > 0.02
      bump.scale.set(1, k * (1 + Math.sin(time * 1.7) * 0.025), 1)
    })
  }

  // ---- 大耳狗的房間：藍色的牆、雲和小狗 ----
  private puppy() {
    const { room } = this, { half, back } = room, white = '#ffffff'
    const plush = this.find('plush'), others = room.furniture.filter((f) => f !== plush)
    this.add([
      ...shell(room, { height: 5.6, floor: ['#f3e6d3', '#efdfc8', '#f7ecdb'], wall: '#7cc6ff', low: '#4a9fec', trim: white, windows: [[-0.1, 3.5]], curtain: ['#ffffff', '#dff0ff'] }),
      ...others.flatMap((f) => this.stand(f)),
      // 牆上的雲
      ...cloud([-4.4, 4.7, back + 0.06], 0.8, white, 0.12), ...cloud([-1.5, 4.55, back + 0.06], 0.62, white, 0.12), ...cloud([4.5, 4.4, back + 0.06], 0.72, white, 0.12), ...cloud([-1.5, 2.6, back + 0.06], 0.42, white, 0.12),
      ...[-1, 1].flatMap((s) => [[-2, 3.6], [0.6, 4.3], [3.4, 3.9]].flatMap(([z, y]) => moved(cloud([0, 0, 0], 0.7, white, 0.12), [s * (half - 0.05), y - (s > 0 ? 0 : 0.2), z], 1, [0, Math.PI / 2, 0]))),
      // 雲朵地毯
      ...([[0, 0, 1.5], [-1.35, 0.25, 1.05], [1.4, 0.2, 1.1], [-0.7, -0.6, 1.1], [0.75, -0.55, 1.15], [0.1, 0.75, 1.1]] as const).flatMap(([x, z, r]) => [tube('#bfe2fb', r + 0.1, r + 0.1, 0.02, [1.5 + x, 0.012, 0.5 + z], 22), tube(white, r, r, 0.03, [1.5 + x, 0.02, 0.5 + z], 22)]),
      // 彩虹
      ...['#ff9fb8', '#ffd98a', '#a8e0b8', '#ffffff'].map((c, i) => painted(new THREE.TorusGeometry(0.92 - i * 0.13, 0.066, 5, 22, Math.PI), c, { at: [-4.62 + 1.2, 3.75, back + 0.05], size: [1, 1, 0.5] })), ...cloud([-4.32, 3.78, back + 0.12], 0.3, white, 0.3), ...cloud([-2.5, 3.78, back + 0.12], 0.3, white, 0.3),
      // 三角旗
      ...Array.from({ length: 13 }, (_, i) => painted(new THREE.ConeGeometry(0.15, 0.3, 3), ['#ffffff', '#ffd257', '#ff9fb8', '#4f9fe0'][i % 4], { at: [-5 + i * 0.83, 5.05 - Math.sin(((i % 4) / 4) * Math.PI) * 0.16, back + 0.22], turn: [Math.PI, 0, 0], size: [1, 1, 0.2] })),
    ])
    const bed = this.find('cloudbed')
    this.quilt(bed, '#5aa9ea', '#74b9f0', [
      box('#5aa9ea', [2.44, 0.2, 2.2], [0, 0.66, 0.48]), box('#ffffff', [2.46, 0.21, 0.34], [0, 0.67, -0.56]), ...[-1, 1].map((s) => box('#5aa9ea', [0.08, 0.36, 2.2], [s * 1.24, 0.56, 0.48])), box('#5aa9ea', [2.52, 0.36, 0.08], [0, 0.56, 1.58]),
      ...cloud([-0.8, 0.77, 1.15], 0.24).map((g) => g.scale(1, 1, 1)), ...cloud([0.85, 0.77, 0.2], 0.22), ...cloud([0.8, 0.77, 1.25], 0.2),
    ])

    // 大玩偶會輕輕搖頭晃腦
    const toy = this.add(SHAPES.plush())
    toy.position.set(plush.x, 0, plush.z)
    this.moves.push((time) => {
      toy.rotation.set(0, -0.35 + Math.sin(time * 0.9) * 0.05, Math.sin(time * 1.3) * 0.025)
      toy.scale.y = 1 + Math.sin(time * 2.6) * 0.008
    })

    const post = this.find('starlamp')
    this.glow('#fff0a8', [star(0.36, [post.x, 1.95, post.z - 0.05])])
    // 夜光星星，關燈後看得更清楚
    this.glow('#fdfbd0', [[-2.3, 4.9, 0.1], [-3.1, 5.15, 0.07], [0.6, 4.7, 0.09], [2.3, 5, 0.12], [3.4, 4.75, 0.08], [-0.6, 5.1, 0.07], [5.1, 3.4, 0.09], [-5.1, 3.6, 0.08], [4.3, 2.6, 0.08]].map(([x, y, r], i) => star(r, [x, y, back + 0.05], i)))
    // 天花板垂下來的雲和星星，慢慢轉
    const mobile = new THREE.Group()
    mobile.position.set(-3.3, 4.35, -1)
    mobile.add(new THREE.Mesh(merged([tube(white, 0.012, 0.012, 1.3, [0, 0.65, 0], 4), ...[0, 1, 2].flatMap((i) => {
      const a = (i / 3) * Math.PI * 2, x = Math.sin(a) * 0.6, z = Math.cos(a) * 0.6
      return [box(white, [0.03, 0.03, 0.62], [x / 2, 0, z / 2], [0, a, 0]), tube(white, 0.008, 0.008, 0.4, [x, -0.2, z], 4), ...cloud([x, -0.48, z], 0.26)]
    })]), this.paint))
    this.root.add(mobile)
    this.moves.push((time) => { mobile.rotation.y = time * 0.35 })
    this.lamp = { at: new THREE.Vector3(post.x, 2.1, post.z + 1.1), color: '#ffe9b0', power: 5 }
  }

  // ---- 長尾山雀的房間：冬天的白樺樹林和鳥巢床 ----
  private bird() {
    const { room } = this, { half, back } = room
    const trunk = (x: number, w: number, tone: string): Parts => [box(tone, [w, 5.6, 0.04], [x, 2.8, back + 0.03]), ...Array.from({ length: 9 }, (_, i) => box('#8d8078', [w * (0.35 + (i % 3) * 0.15), 0.05, 0.02], [x + (i % 2 ? 1 : -1) * w * 0.18, 0.5 + i * 0.6 + (x * 7 % 1) * 0.3, back + 0.055]))]
    this.add([
      ...shell(room, { height: 5.6, floor: ['#d9b88f', '#d0ad82', '#e0c19b'], wall: '#dfe9e2', low: '#c5a37d', trim: '#8a6a4c', windows: [[1.1, 3.6]], curtain: ['#fffaf0', '#f1dcd2'] }),
      ...room.furniture.flatMap((f) => this.stand(f)),
      ...trunk(-5, 0.34, '#fbf8f2'), ...trunk(-3.9, 0.22, '#eef0ea'), ...trunk(-1.9, 0.3, '#fbf8f2'), ...trunk(0.2, 0.2, '#eef0ea'), ...trunk(5, 0.26, '#fbf8f2'),
      // 白色圓地毯，外圈是羽毛的粉褐色
      tube('#d5a093', 2.5, 2.5, 0.02, [0.8, 0.012, 0.5], 30), tube('#fffaf0', 2.3, 2.3, 0.02, [0.8, 0.022, 0.5], 30), tube('#4a3f40', 1.35, 1.35, 0.02, [0.8, 0.03, 0.5], 26), tube('#fffaf0', 1.27, 1.27, 0.02, [0.8, 0.036, 0.5], 26),
      // 橫過牆面的樹枝，給小鳥站
      tube('#7a5a44', 0.07, 0.1, 6.4, [-1.6, 4.45, back + 0.5], 7, [0, 0, Math.PI / 2 - 0.05]), ...[-3.9, -2.4, -0.5, 0.9].flatMap((x, i) => [tube('#7a5a44', 0.03, 0.05, 0.7, [x, 4.75 + (x + 1.6) * -0.05, back + 0.5], 5, [0, 0, i % 2 ? 0.6 : -0.6]), blob('#ffffff', 0.13, [x + (i % 2 ? -0.22 : 0.22), 5.08, back + 0.5], [1.3, 0.6, 1], 1)]),
      // 牆上的羽毛和雪花
      ...[-1, 1].flatMap((s) => [[-1.8, 3.2], [0.8, 4], [3, 3.3]].map(([z, y]) => blob('#ffffff', 0.32, [s * (half - 0.04), y, z], [0.12, 1, 0.42], 1, [0.5 * s, 0, 0]))),
    ])
    this.quilt(this.find('nestbed'), '#fff3e6', '#fffaf2', [
      tube('#fff3e6', 1.24, 1.28, 0.16, [0, 0.66, 0.1], 22), tube('#d5a093', 1.29, 1.31, 0.06, [0, 0.6, 0.1], 22), ...[0.5, 1.5, 2.6, 3.8, 5].map((a) => blob('#e7c4b8', 0.12, [Math.sin(a) * 0.85, 0.74, 0.3 + Math.cos(a) * 0.62], [1.1, 0.2, 0.8], 1, [0, a, 0])),
    ])

    // 樹枝上擠成一排的小鳥，輪流跳一下
    const flock = [-3.35, -2.95, -2.57, -1.55, -1.17, 0.3].map((x, i) => {
      const mesh = this.add(moved(tit(), [0, 0, 0], 0.4 + (i % 3) * 0.02))
      mesh.position.set(x, 4.5 + (x + 1.6) * -0.05, back + 0.52)
      return mesh
    })
    this.moves.push((time) => flock.forEach((m, i) => {
      const beat = (time * 0.55 + i * 0.37) % 2.2, hop = beat < 0.35 ? Math.sin((beat / 0.35) * Math.PI) : 0
      m.position.y = 4.5 + (m.position.x + 1.6) * -0.05 + hop * 0.16
      m.rotation.set(0, Math.sin(time * 0.8 + i * 2.3) * 0.55, Math.sin(time * 1.9 + i) * 0.05)
    }))
    // 一隻在房間裡飛來飛去
    const flyer = this.add(moved(tit(), [0, 0, 0], 0.36))
    this.moves.push((time) => {
      const a = time * 0.42
      flyer.position.set(Math.sin(a) * 3.4, 3.5 + Math.sin(time * 2.1) * 0.22 + Math.abs(Math.sin(time * 9)) * 0.06, Math.cos(a) * 1.4 - 1)
      flyer.rotation.set(0.1, Math.atan2(Math.cos(a) * 3.4, -Math.sin(a) * 1.4), Math.sin(time * 18) * 0.12)
    })

    // 樹枝上掛的小燈
    this.glow('#ffe1a3', Array.from({ length: 9 }, (_, i) => placed(new THREE.IcosahedronGeometry(0.1, 1), { at: [-4.4 + i * 0.68, 4.12 - (i % 2) * 0.2, back + 0.52] })))
    this.lamp = { at: new THREE.Vector3(-1.6, 3.6, back + 1.9), color: '#ffdfae', power: 8 }
    this.tint = { sky: '#fffaf2', ground: '#b9a48a', key: '#fffaf0' }
  }

  // ---- 露天溫泉：看得到雪山，水豚已經先泡了 ----
  private onsen() {
    const { room } = this, { half, back, front } = room, pool = this.find('pool'), lantern = this.find('lantern')
    const random = createRandom(4), stones = ['#a9aeb8', '#b6bac3', '#9da2ad'], depth = front + 5 - back, middle = back + depth / 2
    const slabs: Parts = []
    for (let x = -half; x < half - 0.01; x += 1.4) for (let z = back; z < front + 4; z += 1.4) slabs.push(box(stones[Math.floor(random() * 3)], [1.36, 0.1, 1.36], [x + 0.7, -0.05 - random() * 0.012, z + 0.7]))
    this.add([
      ...slabs, box('#747986', [half * 2, 0.08, depth], [0, -0.12, middle]),
      ...room.furniture.flatMap((f) => this.stand(f)),
      // 竹籬笆和外面的雪地
      ...Array.from({ length: 50 }, (_, i) => tube(i % 3 ? '#b9a45c' : '#a8934c', 0.085, 0.085, 1.5 + (i % 2) * 0.05, [-half + 0.15 + i * 0.281, 0.75, back - 0.2], 6)), ...[0.45, 1.2].map((y) => tube('#7f6c33', 0.05, 0.05, half * 2, [0, y, back - 0.08], 6, [0, 0, Math.PI / 2])),
      ...Array.from({ length: 13 }, (_, i) => blob('#f4f8ff', 1.7 + random() * 0.8, [-10.5 + i * 1.75, -0.7 - random() * 0.4, back - 2.4 - random() * 1.4], [1.3, 1, 1])), ...Array.from({ length: 24 }, (_, i) => blob('#ffffff', 0.16, [-half + 0.3 + i * 0.6, 1.53, back - 0.2], [1.6, 0.45, 1], 1)),
      // 左右的木牆和上面的屋簷
      ...[-1, 1].flatMap((s) => [box('#a3764b', [0.3, 7, depth + 0.4], [s * (half + 0.15), 3.5, middle - 0.2]), ...Array.from({ length: 12 }, (_, i) => box('#8a5f3a', [0.06, 7, 0.08], [s * (half - 0.01), 3.5, back + 0.4 + i * 1.15])), ...[0.12, 2.9].map((y) => box(DARK_WOOD, [0.16, 0.2, depth], [s * (half - 0.03), y, middle])), box(DARK_WOOD, [0.34, 5.4, 0.34], [s * (half - 0.15), 2.7, back])]),
      box(DARK_WOOD, [half * 2 + 0.4, 0.34, 0.4], [0, 4.35, back]), box(WOOD, [half * 2 + 0.6, 1.5, 0.3], [0, 5.25, back - 0.1]), ...Array.from({ length: 15 }, (_, i) => box(DARK_WOOD, [0.12, 0.2, 1.1], [-half + i, 4.6, back + 0.3])), box('#ffffff', [half * 2 + 0.8, 0.34, 1.4], [0, 4.86, back + 0.32]),
      ...Array.from({ length: 16 }, (_, i) => blob('#ffffff', 0.4, [-half + 0.2 + i * 0.92, 4.74, back + 0.98], [1.5, 0.5, 0.6], 1)), ...Array.from({ length: 11 }, (_, i) => painted(new THREE.ConeGeometry(0.05, 0.28 + (i % 3) * 0.12, 5), '#dff1ff', { at: [-6.3 + i * 1.27, 4.45 - (i % 3) * 0.06, back + 1.05], turn: [Math.PI, 0, 0] })),
    ])

    const water = this.add([placed(new THREE.BoxGeometry(pool.w - 0.8, 0.02, pool.d - 0.6), { at: [pool.x, WATER, pool.z] })], new THREE.MeshBasicMaterial({ color: '#a9dcd8', transparent: true, opacity: 0.93 }), false)
    // 水面的波紋：從出水口和泡湯的人身邊散開
    const rippleMaterial = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.45, depthWrite: false })
    const ripples = Array.from({ length: 6 }, () => this.add([placed(new THREE.RingGeometry(0.93, 1, 28), { turn: [-Math.PI / 2, 0, 0] })], rippleMaterial, false))
    const spring = this.add([placed(new THREE.CylinderGeometry(0.06, 0.09, 0.62, 7), { at: [0, 0.31, 0] })], new THREE.MeshBasicMaterial({ color: '#d9f3f5' }), false)
    spring.position.set(pool.x - 2.35, WATER, pool.z - 0.92)
    const friend = this.add(capybara()), toy = this.add(moved(duck(), [0, 0, 0], 1.3))
    this.moves.push((time, _, lobby) => {
      water.position.y = Math.sin(time * 1.1) * 0.012
      spring.scale.set(1 + Math.sin(time * 14) * 0.12, 1, 1 + Math.cos(time * 11) * 0.12)
      friend.position.set(pool.x + 1.75, WATER + 0.02 + Math.sin(time * 1.3) * 0.025, pool.z - 1.05)
      friend.rotation.set(0, -0.35, Math.sin(time * 0.8) * 0.02)
      toy.position.set(pool.x - 1.3 + Math.sin(time * 0.21) * 0.5, WATER + Math.sin(time * 1.9) * 0.02, pool.z + 1.15 + Math.cos(time * 0.27) * 0.25)
      toy.rotation.set(Math.sin(time * 1.6) * 0.06, time * 0.25, 0)
      const soaking = lobby.rest?.how === 'soak' ? lobby.rest : null
      ripples.forEach((r, i) => {
        const mine = i > 2, t = (time * (mine ? 0.3 : 0.55) + i / 3) % 1
        r.visible = !mine || !!soaking
        r.position.set(mine ? soaking?.x ?? 0 : spring.position.x, WATER + 0.025, mine ? soaking?.z ?? 0 : spring.position.z)
        // 愈往外愈細，最後消失
        r.scale.setScalar((mine ? 0.45 : 0.12) + t * (mine ? 0.6 : 0.5))
        r.position.y -= t > 0.9 ? 0.05 : 0
      })
    })

    // 熱氣
    const puffs = 22, steam = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.5, 1), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.1, depthWrite: false }), puffs), dummy = new THREE.Object3D()
    steam.frustumCulled = false
    this.root.add(steam)
    this.moves.push((time) => {
      for (let i = 0; i < puffs; i++) {
        const t = (time * 0.11 + i * 0.618) % 1
        dummy.position.set(pool.x + ((i * 0.37) % 1 - 0.5) * (pool.w - 1.4) + Math.sin(time * 0.5 + i) * 0.2, WATER + 0.1 + t * 2.3, pool.z + ((i * 0.71) % 1 - 0.5) * (pool.d - 1.6))
        dummy.scale.setScalar(Math.sin(t * Math.PI) * (0.9 + (i % 3) * 0.35))
        dummy.updateMatrix()
        steam.setMatrixAt(i, dummy.matrix)
      }
      steam.instanceMatrix.needsUpdate = true
    })

    this.glow('#ffd58a', [placed(new THREE.BoxGeometry(0.3, 0.34, 0.3), { at: [lantern.x, 1.24, lantern.z] }), ...[-4.6, 4.9].map((x) => placed(new THREE.SphereGeometry(0.26, 12, 8), { at: [x, 3.72, back + 0.75], size: [1, 1.25, 1] }))])
    this.add([-4.6, 4.9].flatMap((x) => [tube(DARK_WOOD, 0.13, 0.13, 0.06, [x, 4.05, back + 0.75], 8), tube(DARK_WOOD, 0.13, 0.13, 0.06, [x, 3.39, back + 0.75], 8), tube(DARK_WOOD, 0.012, 0.012, 0.4, [x, 4.24, back + 0.75], 4)]))
    this.lamp = { at: new THREE.Vector3(-3.2, 3.2, back + 1.8), color: '#ffca80', power: 9 }
    this.tint = { sky: '#f1f6ff', ground: '#a2acbd', key: '#ffffff' }
  }
}
