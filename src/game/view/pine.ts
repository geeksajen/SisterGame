import * as THREE from 'three'
import { createRandom } from '../terrain'
import { placed } from './models'

/** 近處的松樹有幾種長相；遠處看不出來，只有一種。 */
export const PINE_KINDS = 3
/** 每種長相有幾層、最下面一層多寬（公尺） */
const SHAPES = [{ layers: 4, wide: 1.5 }, { layers: 4, wide: 1.72 }, { layers: 5, wide: 1.4 }]
/** 最下面一層的高度、樹頂的高度（公尺） */
const LOW = 0.95, TOP = 4.8

type Vec3 = [number, number, number]
/** 一層樹葉邊緣的一個角：方向、離樹幹多遠、多高，以及雪蓋到多外面（0 是樹尖、1 是葉子邊緣） */
interface Tip { a: number; r: number; y: number; snow: number }

const solid = (faces: Vec3[]) => {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(faces.flat(), 3))
  g.computeVertexNormals()
  return g
}

/**
 * 松樹：一層一層的枝葉，邊緣長短不一，樹身有點歪，上面蓋著往下垂的雪。
 * near 是站在旁邊看的，雪有厚度、葉子有底面；其他的只有上面看得到的那幾片。樹葉與積雪分開，才能各自隨場景換色。
 */
export function pineTree(kind: number, detail: 'near' | 'mid' | 'far') {
  const rnd = createRandom(kind * 131 + 17), near = detail === 'near', shape = SHAPES[kind], layers = near ? shape.layers : detail === 'mid' ? 2 : 1, sides = near ? 7 : 5
  const leaves: Vec3[] = [], snow: Vec3[] = [], lean = (rnd() - 0.5) * 0.4, step = (TOP - LOW) / layers
  /** 樹幹在這個高度往旁邊歪多少 */
  const bend = (y: number) => lean * (y / TOP) ** 2
  for (let i = 0; i < layers; i++) {
    const last = i === layers - 1, base = LOW + step * i * (0.95 + rnd() * 0.08), radius = (shape.wide * (1 - i / layers) ** 0.8 + 0.1) * (0.9 + rnd() * 0.2), turn = rnd() * 6
    const peak: Vec3 = [bend(base + step), last ? TOP : base + step * 1.7, 0], root: Vec3 = [bend(base), base + 0.2, 0]
    const tips = Array.from({ length: sides }, (_, k): Tip => {
      const long = 0.8 + rnd() * 0.36
      // 愈長的枝條垂得愈低
      return { a: turn + ((k + (rnd() - 0.5) * 0.35) / sides) * Math.PI * 2, r: radius * long, y: base - (long - 0.92) * radius * 0.9, snow: (last ? 0.72 : 0.6) + (rnd() - 0.5) * 0.36 }
    })
    /** 從樹尖往一個角走 s 的地方，再抬高 up */
    const along = (t: Tip, s: number, up: number): Vec3 => [peak[0] + (root[0] + Math.cos(t.a) * t.r - peak[0]) * s, peak[1] + (t.y - peak[1]) * s + up, Math.sin(t.a) * t.r * s]
    const thick = 0.06 + radius * 0.08, crown: Vec3 = [peak[0], peak[1] + thick * 1.3, 0]
    tips.forEach((p, k) => {
      const q = tips[(k + 1) % sides], a = along(p, 1, 0), b = along(q, 1, 0), c = along(p, p.snow, thick), d = along(q, q.snow, thick)
      leaves.push(a, peak, b)
      snow.push(c, crown, d)
      if (!near) return
      const e = along(p, p.snow + 0.05, -0.06), f = along(q, q.snow + 0.05, -0.06)
      leaves.push(b, root, a)
      snow.push(e, c, d, e, d, f)
    })
  }
  return { trunk: placed(new THREE.CylinderGeometry(0.16, 0.27, 1.9, 6), { at: [0, 0.4, 0] }), leaves: solid(leaves), snow: solid(snow) }
}
