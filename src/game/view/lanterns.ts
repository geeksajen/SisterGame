import * as THREE from 'three'
import type { Lantern, Resort } from '../resort'
import { clamp } from '../terrain'
import type { Materials } from './atmosphere'
import { discard } from './discard'
import { painted } from './models'
import { TUCK } from './rack'

/** 黃昏亮起的橘燈。和 lamps.ts 一樣不加真的燈：光暈是永遠面向鏡頭的圓，雪上的光是疊上去的一層亮色。 */

/** 雪上的光一格幾公尺、一塊幾公尺，以及浮在雪面上多高 */
const CELL = 3, PATCH = 60, LIFT = 0.12
/** 光從中間往外暗得多快，以及最亮的地方加上多少紅、綠、藍 */
const FADE = 2.4, WARM = [0.56, 0.24, 0.03]
/** 光暈半徑（公尺）；靠近時最多佔畫面多大，坐纜椅經過才不會整片橘色 */
const GLOW = 8.5, MOST = 0.34

const haloVertex = /* glsl */ `
varying vec2 vAt;
void main() {
  vAt = position.xy * 2.0;
  vec4 at = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  at.xy += vAt * min(${GLOW.toFixed(1)}, -at.z * ${MOST.toFixed(2)});
  // 往鏡頭挪一點，才不會被自己的燈桿切掉一半
  at.z += 0.5;
  gl_Position = projectionMatrix * at;
}`
const haloFragment = /* glsl */ `
uniform float level; varying vec2 vAt;
void main() {
  float r = length(vAt), fade = max(0.0, 1.0 - r), core = smoothstep(0.2, 0.0, r), near = smoothstep(0.42, 0.1, r);
  gl_FragColor = vec4(mix(vec3(1.0, 0.4, 0.04), vec3(1.0, 0.9, 0.5), core), max(fade * fade * 0.8, near * 0.95) * level);
  #include <colorspace_fragment>
}`
const haloMaterial = () => new THREE.ShaderMaterial({ uniforms: { level: { value: 0 } }, vertexShader: haloVertex, fragmentShader: haloFragment, transparent: true, depthWrite: false, fog: false })
const poolMaterial = () => new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 })
/** 燈桿，頂端在原點；插進雪裡一公尺。 */
const stemGeometry = (tall: number) => painted(new THREE.CylinderGeometry(0.1, 0.14, tall + 1, 6), '#4b5876', { at: [0, -(tall + 1) / 2, 0] })

/** 一塊雪地上的光；沒有照到的地方不畫，全部照不到是 null。 */
function poolGeometry(resort: Resort, x0: number, z0: number, lanterns: readonly Lantern[]) {
  const n = PATCH / CELL, side = n + 1, bright: number[] = [], position: number[] = [], color: number[] = [], index: number[] = []
  for (let r = 0; r <= n; r++) for (let c = 0; c <= n; c++) {
    const x = x0 + c * CELL, z = z0 + r * CELL
    let b = 0, gap = Infinity
    for (const l of lanterns) {
      const far = Math.hypot(l.x - x, l.z - z)
      gap = Math.min(gap, far - l.reach)
      b += Math.max(0, 1 - far / l.reach) ** FADE
    }
    b = clamp(b, 0, 1)
    bright.push(b)
    position.push(x, gap < CELL * 2 ? resort.heightAt(x, z) + LIFT : 0, z)
    color.push(...WARM.map((v) => v * b))
  }
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    const a = r * side + c
    if ([a, a + 1, a + side, a + side + 1].some((k) => bright[k])) index.push(a, a + side, a + 1, a + 1, a + side, a + side + 1)
  }
  if (!index.length) return null
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3))
  g.setIndex(index)
  return g
}

/** 整座雪場的橘燈。燈桿一直都在，光只有黃昏才亮。 */
export class LanternsView {
  readonly root = new THREE.Group()
  private readonly lit = new THREE.Group()
  private readonly resort: Resort
  private readonly halo = haloMaterial()
  private readonly pool = poolMaterial()

  constructor(materials: Materials, resort: Resort) {
    this.resort = resort
    const { lanterns } = resort, at = new THREE.Object3D(), poles = lanterns.filter((l) => l.pole), stubs = lanterns.filter((l) => !l.pole)
    const halos = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), this.halo, lanterns.length)
    const place = (mesh: THREE.InstancedMesh, spots: readonly Lantern[]) => {
      spots.forEach((l, i) => {
        at.position.set(l.x, l.y, l.z)
        at.updateMatrix()
        mesh.setMatrixAt(i, at.matrix)
      })
      mesh.frustumCulled = false
      return mesh
    }
    halos.renderOrder = 3
    this.lit.add(place(halos, lanterns))
    this.root.add(this.lit, ...([[6.2, poles], [0.9, stubs]] as const).filter(([, spots]) => spots.length).map(([tall, spots]) => place(new THREE.InstancedMesh(stemGeometry(tall), materials.painted, spots.length), spots)))
    this.update(0)
  }

  /** 雪上的光，一塊一塊做，載入時才不會卡。 */
  steps() {
    const near = new Map<string, { x: number; z: number; lanterns: Lantern[] }>()
    for (const l of this.resort.lanterns) {
      for (let i = Math.floor((l.x - l.reach) / PATCH); i <= Math.floor((l.x + l.reach) / PATCH); i++) {
        for (let j = Math.floor((l.z - l.reach) / PATCH); j <= Math.floor((l.z + l.reach) / PATCH); j++) {
          const key = `${i},${j}`, patch = near.get(key) ?? { x: i * PATCH, z: j * PATCH, lanterns: [] }
          patch.lanterns.push(l)
          near.set(key, patch)
        }
      }
    }
    return [...near.values()].map(({ x, z, lanterns }) => () => {
      const g = poolGeometry(this.resort, x, z, lanterns)
      if (g) this.lit.add(new THREE.Mesh(g, this.pool))
    })
  }

  update(level: number) {
    this.lit.visible = level > 0
    this.halo.uniforms.level.value = this.pool.opacity = level
  }
}

/** 首頁人旁邊的路燈：黃昏才有，和衣架一樣只有畫面，出發時縮回雪裡。 */
export class HomeLantern {
  readonly root = new THREE.Group()
  /** 要不要擺出來 */
  out = false
  private readonly shared: Materials
  private readonly stem: THREE.Mesh
  private readonly halo: THREE.InstancedMesh
  private readonly glow = haloMaterial()
  private readonly pool = new THREE.Mesh(new THREE.BufferGeometry(), poolMaterial())
  private size = 0

  constructor(scene: THREE.Scene, materials: Materials) {
    this.shared = materials
    this.stem = new THREE.Mesh(stemGeometry(HOME_TALL), materials.painted)
    this.halo = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), this.glow, 1)
    this.halo.setMatrixAt(0, new THREE.Matrix4())
    this.halo.renderOrder = 3
    this.stem.frustumCulled = this.halo.frustumCulled = this.pool.frustumCulled = false
    this.root.add(this.stem, this.halo, this.pool)
    this.root.visible = false
    scene.add(this.root)
  }

  /** 燈有多亮 0..1，照在旁邊的人身上用。 */
  get level() { return this.size }

  place(resort: Resort, x: number, z: number) {
    const { position } = this.stem
    // 鏡頭微微移動時不用重算
    if (this.pool.geometry.index && Math.hypot(position.x - x, position.z - z) < 0.5) return
    const y = resort.heightAt(x, z) + HOME_TALL
    position.set(x, y, z)
    this.halo.position.copy(position)
    this.pool.geometry.dispose()
    this.pool.geometry = poolGeometry(resort, x - PATCH / 2, z - PATCH / 2, [{ x, y, z, reach: 23, pole: true }]) ?? new THREE.BufferGeometry()
  }
  update(dt: number) {
    this.size = clamp(this.size + (this.out ? dt : -dt) / TUCK, 0, 1)
    this.root.visible = this.size > 0
    this.stem.scale.setScalar(Math.max(this.size, 0.001))
    this.glow.uniforms.level.value = (this.pool.material as THREE.MeshBasicMaterial).opacity = this.size
  }
  /** 直接收掉，不慢慢暗。 */
  stow() {
    this.out = this.root.visible = false
    this.size = 0
  }
  dispose() { discard(this.root, this.shared) }
}
const HOME_TALL = 6.2
