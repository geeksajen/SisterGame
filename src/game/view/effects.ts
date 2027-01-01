import * as THREE from 'three'
import type { Sparks } from '../outfits'
import { groundHeight, lerp } from '../terrain'
import { merged, placed } from './models'
import type { Materials } from './atmosphere'

export type Ground = (x: number, z: number) => number

interface Flake { p: THREE.Vector3; v: THREE.Vector3; size: number; life: number; span: number }

interface Puff { p: THREE.Vector3; v: THREE.Vector3; size: number; life: number; span: number }
/**
 * 鬆雪揚起的雪霧：柔柔的一團，慢慢散開、變淡，不像雪屑很快落地。
 * 一直都在場景裡（沒有雪霧時大小是 0），著色器在首頁就編譯好，滑進鬆雪時才不會頓一下。
 */
class SnowMist {
  private static readonly SIZE = 200
  private readonly pool: Puff[] = Array.from({ length: SnowMist.SIZE }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), size: 0, life: 0, span: 1 }))
  private readonly positions = new THREE.BufferAttribute(new Float32Array(SnowMist.SIZE * 3), 3)
  /** 每一團多大（公尺）、多濃 */
  private readonly looks = new THREE.BufferAttribute(new Float32Array(SnowMist.SIZE * 2), 2)
  private readonly uniforms = { color: { value: new THREE.Color() }, height: { value: 1 } }
  private readonly snow: THREE.Color
  private next = 0
  private busy = false

  constructor(scene: THREE.Scene, materials: Materials) {
    this.snow = materials.snow.color
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', this.positions)
    g.setAttribute('look', this.looks)
    const points = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: this.uniforms,
      vertexShader: /* glsl */ `
        attribute vec2 look; uniform float height; varying float strength;
        void main() {
          vec4 view = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * view;
          strength = look.y * smoothstep(0.8, 2.6, -view.z);
          gl_PointSize = strength > 0.0 ? look.x * projectionMatrix[1][1] * height / max(0.5, -view.z) : 0.0;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 color; varying float strength;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          if (d > 1.0) discard;
          gl_FragColor = vec4(color, strength * (1.0 - d) * (1.0 - d * 0.4));
          #include <colorspace_fragment>
        }`,
    }))
    points.frustumCulled = false
    const box = new THREE.Vector4()
    // 兩人分割畫面時，每一邊的高度不同
    points.onBeforeRender = (renderer) => { this.uniforms.height.value = renderer.getCurrentViewport(box).w / 2 }
    scene.add(points)
  }

  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, span: number) {
    const f = this.pool[this.next]
    this.next = (this.next + 1) % SnowMist.SIZE
    f.p.set(x, y, z)
    f.v.set(vx, vy, vz)
    f.size = size
    f.life = f.span = span
    this.busy = true
  }
  clear() { for (const f of this.pool) f.life = 0 }

  update(dt: number) {
    if (!this.busy) return
    this.busy = false
    // 沒有打光，所以把雪的顏色加深一點：夜裡偏藍、黃昏偏粉紅，才不會像在發光
    const deepen = (v: number) => v ** 2.2, { r, g, b } = this.snow
    this.uniforms.color.value.setRGB(deepen(r), deepen(g), deepen(b))
    const slow = Math.exp(-2.2 * dt)
    this.pool.forEach((f, i) => {
      f.life = Math.max(0, f.life - dt)
      if (f.life > 0) this.busy = true
      f.v.multiplyScalar(slow)
      f.v.y -= 0.9 * dt
      f.p.addScaledVector(f.v, dt)
      const age = 1 - f.life / f.span
      this.positions.setXYZ(i, f.p.x, f.p.y, f.p.z)
      this.looks.setXY(i, f.size * (0.6 + age * 1.8), f.life > 0 ? Math.min(1, age * 8) * (1 - age) * 0.85 : 0)
    })
    this.positions.needsUpdate = this.looks.needsUpdate = true
  }
}

/** 雪屑：轉彎、落地、摔倒和雪崩都共用這個粒子池。 */
export class SnowSpray {
  /** 目前場地的雪面高度，雪屑落到這裡就消失 */
  ground: Ground = groundHeight
  private readonly pool: Flake[] = []
  private readonly mesh: THREE.InstancedMesh
  private readonly dummy = new THREE.Object3D()
  private next = 0
  /** 鬆雪揚起的雪霧 */
  readonly mist: SnowMist
  /** 整套造型留下的狐火、碎冰和星星 */
  readonly sparks: Record<Sparks, SparkPool>

  constructor(scene: THREE.Scene, materials: Materials, size = 1100) {
    this.mist = new SnowMist(scene, materials)
    this.sparks = { fire: new SparkPool(scene, 'fire'), ice: new SparkPool(scene, 'ice'), star: new SparkPool(scene, 'star') }
    const material = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#dfe9ff', emissiveIntensity: 0.22, flatShading: true })
    materials.smoke.emissive.set('#ffffff')
    materials.smoke.emissiveIntensity = 0.12
    this.mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), material, size)
    this.mesh.frustumCulled = false
    this.mesh.castShadow = true
    for (let i = 0; i < size; i++) this.pool.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), size: 0, life: 0, span: 1 })
    scene.add(this.mesh)
  }

  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, span = 0.7) {
    const f = this.pool[this.next]
    this.next = (this.next + 1) % this.pool.length
    f.p.set(x, y, z)
    f.v.set(vx, vy, vz)
    f.size = size
    f.life = f.span = span
  }

  /** forward 是往 heading 方向帶的速度。 */
  burst(x: number, y: number, z: number, count: number, power: number, forward: number, heading = 0) {
    const dx = Math.sin(heading) * forward, dz = -Math.cos(heading) * forward
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, r = Math.random() * power
      this.emit(x + Math.cos(a) * 0.4, y + 0.15, z + Math.sin(a) * 0.4, Math.cos(a) * r + dx, Math.random() * power * 0.9 + 1, Math.sin(a) * r + dz, 0.05 + Math.random() * 0.13, 0.5 + Math.random() * 0.5)
    }
  }

  clear() {
    for (const f of this.pool) f.life = 0
    this.mist.clear()
    for (const pool of Object.values(this.sparks)) pool.clear()
  }

  update(dt: number) {
    this.mist.update(dt)
    for (const pool of Object.values(this.sparks)) pool.update(dt)
    this.pool.forEach((f, i) => {
      if (f.life > 0) {
        f.life -= dt
        f.v.y -= 14 * dt
        f.p.addScaledVector(f.v, dt)
        const floor = this.ground(f.p.x, f.p.z)
        if (f.p.y < floor) f.life = 0
      }
      const k = f.life > 0 ? f.size * Math.min(1, (f.life / f.span) * 2.2) : 0
      this.dummy.position.copy(f.p)
      this.dummy.rotation.set(i, i * 2, f.life * 5)
      this.dummy.scale.setScalar(k)
      this.dummy.updateMatrix()
      this.mesh.setMatrixAt(i, this.dummy.matrix)
    })
    this.mesh.instanceMatrix.needsUpdate = true
  }
}

/** 一顆星星，厚厚的一片，正面朝 z */
function starShape() {
  const star = new THREE.Shape()
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 0.48 : 1, a = (i * Math.PI) / 5
    star[i ? 'lineTo' : 'moveTo'](Math.sin(a) * r, Math.cos(a) * r)
  }
  return placed(new THREE.ExtrudeGeometry(star, { depth: 0.35, bevelEnabled: false }), { at: [0, 0, -0.17] })
}
interface SparkLook {
  colors: string[]
  shape(): THREE.BufferGeometry
  material(): THREE.Material
  /** 多大：最小，以及最多再大多少 */
  size: [number, number]
  /** 往上飄多快；0 是插在雪上不動 */
  rise: number
}
const SPARKS: Record<Sparks, SparkLook> = {
  // 小火苗，慢慢往上、愈來愈小
  fire: {
    colors: ['#ff8a24', '#ffd34d', '#ff6a2b'], size: [0.07, 0.08], rise: 0.9, material: () => new THREE.MeshBasicMaterial(),
    shape: () => merged([placed(new THREE.IcosahedronGeometry(1, 0), { size: [0.8, 0.9, 0.8] }), placed(new THREE.ConeGeometry(0.66, 1.7, 5), { at: [0.1, 0.95, 0], turn: [0, 0, -0.2] })]),
  },
  // 從雪裡冒出來的碎冰，過一下縮回去
  ice: {
    colors: ['#5fd6f7', '#c9f6ff', '#8deaff'], size: [0.15, 0.2], rise: 0, material: () => new THREE.MeshStandardMaterial({ emissive: '#5fc8f0', emissiveIntensity: 0.35, flatShading: true, roughness: 0.3 }),
    shape: () => placed(new THREE.OctahedronGeometry(1), { size: [0.48, 1.5, 0.48] }),
  },
  // 正面朝著後面的鏡頭，一邊飄一邊轉
  star: { colors: ['#ffd34d', '#39d8ff', '#ffd34d', '#ffffff'], size: [0.07, 0.08], rise: 0.6, material: () => new THREE.MeshBasicMaterial(), shape: starShape },
}
interface Spark extends Puff { turn: number; tilt: number }

/** 整套造型滑過的地方留下的東西：狐火、碎冰、星星。和雪霧一樣一直在場景裡，著色器才會先編譯好。 */
class SparkPool {
  private static readonly SIZE = 90
  private readonly pool: Spark[] = Array.from({ length: SparkPool.SIZE }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), size: 0, life: 0, span: 1, turn: 0, tilt: 0 }))
  private readonly mesh: THREE.InstancedMesh
  private readonly dummy = new THREE.Object3D()
  private readonly look: SparkLook
  private next = 0
  /** 還有東西要畫；都沒有了就不用再算 */
  private alive = true

  constructor(scene: THREE.Scene, kind: Sparks) {
    const look = this.look = SPARKS[kind]
    this.mesh = new THREE.InstancedMesh(look.shape(), look.material(), SparkPool.SIZE)
    this.mesh.frustumCulled = false
    const colors = look.colors.map((c) => new THREE.Color(c))
    for (let i = 0; i < SparkPool.SIZE; i++) this.mesh.setColorAt(i, colors[i % colors.length])
    this.update(0)
    scene.add(this.mesh)
  }
  /** 從板尾留下來。slope 是往前的坡度，ground 是雪面多高。 */
  follow(dt: number, x: number, y: number, z: number, heading: number, speed: number, slope: number, ground: Ground) {
    if (speed < 2) return
    const sin = Math.sin(heading), cos = Math.cos(heading), { rise, size } = this.look
    for (let n = Math.floor(Math.min(32, 6 + speed) * dt + Math.random()); n > 0; n--) {
      const side = (Math.random() - 0.5) * (rise ? 1.1 : 1.9), back = 1 + Math.random() * 0.6, e = this.pool[this.next]
      this.next = (this.next + 1) % SparkPool.SIZE
      e.p.set(x + cos * side - sin * back, y + slope * back, z + sin * side + cos * back)
      if (rise) {
        e.p.y += 0.15
        e.v.set(cos * side * 0.8 + sin * speed * 0.3, rise * (0.55 + Math.random()), sin * side * 0.8 - cos * speed * 0.3)
      } else {
        // 貼著那裡的雪面；橋上、橋下的高度差很多，就照人的高度
        const floor = ground(e.p.x, e.p.z)
        if (Math.abs(floor - e.p.y) < 0.8) e.p.y = floor
        e.v.set(0, 0, 0)
      }
      e.turn = -heading + (rise ? 0 : Math.random() * 6)
      e.tilt = (Math.random() - 0.5) * 0.9
      e.size = size[0] + Math.random() * size[1]
      e.life = e.span = 0.9 + Math.random() * 0.9
      this.alive = true
    }
  }
  clear() { for (const e of this.pool) e.life = 0 }
  update(dt: number) {
    if (!this.alive) return
    this.alive = this.pool.some((e) => e.life > 0)
    const { rise } = this.look
    this.pool.forEach((e, i) => {
      if (e.life > 0) {
        e.life -= dt
        e.v.x *= 1 - 2 * dt
        e.v.z *= 1 - 2 * dt
        e.p.addScaledVector(e.v, dt)
      }
      // 一下子冒出來，再慢慢縮小
      const k = e.life > 0 ? e.size * Math.min(1, (e.life / e.span) * 1.6, rise ? 1 : (e.span - e.life) * 25) : 0
      this.dummy.position.copy(e.p)
      this.dummy.rotation.set(0, e.turn, rise ? Math.sin(e.life * 7 + i) * 0.25 + e.tilt * 0.4 : e.tilt)
      this.dummy.scale.set(k, k * 1.15, k)
      this.dummy.updateMatrix()
      this.mesh.setMatrixAt(i, this.dummy.matrix)
    })
    this.mesh.instanceMatrix.needsUpdate = true
  }
}

/** 兩道滑行雪痕；單板的兩道會併成一道。以環狀緩衝區循環使用固定數量的線段。 */
export class SkiTrail {
  private static readonly SEGMENTS = 240
  private readonly positions = new Float32Array(SkiTrail.SEGMENTS * 2 * 4 * 3)
  private readonly geometry = new THREE.BufferGeometry()
  readonly mesh: THREE.Mesh
  private cursor = 0
  /** 上一點，以及上一段尾端的四個角 */
  private last: { x: number; z: number; half: number; apart: number; ends: number[][] | null } | null = null
  private readonly ground: Ground

  constructor(scene: THREE.Scene, materials: Materials, ground: Ground) {
    this.ground = ground
    const quads = SkiTrail.SEGMENTS * 2
    const normals = new Float32Array(quads * 12)
    const index: number[] = []
    for (let q = 0; q < quads; q++) {
      for (let v = 0; v < 4; v++) normals[(q * 4 + v) * 3 + 1] = 1
      const a = q * 4
      index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
    }
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3))
    this.geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3))
    this.geometry.setIndex(index)
    this.mesh = new THREE.Mesh(this.geometry, materials.trail)
    this.mesh.frustumCulled = false
    this.mesh.receiveShadow = true
    scene.add(this.mesh)
  }

  clear() {
    this.positions.fill(0)
    this.geometry.attributes.position.needsUpdate = true
    this.last = null
  }

  /** 離地時呼叫，讓雪痕中斷。 */
  lift() { this.last = null }

  /** half 是每一道雪痕的一半寬：乾淨的刻滑很細，打滑時很寬。apart 是每一道離中間多遠；和 half 一樣時，兩道會合成一道。 */
  mark(x: number, z: number, half = 0.11, apart = 0.28) {
    const from = this.last
    if (!from) {
      this.last = { x, z, half, apart, ends: null }
      return
    }
    const length = Math.hypot(x - from.x, z - from.z)
    if (length < 0.45) return
    // 往前進方向的右邊一公尺
    const rx = (from.z - z) / length, rz = (x - from.x) / length
    /** 站在 p，兩道雪痕的左右兩側在哪裡 */
    const sides = (p: { x: number; z: number; half: number; apart: number }) => [-p.apart - p.half, -p.apart + p.half, p.apart - p.half, p.apart + p.half].map((d) => [p.x + rx * d, p.z + rz * d])
    // 接著上一段的尾端畫，轉彎時中間才不會有縫
    const starts = from.ends ?? sides(from), ends = sides({ x, z, half, apart })
    for (const ski of [0, 2]) {
      const o = this.cursor * 4 * 3
      const corners = [starts[ski], starts[ski + 1], ends[ski], ends[ski + 1]]
      corners.forEach(([cx, cz], i) => {
        this.positions[o + i * 3] = cx
        this.positions[o + i * 3 + 1] = this.ground(cx, cz) + 0.06
        this.positions[o + i * 3 + 2] = cz
      })
      this.cursor = (this.cursor + 1) % (SkiTrail.SEGMENTS * 2)
    }
    this.geometry.attributes.position.needsUpdate = true
    this.last = { x, z, half, apart, ends }
  }
}

/** 溝的橫切面：離中間幾公尺、多高、多藍（0 白、1 藍）。中間是壓下去的溝，兩邊是推起來的雪 */
const TRENCH = [[-0.92, -0.05, 0.05], [-0.6, 0.12, 0], [-0.4, 0.1, 0.25], [-0.22, 0.04, 0.95], [0.22, 0.04, 0.95], [0.4, 0.1, 0.25], [0.6, 0.12, 0], [0.92, -0.05, 0.05]]
/** 推起來的雪高高低低、寬寬窄窄，最多差幾成，才不會像用機器挖的 */
const ROUGH = 0.55
const RIM = [1, 1, 1]
/** 溝底的顏色；樹林裡雪面比較亮，溝也淺一點 */
export const GROOVE = [0.42, 0.56, 0.82], SOFT_GROOVE = [0.7, 0.76, 0.9]
/** 在鬆雪裡滑過留下的深溝。和雪痕一樣循環使用固定數量的線段。 */
export class PowderTrail {
  private static readonly SEGMENTS = 260
  private readonly positions = new Float32Array(PowderTrail.SEGMENTS * TRENCH.length * 2 * 3)
  private readonly geometry = new THREE.BufferGeometry()
  readonly mesh: THREE.Mesh
  private cursor = 0
  private last: { x: number; z: number; depth: number; row: number[] | null } | null = null
  private readonly ground: Ground

  constructor(scene: THREE.Scene, materials: Materials, ground: Ground, groove = GROOVE) {
    this.ground = ground
    const wide = TRENCH.length, count = this.positions.length / 3, normals = new Float32Array(count * 3), index: number[] = []
    for (let v = 0; v < count; v++) normals[v * 3 + 1] = 1
    for (let s = 0; s < PowderTrail.SEGMENTS; s++) {
      for (let i = 0; i < wide - 1; i++) {
        const a = s * wide * 2 + i, b = a + 1, c = a + wide, d = c + 1
        index.push(a, b, c, b, d, c)
      }
    }
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3))
    this.geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3))
    this.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(count * 3), 3))
    this.dye(groove)
    this.geometry.setIndex(index)
    // 和雪坡用同一種材質，不用多編譯著色器
    this.mesh = new THREE.Mesh(this.geometry, materials.slope)
    this.mesh.frustumCulled = false
    this.mesh.receiveShadow = true
    scene.add(this.mesh)
  }

  clear() {
    this.positions.fill(0)
    this.geometry.attributes.position.needsUpdate = true
    this.last = null
  }
  lift() { this.last = null }

  private dyed: number[] | null = null
  /** 換溝底的顏色。 */
  dye(groove: number[]) {
    if (this.dyed === groove) return
    this.dyed = groove
    const { color } = this.geometry.attributes
    for (let v = 0; v < color.count; v++) RIM.forEach((c, k) => { color.array[v * 3 + k] = lerp(c, groove[k], TRENCH[v % TRENCH.length][2]) })
    color.needsUpdate = true
  }

  /** depth 是雪有多鬆 0..1，愈鬆溝愈寬、兩邊推得愈高。 */
  mark(x: number, z: number, depth: number) {
    const from = this.last
    if (!from) {
      this.last = { x, z, depth, row: null }
      return
    }
    const length = Math.hypot(x - from.x, z - from.z)
    if (length < 0.6) return
    const rx = (from.z - z) / length, rz = (x - from.x) / length
    const row = (p: { x: number; z: number; depth: number }) => TRENCH.flatMap(([out, high]) => {
      const rough = high > 0.05 || high < 0 ? (Math.random() - 0.5) * ROUGH : 0
      const d = out * (0.5 + p.depth * 0.5) * (1 + rough * 0.4), px = p.x + rx * d, pz = p.z + rz * d
      return [px, this.ground(px, pz) + 0.03 + high * p.depth * (1 + rough), pz]
    })
    const start = from.row ?? row(from), end = row({ x, z, depth })
    const o = this.cursor * TRENCH.length * 2 * 3
    this.positions.set(start, o)
    this.positions.set(end, o + start.length)
    this.cursor = (this.cursor + 1) % PowderTrail.SEGMENTS
    this.geometry.attributes.position.needsUpdate = true
    this.last = { x, z, depth, row: end }
  }
}

const SNOW_BOX = 44
/** 飄雪：在著色器內以鏡頭為中心循環，永遠圍繞著玩家。 */
export class Snowfall {
  private readonly points: THREE.Points
  private readonly uniforms = {
    time: { value: 0 }, center: { value: new THREE.Vector3() }, scale: { value: 1 }, open: { value: 1 },
  }

  constructor(scene: THREE.Scene) {
    const data = new Float32Array(900 * 3)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * SNOW_BOX
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(data, 3))
    const points = this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: this.uniforms,
      vertexShader: /* glsl */ `
        uniform float time; uniform vec3 center; uniform float scale;
        void main() {
          vec3 p = position + vec3(sin(time * 0.7 + position.y) * 0.6, -time * 1.6, cos(time * 0.5 + position.x) * 0.5);
          p = mod(p - center, ${SNOW_BOX}.0) - ${SNOW_BOX / 2}.0;
          vec4 view = viewMatrix * vec4(p + center, 1.0);
          gl_Position = projectionMatrix * view;
          gl_PointSize = view.z > -1.5 ? 0.0 : scale * (0.05 + fract(position.x * 7.3) * 0.06) / -view.z;
        }`,
      fragmentShader: /* glsl */ `
        uniform float open;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          if (d > 0.5) discard;
          gl_FragColor = vec4(1.0, 1.0, 1.0, 0.85 * open * smoothstep(0.5, 0.35, d));
        }`,
    }))
    points.frustumCulled = false
    scene.add(points)
  }

  /** 在室內就不下雪。 */
  set visible(v: boolean) { this.points.visible = v }
  /** roofed 是頭上有東西遮著多少 0..1，在隧道裡看不到飄雪。 */
  update(time: number, camera: THREE.PerspectiveCamera, pixelHeight: number, roofed = 0) {
    this.uniforms.open.value = 1 - roofed
    this.uniforms.time.value = time
    this.uniforms.center.value.copy(camera.position)
    this.uniforms.scale.value = pixelHeight / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
  }
}

/** 從背包飛向小屋的包裹。 */
export class FlyingParcels {
  private readonly items: { mesh: THREE.Mesh; from: THREE.Vector3; to: THREE.Vector3; t: number }[] = []
  private readonly scene: THREE.Scene
  private readonly geometry = new THREE.BoxGeometry(0.85, 0.72, 0.6)
  private readonly material = new THREE.MeshStandardMaterial({ color: '#cf955c', flatShading: true, emissive: '#cf955c', emissiveIntensity: 0.25 })

  constructor(scene: THREE.Scene) { this.scene = scene }

  throw(from: THREE.Vector3, to: THREE.Vector3) {
    const mesh = new THREE.Mesh(this.geometry, this.material)
    mesh.castShadow = true
    mesh.position.copy(from)
    this.scene.add(mesh)
    this.items.push({ mesh, from: from.clone(), to: to.clone(), t: 0 })
  }

  clear() {
    for (const i of this.items) this.scene.remove(i.mesh)
    this.items.length = 0
  }

  /** 回傳這一幀抵達小屋的位置。 */
  update(dt: number) {
    const arrived: THREE.Vector3[] = []
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i]
      it.t += dt / 0.55
      it.mesh.position.lerpVectors(it.from, it.to, Math.min(1, it.t))
      it.mesh.position.y += Math.sin(Math.min(1, it.t) * Math.PI) * 2.6
      it.mesh.rotation.set(it.t * 6, it.t * 4, 0)
      if (it.t >= 1) {
        this.scene.remove(it.mesh)
        this.items.splice(i, 1)
        arrived.push(it.to)
      }
    }
    return arrived
  }
}

const RUSH_BOX = 26
/**
 * 速度感：空中的雪粒停在原地，人衝過去時從兩旁飛過，愈快拉得愈長。
 * 一直都在場景裡，strength 是 0 時不畫，切換時才不會重編著色器。
 */
export class RushingSnow {
  readonly mesh: THREE.Mesh
  /** 多明顯 0..1 */
  strength = 0
  /** 往哪裡滑、多快（公尺／秒） */
  readonly motion = new THREE.Vector3()

  constructor(scene: THREE.Object3D, count = 520) {
    const seeds = new Float32Array(count * 4 * 3), corners = new Float32Array(count * 4 * 3), index: number[] = []
    for (let i = 0; i < count; i++) {
      const seed = [Math.random() * RUSH_BOX, Math.random() * RUSH_BOX, Math.random() * RUSH_BOX], kind = Math.random()
      for (let k = 0; k < 4; k++) {
        seeds.set(seed, (i * 4 + k) * 3)
        corners.set([k % 2 ? 1 : -1, k < 2 ? 0 : 1, kind], (i * 4 + k) * 3)
      }
      const o = i * 4
      index.push(o, o + 1, o + 2, o + 1, o + 3, o + 2)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(seeds, 3))
    g.setAttribute('corner', new THREE.BufferAttribute(corners, 3))
    g.setIndex(index)
    const uniforms = { center: { value: new THREE.Vector3() }, motion: { value: this.motion }, strength: { value: 0 } }
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms,
      vertexShader: /* glsl */ `
        uniform vec3 center; uniform vec3 motion; uniform float strength;
        attribute vec3 corner; varying float glow; varying vec2 at; varying float kind;
        void main() {
          vec3 p = mod(position - center, ${RUSH_BOX.toFixed(1)}) - ${(RUSH_BOX / 2).toFixed(1)};
          vec4 head = viewMatrix * vec4(p + center, 1.0), tail = viewMatrix * vec4(p + center + motion * 0.04, 1.0);
          vec2 run = tail.xy / max(0.3, -tail.z) - head.xy / max(0.3, -head.z);
          vec2 way = length(run) > 0.0001 ? normalize(run) : vec2(0.0, 1.0);
          float far = -head.z, wide = 0.016 + corner.z * 0.018;
          // 中間留給人和前面的路，只畫在兩旁
          float aside = length(head.xy) / max(0.3, far);
          glow = strength * smoothstep(1.2, 2.6, min(far, -tail.z)) * (1.0 - smoothstep(9.0, 13.0, far)) * smoothstep(0.16, 0.45, aside);
          vec4 view = mix(head, tail, corner.y);
          view.xy += vec2(-way.y, way.x) * corner.x * wide + way * (corner.y * 2.0 - 1.0) * wide;
          at = corner.xy; kind = corner.z;
          gl_Position = glow > 0.003 ? projectionMatrix * view : vec4(2.0, 2.0, 2.0, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying float glow; varying vec2 at; varying float kind;
        void main() {
          float soft = (1.0 - abs(at.x)) * smoothstep(0.0, 0.25, at.y) * smoothstep(1.0, 0.75, at.y);
          // 雪地上白色看不見，一半帶一點藍
          gl_FragColor = vec4(kind < 0.5 ? vec3(1.0) : vec3(0.3, 0.45, 0.78), glow * min(1.0, soft * 1.6));
          #include <colorspace_fragment>
        }`,
    }))
    this.mesh.frustumCulled = false
    this.mesh.onBeforeRender = (_r, _s, camera) => {
      uniforms.center.value.setFromMatrixPosition(camera.matrixWorld)
      uniforms.strength.value = this.strength
      ;(this.mesh.material as THREE.ShaderMaterial).uniformsNeedUpdate = true
    }
    scene.add(this.mesh)
  }
}
