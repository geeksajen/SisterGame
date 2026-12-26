import * as THREE from 'three'
import type { Resort } from '../resort'
import { clamp, lerp } from '../terrain'
import type { Animal, Species, Wildlife } from '../wildlife'
import { addGlow, Batch, glowAt } from './batch'
import { merged, painted, type Place } from './models'

/** 雪兔、狐狸和髭羚的畫面。身體、頭、腿和尾巴分開畫，才能跳躍、轉頭和擺動。 */

type Vec3 = [number, number, number]

const ball = (color: string, at: Vec3, size: Vec3, turn: Vec3 = [0, 0, 0], detail = 1) => painted(new THREE.IcosahedronGeometry(1, detail), color, { at, size, turn })
const cone = (color: string, r: number, h: number, place: Place, sides = 5) => painted(new THREE.ConeGeometry(r, h, sides), color, place)
/** 從上往下的一條腿，原點在腿根。 */
const limb = (color: string, top: number, bottom: number, length: number, z = 0, lean = 0) =>
  painted(new THREE.CylinderGeometry(top, bottom, length, 5), color, { at: [0, -length / 2, z], turn: [lean, 0, 0] })
const both = (make: (side: number) => THREE.BufferGeometry[]) => [-1, 1].flatMap(make)

interface Joint { at: Vec3; geometry: THREE.BufferGeometry }
/** 一種動物的零件；座標以公尺計，面向 −z，原點在腳下。 */
interface Build {
  size: number
  body: THREE.BufferGeometry
  head: Joint
  /** 前腿和後腿各畫兩次，x 是左右的距離 */
  front: Joint
  hind: Joint
  tail?: Joint
  /** 跑步時腿擺動的幅度，以及身體前後起伏的程度 */
  swing: number
  rock: number
}

const HARE = { fur: '#f4ede2', shade: '#d9c9b4', ear: '#4a3f45', pink: '#f0a9a4', eye: '#1f2030' }
const FOX = { fur: '#e8792b', deep: '#c95d1b', white: '#fff6ea', dark: '#3a2c30', eye: '#1f2030' }
const SEROW = { fur: '#8d7763', dark: '#54433a', ruff: '#efe3cf', horn: '#2f2a2c', eye: '#17171f' }

const BUILDS: Record<Species, () => Build> = {
  hare: () => ({
    size: 1.55, swing: 1, rock: 0.42,
    body: merged([
      ball(HARE.fur, [0, 0.3, 0.12], [0.2, 0.21, 0.27]), ball(HARE.fur, [0, 0.29, -0.12], [0.155, 0.17, 0.2]),
      ball(HARE.shade, [0, 0.4, 0.06], [0.13, 0.12, 0.24]), ball('#ffffff', [0, 0.33, 0.4], [0.085, 0.085, 0.08], [0, 0, 0], 0),
    ]),
    head: {
      at: [0, 0.42, -0.24],
      geometry: merged([
        ball(HARE.fur, [0, 0.07, -0.07], [0.125, 0.13, 0.155]), ball('#ffffff', [0, 0.03, -0.18], [0.075, 0.06, 0.06]), ball(HARE.pink, [0, 0.065, -0.235], [0.022, 0.018, 0.015], [0, 0, 0], 0),
        ...both((s) => [
          ball(HARE.eye, [s * 0.108, 0.1, -0.12], [0.022, 0.03, 0.03], [0, 0, 0], 0),
          ball(HARE.fur, [s * 0.062, 0.32, 0.015], [0.047, 0.185, 0.032], [0.18, 0, -s * 0.14]), ball(HARE.pink, [s * 0.062, 0.31, -0.012], [0.027, 0.13, 0.02], [0.18, 0, -s * 0.14], 0),
          ball(HARE.ear, [s * 0.085, 0.46, 0.042], [0.036, 0.062, 0.034], [0.18, 0, -s * 0.14], 0),
        ]),
      ]),
    },
    front: { at: [0.085, 0.2, -0.18], geometry: merged([limb(HARE.fur, 0.045, 0.036, 0.19), ball('#ffffff', [0, -0.18, -0.03], [0.042, 0.03, 0.065], [0, 0, 0], 0)]) },
    hind: { at: [0.13, 0.23, 0.2], geometry: merged([ball(HARE.fur, [0, -0.04, -0.01], [0.075, 0.125, 0.135]), ball('#ffffff', [0, -0.2, -0.07], [0.05, 0.032, 0.14], [0, 0, 0], 0)]) },
  }),
  fox: () => ({
    size: 1.4, swing: 0.75, rock: 0.24,
    body: merged([
      ball(FOX.fur, [0, 0.5, 0.2], [0.155, 0.165, 0.28]), ball(FOX.fur, [0, 0.51, -0.14], [0.165, 0.185, 0.26]), ball(FOX.deep, [0, 0.6, 0.04], [0.1, 0.09, 0.38]),
      ball(FOX.white, [0, 0.46, -0.3], [0.115, 0.15, 0.12]),
    ]),
    head: {
      at: [0, 0.62, -0.34],
      geometry: merged([
        ball(FOX.fur, [0, 0.08, -0.06], [0.145, 0.13, 0.145]), cone(FOX.white, 0.1, 0.22, { at: [0, 0.035, -0.22], turn: [-Math.PI / 2, 0, 0] }, 6), ball(FOX.dark, [0, 0.045, -0.305], [0.036, 0.034, 0.034], [0, 0, 0], 0),
        ...both((s) => [
          ball(FOX.white, [s * 0.095, 0.03, -0.12], [0.06, 0.055, 0.07], [0, 0, 0], 0), ball(FOX.eye, [s * 0.075, 0.105, -0.178], [0.02, 0.026, 0.02], [0, 0, 0], 0),
          cone(FOX.fur, 0.068, 0.17, { at: [s * 0.088, 0.24, -0.02], turn: [0, 0, -s * 0.16] }, 4), cone(FOX.dark, 0.045, 0.1, { at: [s * 0.094, 0.29, -0.015], turn: [0, 0, -s * 0.16] }, 4),
        ]),
      ]),
    },
    front: { at: [0.095, 0.42, -0.24], geometry: merged([limb(FOX.fur, 0.05, 0.036, 0.22), painted(new THREE.CylinderGeometry(0.036, 0.036, 0.2, 5), FOX.dark, { at: [0, -0.31, 0] }), ball(FOX.dark, [0, -0.4, -0.025], [0.042, 0.028, 0.06], [0, 0, 0], 0)]) },
    hind: { at: [0.095, 0.44, 0.32], geometry: merged([ball(FOX.fur, [0, -0.05, 0], [0.066, 0.13, 0.1]), limb(FOX.fur, 0.045, 0.036, 0.26, 0.03, -0.1), painted(new THREE.CylinderGeometry(0.036, 0.034, 0.16, 5), FOX.dark, { at: [0, -0.34, 0.03] }), ball(FOX.dark, [0, -0.42, 0.005], [0.042, 0.028, 0.06], [0, 0, 0], 0)]) },
    tail: { at: [0, 0.54, 0.42], geometry: merged([ball(FOX.fur, [0, -0.03, 0.2], [0.088, 0.088, 0.24]), ball(FOX.deep, [0, -0.03, 0.34], [0.1, 0.1, 0.15]), ball(FOX.white, [0, -0.03, 0.5], [0.075, 0.075, 0.12])]) },
  }),
  serow: () => ({
    size: 1.35, swing: 0.7, rock: 0.3,
    body: merged([
      ball(SEROW.fur, [0, 0.7, 0.2], [0.3, 0.32, 0.4]), ball(SEROW.fur, [0, 0.74, -0.16], [0.31, 0.34, 0.34]), ball(SEROW.dark, [0, 0.95, 0.06], [0.16, 0.13, 0.46]),
      ball(SEROW.ruff, [0, 0.86, -0.4], [0.26, 0.29, 0.19]), ball(SEROW.ruff, [0, 0.8, 0.6], [0.09, 0.11, 0.07], [0, 0, 0], 0),
    ]),
    head: {
      at: [0, 0.99, -0.46],
      geometry: merged([
        ball(SEROW.fur, [0, 0.15, -0.08], [0.165, 0.17, 0.17]), ball(SEROW.ruff, [0, 0.04, -0.06], [0.19, 0.13, 0.15]), ball(SEROW.ruff, [0, 0.08, -0.25], [0.1, 0.09, 0.12]), ball(SEROW.horn, [0, 0.075, -0.37], [0.05, 0.04, 0.03], [0, 0, 0], 0),
        ...both((s) => [
          ball(SEROW.eye, [s * 0.128, 0.18, -0.18], [0.028, 0.034, 0.034], [0, 0, 0], 0),
          cone(SEROW.fur, 0.065, 0.24, { at: [s * 0.23, 0.22, 0], turn: [0, 0, -s * 1.15] }, 4), cone(SEROW.horn, 0.042, 0.24, { at: [s * 0.07, 0.4, 0], turn: [0.45, 0, -s * 0.1] }),
        ]),
      ]),
    },
    front: { at: [0.15, 0.56, -0.24], geometry: merged([limb(SEROW.fur, 0.1, 0.065, 0.3), limb(SEROW.dark, 0.065, 0.055, 0.52), ball(SEROW.horn, [0, -0.52, -0.02], [0.06, 0.05, 0.075], [0, 0, 0], 0)]) },
    hind: { at: [0.15, 0.58, 0.36], geometry: merged([ball(SEROW.fur, [0, -0.06, 0], [0.12, 0.2, 0.16]), limb(SEROW.dark, 0.07, 0.055, 0.54), ball(SEROW.horn, [0, -0.54, -0.02], [0.06, 0.05, 0.075], [0, 0, 0], 0)]) },
  }),
}

/** 多遠以內才畫 */
const SEEN = 240

interface Parts { build: Build; body: Batch; head: Batch; front: Batch; hind: Batch; tail: Batch | null }

export class AnimalsView {
  private readonly glow = { value: 0 }
  private readonly parts: Record<Species, Parts>
  private readonly resort: Resort
  private readonly root = new THREE.Object3D()
  private readonly joint = new THREE.Object3D()
  private readonly matrix = new THREE.Matrix4()

  constructor(parent: THREE.Object3D, resort: Resort) {
    this.resort = resort
    this.root.rotation.order = this.joint.rotation.order = 'YXZ'
    const material = new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.95, vertexColors: true })
    material.onBeforeCompile = (shader) => addGlow(shader, this.glow)
    const batch = (geometry: THREE.BufferGeometry, limit: number) => {
      const b = new Batch(geometry, material, limit)
      parent.add(b.mesh)
      return b
    }
    const make = (kind: Species): Parts => {
      const build = BUILDS[kind]()
      return {
        build, body: batch(build.body, 24), head: batch(build.head.geometry, 24), front: batch(build.front.geometry, 48), hind: batch(build.hind.geometry, 48),
        tail: build.tail ? batch(build.tail.geometry, 24) : null,
      }
    }
    this.parts = { hare: make('hare'), fox: make('fox'), serow: make('serow') }
  }

  /** wildlife 為 null 時什麼都不畫。 */
  update(wildlife: Wildlife | null, eye: { x: number; z: number }, time: number, night: number) {
    this.glow.value = glowAt(night)
    if (wildlife) for (const a of wildlife.near) if (Math.hypot(a.x - eye.x, a.z - eye.z) < SEEN) this.draw(a, time)
    for (const p of Object.values(this.parts)) for (const b of [p.body, p.head, p.front, p.hind, p.tail]) b?.flush()
  }

  /** 接在身體上的一個零件。 */
  private add(batch: Batch, [x, y, z]: Vec3, turn: Vec3) {
    this.joint.position.set(x, y, z)
    this.joint.rotation.set(...turn)
    this.joint.updateMatrix()
    batch.add(this.matrix.multiplyMatrices(this.root.matrix, this.joint.matrix))
  }

  private draw(a: Animal, time: number) {
    const { kind } = a.herd, { build, body, head, front, hind, tail } = this.parts[kind]
    const { root, resort } = this, run = clamp(a.speed / 9, 0, 1), id = a.scale * 97
    const pitch = Math.atan(resort.gradeAlong(a.x, a.z, a.heading, 1)), roll = Math.atan(resort.gradeAlong(a.x, a.z, a.heading + Math.PI / 2, 0.8))

    // 狐狸抓老鼠：蹲低、高高跳起、一頭栽進雪裡，再拔出來
    const d = a.dive, up = clamp((d - 0.22) / 0.2, 0, 1), stuck = clamp((d - 0.36) / 0.08, 0, 1) * (1 - clamp((d - 0.86) / 0.1, 0, 1))
    const jump = d ? Math.sin(up * Math.PI) * 0.75 : 0
    const nose = d ? Math.sin(clamp(up * 1.6, 0, 1) * Math.PI) * 0.4 - stuck * 0.95 : 0
    // 起跳時身體往上仰，落下時往下
    const rock = Math.sin(a.gait) * build.rock * run

    root.position.set(a.x, a.y + a.lift + (jump - stuck * 0.1) * a.scale - 0.02, a.z)
    root.rotation.set(-pitch + rock + nose, -a.heading, -roll)
    root.scale.setScalar(build.size * a.scale)
    root.updateMatrix()
    body.add(root.matrix)

    const breath = Math.sin(time * 2.2 + id) * 0.03
    // 吃草或聞雪時低頭；發現人就抬起來
    const graze = kind === 'fox' ? 0 : Math.max(0, Math.sin(time * 0.35 + id) - 0.45) * 1.1 * (1 - a.alert) * (1 - run)
    this.add(head, build.head.at, [breath - graze + a.alert * 0.1 - rock * 0.6 - stuck * 0.3, -a.look * (1 - run), 0])

    const still = kind === 'hare' ? 0 : 1
    for (const s of [-1, 1]) {
      // 慢慢走時對角的腳一起動，跑起來時前後腳各自併在一起
      const walk = Math.sin(a.gait + (s > 0 ? 0 : Math.PI)) * 0.45 * still * clamp(a.speed, 0, 1)
      const reach = Math.sin(a.gait + 0.5) * build.swing, push = Math.sin(a.gait + Math.PI + 0.2) * build.swing
      const [fx, fy, fz] = build.front.at, [hx, hy, hz] = build.hind.at
      this.add(front, [s * fx, fy, fz], [lerp(walk, reach, run) + up * (1 - stuck) * (d ? 0.9 : 0), 0, 0])
      this.add(hind, [s * hx, hy, hz], [lerp(-walk, push, run) - stuck * 0.4, 0, 0])
    }
    if (tail && build.tail) {
      const wag = Math.sin(time * (stuck ? 13 : 1.8) + id) * (stuck ? 0.5 : 0.18) * (1 - run)
      this.add(tail, build.tail.at, [lerp(-0.55, 0.08, Math.max(run, a.alert * 0.5)) + stuck * 1.1 + rock * 0.8, wag, 0])
    }
  }
}
