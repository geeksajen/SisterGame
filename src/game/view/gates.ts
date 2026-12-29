import * as THREE from 'three'
import { centreOf, type Gate, type Line, type Track } from '../gates'
import type { Materials } from './atmosphere'
import { discard } from './discard'
import * as models from './models'
import { signTexture } from './signs'

/** 紅門、藍門輪流 */
const COLORS = ['#e8402f', '#1f6fd6']
const RED = 0, BLUE = 1
/** 旗子和拱門自己亮多少，逆光時才看得出是紅是藍；晚上再加亮一點 */
const GLOW = 0.32
const NIGHT_GLOW = 0.34
/** 起點的拱門立在出發的人前方幾公尺，選雪板時才看得到名牌 */
const AHEAD = 7
/** 旗布有多寬的一半；旗子往外側偏這麼多，才不會占到要通過的地方 */
const FLAG_HALF = 0.55
/** 橫樑離雪面多高。鏡頭跟在後面會從底下穿過去，太低就會撞上 */
const CLEAR = 4.6
/** 被蹭到的旗子往前倒多少、多久晃完 */
const BEND = 1.15
const SWING = 1.4

/** 競速賽道的畫面：旗門、起點與終點的拱門，以及雪地上的標線。 */
export class GatesView {
  private readonly root = new THREE.Group()
  private readonly track: Track
  private readonly mat: Materials
  private readonly paints: THREE.MeshStandardMaterial[]
  /** 紅旗和藍旗 */
  private readonly flags: THREE.InstancedMesh[]
  /** 正在晃的旗子，以及已經晃了幾秒。每一門兩支：第 i 門的內側是 2i，外側是 2i + 1 */
  private readonly swinging = new Map<number, number>()
  private readonly dummy = new THREE.Object3D()
  /** 起點拱門上那塊名牌的正中央 */
  readonly sign = new THREE.Vector3()

  constructor(scene: THREE.Scene, materials: Materials, track: Track) {
    this.track = track
    this.mat = materials
    const { gates, finish, event, start, run } = track
    this.paints = COLORS.map((color) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: GLOW, flatShading: true, roughness: 0.9 }))
    this.flags = this.paints.map((paint, i) => {
      const flags = new THREE.InstancedMesh(models.gateFlagGeometry(), paint, Math.ceil((gates.length - i) / 2) * 2)
      flags.castShadow = true
      flags.frustumCulled = false
      return flags
    })
    this.straighten()

    const across = (d: number): [number, number] => [finish.x + Math.cos(finish.heading) * d, finish.z + Math.sin(finish.heading) * d]
    const line = new THREE.Mesh(models.checkerGeometry([across(-run.width), across(run.width)], this.height), materials.ramp)
    line.receiveShadow = true
    const gateway = centreOf(track.resort, run, start.along + AHEAD), entrance = this.arch(gateway, 4.6, event.name, '競速練習　START', BLUE)
    entrance.children.at(-1)!.getWorldPosition(this.sign).setX(gateway.x).setZ(gateway.z)
    this.root.add(
      ...this.flags, new THREE.Mesh(this.stripes(), materials.ramp), line,
      entrance,
      this.arch(finish, 9, '終點', 'FINISH', RED),
    )
    scene.add(this.root)
  }

  dispose() { discard(this.root, this.mat) }

  private readonly height = (x: number, z: number) => this.track.resort.heightAt(x, z)

  /** 讓所有旗子站好，重新出發時使用。 */
  straighten() {
    this.swinging.clear()
    for (let n = 0; n < this.track.gates.length * 2; n++) this.stand(n, 0)
  }
  /** 身體蹭到第 index 門內側或外側的旗子。 */
  brush(index: number, outer: boolean) { this.swinging.set(index * 2 + (outer ? 1 : 0), 0) }

  update(dt: number, night: number) {
    for (const paint of this.paints) paint.emissiveIntensity = GLOW + night * NIGHT_GLOW
    for (const [n, before] of this.swinging) {
      const t = before + dt
      if (t < SWING) this.swinging.set(n, t)
      else this.swinging.delete(n)
      // 一下子被推倒，再彈回來晃幾下
      this.stand(n, t < SWING ? BEND * Math.cos(t * 11) * Math.min(1, t * 25) * (1 - t / SWING) ** 2 : 0)
    }
  }

  /** 插好一支旗子；bend 是往下坡倒多少（弧度）。 */
  private stand(n: number, bend: number) {
    const i = n >> 1, gate = this.track.gates[i], outer = n % 2 === 1, spot = outer ? gate.outer : gate.inner
    const aside = gate.side * (outer ? FLAG_HALF : -FLAG_HALF)
    const x = spot.x + Math.cos(gate.heading) * aside, z = spot.z + Math.sin(gate.heading) * aside
    this.dummy.position.set(x, this.height(x, z), z)
    this.dummy.rotation.set(-bend, -gate.heading, 0, 'YXZ')
    this.dummy.updateMatrix()
    const flags = this.flags[i % 2]
    flags.setMatrixAt((i >> 1) * 2 + (n % 2), this.dummy.matrix)
    flags.instanceMatrix.needsUpdate = true
  }

  /** 雪地上的標線，從內側的旗子畫到外側，一眼看出要從哪裡過。 */
  private stripes() {
    const position: number[] = [], colors: number[] = [], color = new THREE.Color()
    this.track.gates.forEach((gate, i) => {
      color.set(COLORS[i % 2])
      const corner = (t: number, ahead: number) => this.along(gate, t, ahead)
      for (let k = 0; k < 6; k++) {
        const a = k / 6, b = (k + 1) / 6
        position.push(...corner(a, -0.16), ...corner(b, -0.16), ...corner(a, 0.16), ...corner(b, -0.16), ...corner(b, 0.16), ...corner(a, 0.16))
        for (let v = 0; v < 6; v++) colors.push(color.r, color.g, color.b)
      }
    })
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
    g.computeVertexNormals()
    return g
  }
  /** 兩支旗中間的雪面：t 從內側的 0 到外側的 1，ahead 是往下坡移多少公尺。 */
  private along({ inner, outer, heading }: Gate, t: number, ahead: number) {
    const x = inner.x + (outer.x - inner.x) * t + Math.sin(heading) * ahead, z = inner.z + (outer.z - inner.z) * t - Math.cos(heading) * ahead
    return [x, this.height(x, z) + 0.1, z]
  }

  /** 橫跨賽道的拱門，兩面都掛名牌；half 是柱子離中央多遠，paint 是紅或藍。 */
  private arch({ x, z, heading }: Line, half: number, name: string, small: string, paint: number) {
    const base = this.height(x, z), group = new THREE.Group()
    const foot = (d: number) => this.height(x + Math.cos(heading) * d, z + Math.sin(heading) * d) - base
    const left = foot(-half), right = foot(half), top = Math.max(left, right, 0) + CLEAR
    const parts = models.archGeometry(half, left, right, top)
    const frame = new THREE.Mesh(parts.frame, this.paints[paint])
    frame.castShadow = true
    group.add(frame, new THREE.Mesh(parts.knobs, this.mat.gate))
    const face = new THREE.MeshBasicMaterial({ map: signTexture(name, small, COLORS[paint]) })
    for (const side of [1, -1]) {
      const board = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 1.72), face)
      board.position.set(0, top + 0.95, side * 0.17)
      board.rotation.y = side > 0 ? 0 : Math.PI
      group.add(board)
    }
    group.position.set(x, base, z)
    group.rotation.y = -heading
    return group
  }
}
