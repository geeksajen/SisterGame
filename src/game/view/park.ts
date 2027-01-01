import * as THREE from 'three'
import { bankOf, LANE_WIDE, lipOf, reachOf, riseOf, spotOf, type Prop } from '../park'
import type { Park, Resort } from '../resort'
import { clamp, hash2, lerp } from '../terrain'
import { raiseArch } from './arch'
import type { Materials } from './atmosphere'
import * as models from './models'
import { parkSmall, parkTitle } from '../../text'

/** PARK 的顏色：拱門、跳台邊緣的線和地圖上的標示。官方地圖上也是橘色。 */
export const PARK_COLOR = '#f08a12'
/** 雪堆每格幾公尺；離玩家這麼遠（公尺）就不畫 */
const CELL = 0.5, FAR = 420
/** 拱門立在 PARK 開始後幾公尺；平的那條旁邊每隔幾公尺插一支桿子 */
const ARCH_AT = 26, POLE_GAP = 20
/** 線性的顏色：雪、背光的一面、跳台的上坡、噴漆的線 */
const SNOW = [0.97, 0.98, 1], SHADE = [0.55, 0.68, 0.9], FACE = [0.72, 0.82, 0.97], PAINT = new THREE.Color(PARK_COLOR).toArray()
const mix = (a: number[], b: number[], t: number) => a.map((v, i) => lerp(v, b[i], t))

/** 一座雪場的 PARK：拱門、跳台、箱子、鐵桿和雪牆。形狀和規則共用 park.ts。 */
export class ParkView {
  readonly root = new THREE.Group()
  private readonly resort: Resort
  private readonly mat: Materials
  private readonly mounds: { x: number; z: number; mesh: THREE.Mesh }[] = []

  constructor(mat: Materials, resort: Resort) {
    this.resort = resort
    this.mat = mat
  }

  /** 分段蓋出來，每段只花幾毫秒。 */
  steps(): (() => void)[] {
    return this.resort.parks.flatMap((park) => [() => this.addGear(park), () => this.addEntrance(park), ...park.props.map((p) => () => this.addMound(p))])
  }

  /** at 是玩家在哪裡，看整座山的地圖時是 null。 */
  focus(at: { x: number; z: number } | null) {
    this.root.visible = this.resort.parkOpen
    for (const { x, z, mesh } of this.mounds) mesh.visible = !!at && Math.hypot(x - at.x, z - at.z) < FAR
  }

  /** 雪堆的部分。跳台邊緣和落地的地方噴一條線，遠遠就看得到要往哪裡飛、落在哪裡。 */
  private addMound(p: Prop) {
    const { resort } = this, lip = lipOf(p), length = p.deck ? p.long + 1 : p.whole, wide = reachOf(p) + 0.5
    const rows = Math.ceil((length + 1.5) / CELL), cols = Math.ceil((wide * 2) / CELL), side = cols + 1
    const position: number[] = [], color: number[] = [], index: number[] = []
    // 邊緣正好落在一排格子上，線才會直
    const first = (lip ?? p.long) - Math.round((lip ?? p.long) / CELL) * CELL - CELL
    const land = p.table ? p.long + p.table : null
    for (let r = 0; r <= rows; r++) for (let c = 0; c <= cols; c++) {
      const s = first + r * CELL, u = (c - cols / 2) * ((wide * 2) / cols), { x, z } = spotOf(p, s, u), high = riseOf(p, s, u)
      position.push(x, resort.bareHeight(x, z) + high + lerp(-0.3, 0.03, clamp(high / 0.06, 0, 1)), z)
      const painted = high > 0.3 && ((lip !== null && s > lip - 0.8 && s <= lip + 0.01) || (land !== null && Math.abs(s - land) < 0.3 && Math.abs(Math.abs(u) - p.half * 0.7) < 0.9) || (bankOf(p) !== 0 && high > 0.5 && Math.abs(u * bankOf(p) - p.half) < 0.55))
      const face = p.kind === 'wave' ? mix(SHADE, SNOW, clamp(high / p.tall, 0, 1)) : bankOf(p) ? mix(SNOW, SHADE, clamp(high / p.tall, 0, 1)) : s > p.long ? SHADE : FACE
      const grain = 1 - hash2(Math.round(x * 3), Math.round(z * 3)) * 0.05
      color.push(...(painted ? PAINT : mix(SNOW, face, clamp(high * 1.3, 0, land !== null && s > land ? 0.35 : 0.85)).map((v) => v * grain)))
      if (r === rows || c === cols) continue
      const a = r * side + c, b = a + 1, d = a + side, e = d + 1
      index.push(a, d, b, b, d, e)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3))
    g.setIndex(index)
    g.computeVertexNormals()
    // 從上面看要是正面
    if (g.attributes.normal.getY(0) < 0) {
      g.setIndex(index.flatMap((_, i) => (i % 3 ? [] : [index[i], index[i + 2], index[i + 1]])))
      g.computeVertexNormals()
    }
    const mesh = new THREE.Mesh(g, this.mat.slope), { x, z } = spotOf(p, p.whole / 2, 0)
    mesh.receiveShadow = mesh.castShadow = true
    this.mounds.push({ x, z, mesh })
    this.root.add(mesh)
  }

  /** 箱子和鐵桿的檯面，順著雪面的坡度；全部合成一個形狀。 */
  private addGear({ props }: Park) {
    const { resort } = this, parts: THREE.BufferGeometry[] = []
    // 兩點之間的一根長方體
    const beam = (a: THREE.Vector3, b: THREE.Vector3, wide: number, tall: number, color: string, turn: number) => {
      const along = b.clone().sub(a), g = models.painted(new THREE.BoxGeometry(wide, tall, along.length() + 0.02), color)
      g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(Math.asin(clamp(along.y / along.length(), -1, 1)), -turn, 0, 'YXZ')))
      g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2)
      parts.push(g)
    }
    for (const p of props) {
      if (!p.deck) continue
      const at = (s: number, u: number, y: number) => { const { x, z } = spotOf(p, s, u); return new THREE.Vector3(x, resort.bareHeight(x, z) + y, z) }
      const count = 5, step = p.deck / count
      for (let i = 0; i < count; i++) {
        const a = p.long + i * step, b = a + step
        if (p.kind === 'box') {
          beam(at(a, 0, p.tall - 0.05), at(b, 0, p.tall - 0.05), p.half * 2, 0.1, i % 2 ? '#ffffff' : '#a9c4f2', p.heading)
          for (const u of [-1, 1]) beam(at(a, u * p.half, p.tall - 0.05), at(b, u * p.half, p.tall - 0.05), 0.12, 0.16, '#14284a', p.heading)
          beam(at(a, 0, p.tall / 2 - 0.2), at(b, 0, p.tall / 2 - 0.2), p.half * 2 - 0.1, p.tall + 0.2, PARK_COLOR, p.heading)
        } else {
          beam(at(a, 0, p.tall - 0.1), at(b, 0, p.tall - 0.1), p.half * 2, 0.2, PARK_COLOR, p.heading)
          for (const s of i ? [a] : [a + 0.4]) beam(at(s, 0, p.tall / 2 - 0.4), at(s + 0.18, 0, p.tall / 2 - 0.4), 0.18, p.tall + 0.5, '#14284a', p.heading)
        }
      }
    }
    if (!parts.length) return
    const mesh = new THREE.Mesh(models.merged(parts), this.mat.painted)
    mesh.castShadow = mesh.receiveShadow = true
    this.root.add(mesh)
  }

  /** 入口的拱門，以及隔開平的那條的綠色桿子。 */
  private addEntrance({ run, from, to, flat }: Park) {
    const { resort } = this, at = from + ARCH_AT
    const paint = new THREE.MeshStandardMaterial({ color: PARK_COLOR, emissive: PARK_COLOR, emissiveIntensity: 0.45, flatShading: true, roughness: 0.9 })
    this.root.add(raiseArch(resort.pointOn(run, at), resort.widthAt(run, at) + 0.8, parkTitle(run), parkSmall(run.ja), paint, PARK_COLOR, (x, z) => resort.bareHeight(x, z), this.mat, 1.7).group)
    const spots: THREE.Matrix4[] = []
    for (let s = at + 8; s < to; s += POLE_GAP) {
      const p = resort.pointOn(run, s), d = flat * (resort.widthAt(run, s) - LANE_WIDE), x = p.x + Math.cos(p.heading) * d, z = p.z + Math.sin(p.heading) * d
      // 別條雪道穿過去的地方留空
      if (!resort.near(x, z).some((n) => n.run !== run && n.gap < n.width + 2)) spots.push(new THREE.Matrix4().makeTranslation(x, resort.bareHeight(x, z), z))
    }
    const poles = new THREE.InstancedMesh(models.poleGeometry(), this.mat.painted, spots.length), green = new THREE.Color('#1c9c56')
    spots.forEach((m, i) => {
      poles.setMatrixAt(i, m)
      poles.setColorAt(i, green)
    })
    poles.frustumCulled = false
    this.root.add(poles)
  }
}
