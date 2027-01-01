import * as THREE from 'three'
import { say } from '../../text'
import { BORE, NET_TALL, TALL, type Bridge, type Net } from '../bridge'
import type { Resort, Run } from '../resort'
import { clamp, hash2, lerp } from '../terrain'
import type { Materials } from './atmosphere'
import * as models from './models'
import { signTexture } from './signs'

/** 雪堆每格幾公尺、一次做幾排，以及往外多畫幾格，才接得上旁邊比較粗的地形 */
const CELL = 0.6
const ROWS = 10
const SPREAD = 7
/** 畫到離交叉點多遠 */
const HALF = 72
/** 拱門分幾段 */
const ARC = 20
/** 隧道口外面那圈厚雪多粗 */
const LIP = 0.42
/** 「合流注意」在接回上面那條以前幾公尺、離路邊多遠 */
const SIGN = { before: 55, beside: 1.6 }
const SHADE = [0.62, 0.74, 0.95]

interface Vertex { x: number; y: number; z: number; past: number; color: number[] }

/** 小橋和隧道：雪面照 bridge.ts 的高度，隧道口、裡面的牆和兩側的網子也在這裡。 */
export class BridgeView {
  private readonly mat: Materials
  private readonly bridge: Bridge<Run>
  private readonly resort: Resort
  private readonly tint: (x: number, z: number) => number[]
  private readonly root: THREE.Object3D

  constructor(mat: Materials, bridge: Bridge<Run>, resort: Resort, tint: (x: number, z: number) => number[], root: THREE.Object3D) {
    this.mat = mat
    this.bridge = bridge
    this.resort = resort
    this.tint = tint
    this.root = root
  }

  /** 分成很多小段做，載入時才不會卡。 */
  steps() {
    const n = Math.round((HALF * 2) / CELL), highs = new Float32Array((n + 1) ** 2), raised = new Uint8Array((n + 1) ** 2), steps: (() => void)[] = []
    const place = (q: number, r: number) => [this.bridge.x + q * CELL - HALF, this.bridge.z + r * CELL - HALF] as const
    for (let r0 = 0; r0 <= n; r0 += ROWS) steps.push(() => {
      for (let r = r0; r < Math.min(r0 + ROWS, n + 1); r++) for (let q = 0; q <= n; q++) {
        const [x, z] = place(q, r), k = r * (n + 1) + q, y = this.bridge.top(x, z), at = this.bridge.spot(x, z)
        highs[k] = y
        if (Math.abs(y - this.resort.groundAt(x, z)) > 0.02 || (at.past <= 0 && at.gap < BORE + 1)) raised[k] = 1
      }
    })
    for (let r0 = 0; r0 < n; r0 += ROWS) steps.push(() => this.heap(r0, Math.min(r0 + ROWS, n), n, highs, raised, place))
    return [...steps, () => this.bore(), () => this.fences(), () => this.warn()]
  }

  private mesh(position: number[], color: number[], material: THREE.Material, index?: number[]) {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3))
    if (index) g.setIndex(index)
    g.computeVertexNormals()
    const mesh = new THREE.Mesh(g, material)
    mesh.castShadow = mesh.receiveShadow = true
    this.root.add(mesh)
    return mesh
  }

  /** 堆起來的雪，一次做幾排。隧道口那條線把三角形切開，洞口的邊才是直的。 */
  private heap(r0: number, r1: number, n: number, highs: Float32Array, raised: Uint8Array, place: (q: number, r: number) => readonly [number, number]) {
    const { bridge } = this, side = n + 1, position: number[] = [], color: number[] = [], made = new Map<number, Vertex>()
    const near = (q: number, r: number, far: number) => {
      for (let b = Math.max(0, r - far); b <= Math.min(n, r + far); b++) for (let a = Math.max(0, q - far); a <= Math.min(n, q + far); a++) if (raised[b * side + a]) return true
      return false
    }
    const at = (q: number, r: number) => {
      const k = r * side + q, known = made.get(k)
      if (known) return known
      const [x, z] = place(q, r), spot = bridge.spot(x, z), high = highs[k]
      // 斜面背光的那一側暗一點，陰天也看得出是一座橋
      const lean = (highs[r * side + Math.min(n, q + 2)] - highs[r * side + Math.max(0, q - 2)]) / (CELL * 4), dark = near(q, r, 1) ? clamp(lean * 0.3 + 0.04, 0, 0.32) : 0, grain = 1 - hash2(q, r) * 0.06
      const paint = near(q, r, 1) ? [0.93, 0.955, 1] : this.tint(x, z)
      const v = { x, y: high + (near(q, r, SPREAD - 1) ? 0.03 : -0.4), z, past: spot.gap < BORE + 6 ? spot.past : Math.abs(spot.past), color: paint.map((c, i) => c * lerp(1, SHADE[i], dark) * grain) }
      made.set(k, v)
      return v
    }
    const emit = (list: Vertex[]) => {
      for (let i = 2; i < list.length; i++) for (const v of [list[0], list[i - 1], list[i]]) {
        position.push(v.x, v.y, v.z)
        color.push(...v.color)
      }
    }
    for (let r = r0; r < r1; r++) for (let q = 0; q < n; q++) {
      if (!near(q, r, SPREAD)) continue
      const a = at(q, r), b = at(q + 1, r), c = at(q, r + 1), d = at(q + 1, r + 1)
      for (const t of (r + q) % 2 ? [[a, c, b], [b, c, d]] : [[a, c, d], [a, d, b]]) {
        if (t.every((v) => v.past <= 0) || t.every((v) => v.past > 0)) emit(t)
        else for (const edge of ['in', 'out'] as const) emit(this.clip(t, edge))
      }
    }
    if (position.length) this.mesh(position, color, this.mat.slope)
  }

  /** 三角形在隧道口線的哪一側的那一塊；切口上的高度用那一側的。 */
  private clip(t: Vertex[], edge: 'in' | 'out') {
    const kept = (v: Vertex) => (edge === 'in' ? v.past <= 0 : v.past > 0), out: Vertex[] = []
    t.forEach((a, i) => {
      const b = t[(i + 1) % 3]
      if (kept(a)) out.push(a)
      if (kept(a) === kept(b)) return
      const k = a.past / (a.past - b.past), x = lerp(a.x, b.x, k), z = lerp(a.z, b.z, k)
      out.push({ x, y: this.bridge.top(x, z, edge) + 0.03, z, past: 0, color: a.color })
    })
    return out
  }

  /** 隧道裡面、兩頭的牆和洞口那圈雪。 */
  private bore() {
    const { bridge, resort } = this, { under, mouths } = bridge, [from, to] = mouths
    const spot = (t: number, v: number, y: number) => {
      const p = resort.pointOn(under, t)
      return [p.x + Math.cos(p.heading) * v, y, p.z + Math.sin(p.heading) * v]
    }
    const inside: number[] = [], dim: number[] = [], index: number[] = [], rings = Math.ceil((to - from) / 1.6)
    for (let i = 0; i <= rings; i++) for (let k = 0; k <= ARC; k++) {
      const t = lerp(from, to, i / rings), w = (k / ARC) * Math.PI, v = -Math.cos(w) * BORE
      inside.push(...spot(t, v, bridge.floorAt(t) + Math.sin(w) * TALL - (k % ARC ? 0 : 0.6)))
      // 愈裡面愈暗，一圈一圈的看得出速度
      const light = clamp(0.5 - Math.min(i, rings - i) * 0.045, 0.2, 0.5) * (i % 2 ? 0.84 : 1)
      dim.push(light * 0.5, light * 0.78, light * 1.25)
      if (i < rings && k < ARC) {
        const q = i * (ARC + 1) + k
        index.push(q, q + 1, q + ARC + 1, q + 1, q + ARC + 2, q + ARC + 1)
      }
    }
    this.mesh(inside, dim, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), index).castShadow = false

    const floor: number[] = [], snow: number[] = [], tiles: number[] = [], count = Math.ceil(to - from) + 2
    for (let i = 0; i <= count; i++) for (let k = 0; k <= 4; k++) {
      const t = lerp(from - 0.5, to + 0.5, i / count), grain = 1 - hash2(i, k) * 0.08
      floor.push(...spot(t, lerp(-BORE, BORE, k / 4), bridge.floorAt(t) + 0.02))
      snow.push(0.93 * grain, 0.96 * grain, grain)
      if (i < count && k < 4) {
        const q = i * 5 + k
        tiles.push(q, q + 1, q + 5, q + 1, q + 6, q + 5)
      }
    }
    this.mesh(floor, snow, this.mat.ramp, tiles)

    for (const t of mouths) {
      const out = t === from ? -1 : 1, wall: number[] = [], pale: number[] = [], strip: number[] = [], wide = BORE + 2, n = 36
      for (let i = 0; i <= n; i++) {
        const v = lerp(-wide, wide, i / n), [x, , z] = spot(t, v, 0), roof = bridge.floorAt(t) + TALL * Math.sqrt(Math.max(0, 1 - (v / BORE) ** 2))
        const high = bridge.top(x, z, 'in') + 0.03, low = Math.min(high, Math.abs(v) < BORE ? roof : bridge.top(x, z, 'out'))
        wall.push(x, low, z, x, high, z)
        pale.push(0.84, 0.9, 1, 0.95, 0.97, 1)
        if (i < n) strip.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
      }
      this.mesh(wall, pale, this.mat.ramp, strip)
      const arch = Array.from({ length: 13 }, (_, i) => {
        const w = (i / 12) * Math.PI, puff = 0.9 + hash2(i, Math.round(t)) * 0.25
        return new THREE.Vector3(...(spot(t + out * 0.15, -Math.cos(w) * (BORE + LIP * 0.5), bridge.floorAt(t) + Math.sin(w) * (TALL + LIP * 0.5) * (0.97 + puff * 0.03) - (i % 12 ? 0 : 0.5)) as [number, number, number]))
      })
      const lip = new THREE.Mesh(models.painted(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(arch), 24, LIP, 6), '#f4f8ff'), this.mat.painted)
      lip.castShadow = lip.receiveShadow = true
      this.root.add(lip)
    }
  }

  /** 橋兩側和隧道口前面的橘色網子。 */
  private fences() {
    const { bridge } = this, position: number[] = [], index: number[] = [], uv: number[] = [], poles: THREE.BufferGeometry[] = []
    for (const line of bridge.nets) {
      const spots = [line[0].a, ...line.map((n: Net) => n.b)]
      spots.forEach((p, i) => {
        const y = bridge.top(p.x, p.z), sag = i % 2 ? 0.1 : 0, q = position.length / 3
        position.push(p.x, y + 0.12, p.z, p.x, y + NET_TALL - sag, p.z)
        uv.push(i * 5, 0, i * 5, 1.4)
        if (i) index.push(q - 2, q - 1, q, q - 1, q + 1, q)
        poles.push(models.painted(new THREE.CylinderGeometry(0.05, 0.05, NET_TALL + 0.5, 5), '#39424f', { at: [p.x, y + NET_TALL / 2, p.z] }))
      })
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    g.setIndex(index)
    g.computeVertexNormals()
    const net = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: meshTexture(), side: THREE.DoubleSide, transparent: true }))
    const posts = new THREE.Mesh(models.merged(poles), this.mat.painted)
    posts.castShadow = true
    this.root.add(net, posts)
  }

  /** 快接回上面那條時的「合流注意」。 */
  private warn() {
    const { bridge, resort } = this, at = bridge.under.length - SIGN.before, p = resort.pointOn(bridge.under, at), out = resort.widthAt(bridge.under, at) + SIGN.beside
    const [{ x, z }] = [1, -1].map((side) => ({ x: p.x + Math.cos(p.heading) * side * out, z: p.z + Math.sin(p.heading) * side * out })).sort((a, b) => resort.offRun(b.x, b.z) - resort.offRun(a.x, a.z))
    const board = new THREE.Group(), frame = new THREE.Mesh(models.signGeometry(), this.mat.painted)
    const face = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 1.65), new THREE.MeshBasicMaterial({ map: signTexture(say.signs.merge, say.signs.mergeSmall, '#f59a1b') }))
    face.position.set(0, 2.6, 0.12)
    frame.castShadow = true
    board.add(frame, face)
    board.position.set(x, resort.heightAt(x, z), z)
    board.rotation.y = -p.heading
    board.scale.setScalar(0.8)
    this.root.add(board)
  }
}

/** 網子：橘色的線，中間半透明。 */
function meshTexture() {
  const size = 32, data = new Uint8Array(size * size * 4)
  for (let i = 0; i < size * size; i++) {
    const line = i % size < 5 || Math.floor(i / size) < 5
    data.set([255, line ? 112 : 138, line ? 20 : 44, line ? 255 : 120], i * 4)
  }
  const texture = new THREE.DataTexture(data, size, size)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.magFilter = THREE.LinearFilter
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}
