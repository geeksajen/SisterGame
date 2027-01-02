import * as THREE from 'three'
import { createRandom, lerp } from '../terrain'
import { lanternsOf, nightOf, type Look, type Theme } from '../themes'

const standard = (options: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.9, ...options })

/** 全場景共用的材質；換場景時只要改這裡的顏色。 */
export function createMaterials() {
  return {
    snow: standard(),
    /** 真實地形：雪的深淺與遠處的樹林寫在頂點顏色裡 */
    slope: standard({ vertexColors: true }),
    backdrop: standard({ vertexColors: true, side: THREE.DoubleSide }),
    leaves: standard(),
    rock: standard(),
    trunk: standard({ color: '#6b4a3a' }),
    ice: standard({ color: '#63c8f0', roughness: 0.12, transparent: true, opacity: 0.9 }),
    painted: standard({ vertexColors: true }),
    /** 纜椅的透明罩子 */
    hood: standard({ color: '#8cc6f2', roughness: 0.25, transparent: true, opacity: 0.46, side: THREE.DoubleSide, depthWrite: false }),
    ramp: standard({ vertexColors: true, side: THREE.DoubleSide }),
    window: new THREE.MeshBasicMaterial({ color: '#ffdf8a' }),
    smoke: standard({ color: '#ffffff', transparent: true, opacity: 0.45, depthWrite: false }),
    coin: standard({ vertexColors: true, emissive: '#ff9d1e', emissiveIntensity: 0.5, roughness: 0.5 }),
    gate: standard({ color: '#ffc531', emissive: '#ff9d1e', emissiveIntensity: 0.6 }),
    gateDone: standard({ color: '#5fe0a0', emissive: '#22b573', emissiveIntensity: 0.6 }),
    gateMissed: standard({ color: '#9aa7bd', transparent: true, opacity: 0.55 }),
    trail: new THREE.MeshLambertMaterial({ polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    mountainRock: standard({ fog: false }),
    mountainSnow: standard({ fog: false }),
  }
}
export type Materials = ReturnType<typeof createMaterials>

const skyVertex = /* glsl */ `
varying vec3 vDir;
void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`
const skyFragment = /* glsl */ `
uniform vec3 top; uniform vec3 horizon; varying vec3 vDir;
void main() {
  gl_FragColor = vec4(mix(horizon, top, smoothstep(-0.02, 0.42, vDir.y)), 1.0);
  #include <colorspace_fragment>
}`
const auroraVertex = /* glsl */ `
uniform float time; uniform float phase; varying vec2 vUv;
void main() {
  vUv = uv; vec3 p = position;
  p.z += sin(p.x * 0.022 + phase + time * 0.25) * 38.0;
  p.y += sin(p.x * 0.013 + phase + time * 0.18) * 24.0;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`
const auroraFragment = /* glsl */ `
uniform vec3 color; uniform float strength; uniform float time; varying vec2 vUv;
void main() {
  float streak = 0.65 + 0.35 * sin(vUv.x * 150.0 + sin(vUv.x * 37.0 + time * 0.3) * 3.0);
  float a = smoothstep(0.0, 0.12, vUv.y) * pow(1.0 - vUv.y, 1.8) * streak
    * smoothstep(0.0, 0.2, vUv.x) * smoothstep(1.0, 0.8, vUv.x);
  gl_FragColor = vec4(color * a * 0.75 * strength, 1.0);
}`

/** 樹林裡的薄霧，多遠以外完全看不見（公尺） */
const MIST_FAR = 300

/** 天空、遠山、光線，以及四種場景之間的平滑過渡。 */
export class Atmosphere {
  readonly sun = new THREE.DirectionalLight()
  /** 目前窗光強度，給小屋燈光使用 */
  lamps = 0
  /** 橘燈有多亮 */
  lanterns = 0
  /** 薄霧有多濃 0..1。只讓天色變淡、遠處變白，看得出還是原本的早晚 */
  mist = 0

  private readonly materials: Materials
  private readonly fog = new THREE.Fog('#ffffff', 45, 350)
  private readonly ambient = new THREE.HemisphereLight()
  private readonly sky = new THREE.Group()
  private readonly mountains = new THREE.Group()
  private readonly skyColors = { top: { value: new THREE.Color() }, horizon: { value: new THREE.Color() } }
  private readonly aurora = { time: { value: 0 }, strength: { value: 0 } }
  private readonly auroraGroup = new THREE.Group()
  private readonly disc: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>
  private readonly stars: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>
  /** 太陽相對於玩家的方向 */
  private readonly sunFrom = new THREE.Vector3()
  /** 在真實雪場：看得很遠，遠山是真的地形 */
  private open = false
  /** 陰影畫到玩家周圍多遠 */
  private reach = 0
  private readonly a = new THREE.Color()
  private readonly b = new THREE.Color()

  constructor(scene: THREE.Scene, materials: Materials) {
    this.materials = materials
    scene.fog = this.fog
    scene.add(this.ambient, this.sun, this.sun.target, this.sky, this.mountains)

    this.sun.castShadow = true
    this.sun.shadow.bias = -0.0006
    this.sun.shadow.normalBias = 0.05
    this.sun.shadow.camera.near = 1
    this.shade = 44

    const dome = new THREE.Mesh(new THREE.SphereGeometry(700, 32, 24), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: this.skyColors,
      vertexShader: skyVertex, fragmentShader: skyFragment,
    }))
    dome.renderOrder = -10

    this.disc = new THREE.Mesh(new THREE.CircleGeometry(25, 40), new THREE.MeshBasicMaterial({ fog: false, transparent: true, depthWrite: false }))
    this.disc.position.set(-190, 62, -560)
    this.disc.lookAt(0, 0, 0)
    this.disc.renderOrder = -8

    const rnd = createRandom(11)
    const points: number[] = []
    for (let i = 0; i < 700; i++) {
      const a = rnd() * Math.PI * 2, e = 0.08 + rnd() * 1.3
      points.push(Math.cos(a) * Math.cos(e) * 650, Math.sin(e) * 650, Math.sin(a) * Math.cos(e) * 650)
    }
    this.stars = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ size: 2, sizeAttenuation: false, fog: false, transparent: true, depthWrite: false }))
    this.stars.geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
    this.stars.renderOrder = -9

    const curtains: [string, number, number, number][] = [['#3dffb0', 140, -520, 0], ['#46d6ff', 195, -560, 2], ['#b57bff', 240, -590, 4]]
    curtains.forEach(([color, y, z, phase], i) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1100, 165, 160, 1), new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false,
        uniforms: { ...this.aurora, color: { value: new THREE.Color(color) }, phase: { value: phase } },
        vertexShader: auroraVertex, fragmentShader: auroraFragment,
      }))
      m.position.set(0, y, z)
      m.renderOrder = -7 + i
      this.auroraGroup.add(m)
    })
    this.sky.add(dome, this.disc, this.stars, this.auroraGroup)
    this.sky.traverse((o) => { o.frustumCulled = false })
    this.buildMountains()
    this.enter(false)
  }

  /** 切換場地：雪崩山路，或看得到整座山的真實雪場。 */
  enter(open: boolean) {
    this.open = open
    this.mountains.visible = !open
    this.mist = 0
    this.fog.near = 45
    this.fog.far = 350
    // 天空放大到比真實地形更遠，太陽轉到山腳的方向
    this.sky.scale.setScalar(open ? 12 : 1)
    this.sky.rotation.y = open ? -2.07 : 0
    if (open) this.sunFrom.set(30, 50, 25)
    else this.sunFrom.set(-26, 34, 9)
    this.sun.shadow.camera.far = open ? 180 : 130
    this.sun.shadow.camera.updateProjectionMatrix()
  }

  /** 陰影畫到玩家周圍幾公尺。畫得近一點比較省，自己的影子還是看得到。 */
  set shade(reach: number) {
    if (reach === this.reach) return
    this.reach = reach
    const { shadow } = this.sun
    Object.assign(shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach })
    shadow.camera.updateProjectionMatrix()
    shadow.mapSize.setScalar(reach > 20 ? 2048 : 1024)
    // 大小換了要重新配一張貼圖
    shadow.map?.dispose()
    shadow.map = null
  }

  private buildMountains() {
    const rnd = createRandom(7)
    const between = (a: number, b: number) => a + (b - a) * rnd()
    const rock: number[] = [], snow: number[] = []
    const v = new THREE.Vector3()
    for (let n = 0; n < 25; n++) {
      const angle = (n / 24 - 0.5) * 3.3, d = between(350, 440)
      const cx = Math.sin(angle) * d, cz = -Math.cos(angle) * d
      const h = between(115, 200), r = between(70, 108)
      const g = new THREE.ConeGeometry(r, h, 8, 6).toNonIndexed()
      const p = g.attributes.position
      const jitter = (a: number, b: number, c: number) => Math.sin(a * 1.17 + b * 0.63 + c * 1.61 + cx) * 0.09 * r
      for (let i = 0; i < p.count; i += 3) {
        const face: number[] = []
        let mean = 0
        for (let j = 0; j < 3; j++) {
          v.fromBufferAttribute(p, i + j)
          const { x, y, z } = v
          mean += y / 3 / h + 1 / 6
          const tip = y > h / 2 - 1
          face.push(
            cx + x + (tip ? 0 : jitter(x, y, z)),
            y + h / 2 - 118 + (tip ? 0 : jitter(z, x, y) * 0.6),
            cz + z + (tip ? 0 : jitter(y, z, x)),
          )
        }
        ;(mean + Math.sin(i * 2.1) * 0.13 > 0.5 ? snow : rock).push(...face)
      }
      g.dispose()
    }
    for (const [data, material] of [[rock, this.materials.mountainRock], [snow, this.materials.mountainSnow]] as const) {
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute(data, 3))
      g.computeVertexNormals()
      const m = new THREE.Mesh(g, material)
      m.frustumCulled = false
      this.mountains.add(m)
    }
  }

  private mix(target: THREE.Color, from: Theme, to: Theme, t: number, key: 'top' | 'horizon' | 'snow' | 'sun' | 'ambient' | 'bounce' | 'tree' | 'rock' | 'disc') {
    return target.copy(this.a.set(from[key])).lerp(this.b.set(to[key]), t)
  }

  /** 從遠處看整座山時空氣要更清澈。 */
  set haze(near: number) {
    this.fog.near = near
    this.fog.far = near + 6000
  }

  /** 樹林裡的薄霧。夜裡只有一點點，不然會亮得像白天。 */
  private veil(mist: number, night: number) {
    const pale = mist * lerp(0.6, 0.1, night), { top, horizon } = this.skyColors
    top.value.lerp(this.a.set('#b4bcd6'), pale)
    this.fog.color.copy(horizon.value.lerp(this.a.set('#ebe2e4'), pale))
    this.fog.near = lerp(this.fog.near, 20, mist)
    // 用倒數內插，霧才會平均地變濃
    this.fog.far = 1 / lerp(1 / this.fog.far, 1 / MIST_FAR, mist)
    this.sun.intensity *= 1 - 0.25 * mist
    this.ambient.intensity *= 1 + 0.1 * mist
  }

  /** distance 只用來讓山路的遠山慢慢移動。 */
  update(look: Look, focus: THREE.Vector3, camera: THREE.Camera, time: number, distance = 0) {
    const { current: f, next: n, blend: t } = look
    const m = this.materials
    this.mix(this.skyColors.top.value, f, n, t, 'top')
    const horizon = this.mix(this.skyColors.horizon.value, f, n, t, 'horizon')
    this.fog.color.copy(horizon)
    this.mix(m.snow.color, f, n, t, 'snow')
    m.slope.color.copy(m.snow.color)
    m.backdrop.color.copy(m.snow.color)
    this.mix(m.leaves.color, f, n, t, 'tree')
    this.mix(m.rock.color, f, n, t, 'rock')
    m.trail.color.copy(m.snow.color).lerp(this.skyColors.top.value, 0.34)
    m.mountainRock.color.copy(m.rock.color).lerp(horizon, 0.42)
    m.mountainSnow.color.copy(m.snow.color).lerp(horizon, 0.42)
    this.mix(this.ambient.color, f, n, t, 'ambient')
    this.mix(this.ambient.groundColor, f, n, t, 'bounce')
    this.mix(this.sun.color, f, n, t, 'sun')
    this.mix(this.disc.material.color, f, n, t, 'disc')
    this.ambient.intensity = lerp(f.ambientPower, n.ambientPower, t)
    this.sun.intensity = lerp(f.sunPower, n.sunPower, t)
    this.disc.material.opacity = lerp(f.discOpacity, n.discOpacity, t)
    this.lamps = lerp(f.lamps, n.lamps, t)
    this.lanterns = lanternsOf(look)
    const night = nightOf(look)
    if (this.mist > 0.001) this.veil(this.mist, night)
    this.stars.material.opacity = night
    this.stars.visible = this.auroraGroup.visible = night > 0.01
    this.aurora.strength.value = night
    this.aurora.time.value = time

    this.sky.position.copy(camera.position)
    this.mountains.position.set(camera.position.x, focus.z * 0.3, camera.position.z)
    this.mountains.rotation.y = Math.sin(distance * 0.0007) * 0.35

    // 陰影範圍跟著玩家走，並對齊貼圖格點避免邊緣閃爍
    const step = (this.reach * 2) / this.sun.shadow.mapSize.x * 8
    const snap = (v: number) => Math.round(v / step) * step
    const x = snap(focus.x), z = snap(focus.z - (this.open ? 0 : Math.min(16, this.reach * 0.4)))
    const y = this.open ? snap(focus.y) : z * 0.3
    this.sun.target.position.set(x, y, z)
    this.sun.position.set(x, y, z).add(this.sunFrom)
  }
}
