import * as THREE from 'three'
import { groundHeight } from '../terrain'
import type { Materials } from './atmosphere'

export type Ground = (x: number, z: number) => number

interface Flake { p: THREE.Vector3; v: THREE.Vector3; size: number; life: number; span: number }

/** 雪屑：轉彎、落地、摔倒和雪崩都共用這個粒子池。 */
export class SnowSpray {
  /** 目前場地的雪面高度，雪屑落到這裡就消失 */
  ground: Ground = groundHeight
  private readonly pool: Flake[] = []
  private readonly mesh: THREE.InstancedMesh
  private readonly dummy = new THREE.Object3D()
  private next = 0

  constructor(scene: THREE.Scene, materials: Materials, size = 420) {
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

  clear() { for (const f of this.pool) f.life = 0 }

  update(dt: number) {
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

const SNOW_BOX = 44
/** 飄雪：在著色器內以鏡頭為中心循環，永遠圍繞著玩家。 */
export class Snowfall {
  private readonly uniforms = {
    time: { value: 0 }, center: { value: new THREE.Vector3() }, scale: { value: 1 },
  }

  constructor(scene: THREE.Scene) {
    const data = new Float32Array(900 * 3)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * SNOW_BOX
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(data, 3))
    const points = new THREE.Points(g, new THREE.ShaderMaterial({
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
        void main() {
          float d = length(gl_PointCoord - 0.5);
          if (d > 0.5) discard;
          gl_FragColor = vec4(1.0, 1.0, 1.0, 0.85 * smoothstep(0.5, 0.35, d));
        }`,
    }))
    points.frustumCulled = false
    scene.add(points)
  }

  update(time: number, camera: THREE.PerspectiveCamera, pixelHeight: number) {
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
