import * as THREE from 'three'
import type { Outfit } from '../outfits'
import { placed } from './models'
import type { Slot, Vec3 } from './skier'

/**
 * 整套造型身上多的東西。座標和 skier.ts 一樣：upper 的原點在髖部，head 在頭的正中間，arm 在肩膀，
 * 靴子在腳踝，雪板在雪面上。顏色都用 skier.ts 的顏色欄位。
 */

/** 角色身上可以掛東西的地方 */
export interface Rig {
  upper: THREE.Object3D
  head: THREE.Object3D
  arms: readonly THREE.Object3D[]
  legs: readonly { thigh: THREE.Object3D; shin: THREE.Object3D; boot: THREE.Object3D; ski: THREE.Object3D }[]
  add(parent: THREE.Object3D, slot: Slot, parts: THREE.BufferGeometry[]): THREE.Mesh
}
export interface Costume {
  parts: THREE.Object3D[]
  /** 背後的大東西，坐下和躺著時收起來 */
  back: THREE.Group
  /** 背著大紙箱時，背後的東西往兩邊讓開；沒有就整個收起來 */
  tail?: THREE.Group[]
  /** 滑得愈快噴得愈長 */
  flames?: THREE.Object3D
  /** 收起原本的哪些東西：face 是整張臉，hair 是頭髮，collar 是圍巾捲起來的那圈 */
  hides: readonly ('face' | 'hair' | 'collar')[]
}

const box = (w: number, h: number, d: number, at: Vec3, turn?: Vec3) => placed(new THREE.BoxGeometry(w, h, d), { at, turn })
const ball = (r: number, at: Vec3, size: number | Vec3 = 1) => placed(new THREE.IcosahedronGeometry(r, 1), { at, size })
const cone = (r: number, h: number, at: Vec3, turn: Vec3 = [0, 0, 0], sides = 4, size: number | Vec3 = 1) => placed(new THREE.ConeGeometry(r, h, sides), { at, turn, size })
/** 圓柱；low 是下面那頭的半徑 */
const tube = (r: number, h: number, at: Vec3, turn: Vec3 = [0, 0, 0], sides = 12, low = r) => placed(new THREE.CylinderGeometry(r, low, h, sides), { at, turn })
const ring = (r: number, thick: number, at: Vec3, turn: Vec3 = [Math.PI / 2, 0, 0], sides = 14) => placed(new THREE.TorusGeometry(r, thick, 6, sides), { at, turn })
const BOTH = [-1, 1]

/** 狐狸祭典：法被的領子、下襬和背後的圓、三條大尾巴、雪板上的花紋。耳朵和面具是帽子，在 skier.ts。 */
function fox({ upper, legs, add }: Rig): Costume {
  const back = new THREE.Group(), round = (r: number, z: number) => tube(r, 0.045, [0, 0.332, z], [Math.PI / 2 - 0.4, 0, 0], 14)
  upper.add(back)
  const tail = [-1, 0, 1].map((s) => {
    const g = new THREE.Group()
    g.position.set(s * 0.08, 0, 0)
    back.add(g)
    add(g, 'hat', [0, 0.15, 0.3, 0.45, 0.6, 0.72].map((t, i) => ball([0.09, 0.135, 0.175, 0.2, 0.195, 0.17][i], [0, t * 0.92, 0.12 + Math.sin(t * 2.5) * 0.42], [1, 1.15, 1])))
    add(g, 'paper', [ball(0.15, [0, 0.78, 0.47]), cone(0.125, 0.28, [0, 0.96, 0.3], [-0.55, 0, 0], 6)])
    return g
  })
  return {
    back, tail, hides: [],
    parts: [
      add(upper, 'trim', [tube(0.385, 0.09, [0, -0.1, 0.02], [0, 0, 0], 12, 0.4), ...BOTH.map((s) => box(0.09, 0.55, 0.05, [s * 0.1, 0.2, -0.42], [-0.28, 0, s * 0.16])), round(0.1, 0.243)]),
      add(upper, 'paper', [...Array.from({ length: 12 }, (_, i) => cone(0.1, 0.13, [Math.sin(i * 0.5236) * 0.365, 0, 0.02 + Math.cos(i * 0.5236) * 0.34], [0, i * 0.5236, 0], 4, [1, 1, 0.4])), round(0.16, 0.235)]),
      add(upper, 'accent', [ball(0.075, [0.28, -0.14, -0.27]), ball(0.06, [-0.28, -0.14, -0.27])]),
      ...legs.flatMap(({ ski }) => [add(ski, 'trim', [box(0.18, 0.055, 1.2, [0, 0.053, 0])]), add(ski, 'paper', [0.35, 0, -0.35].map((z) => box(0.185, 0.06, 0.09, [0, 0.053, z])))]),
    ],
  }
}

/** 一圈往下垂的毛；from 是從第幾撮開始錯開 */
const tufts = (y: number, z: number, r: number, count: number, from: number, long = 0.24) => Array.from({ length: count }, (_, i) => {
  const tuft = new THREE.ConeGeometry(0.1, long, 4)
  tuft.rotateX(Math.PI - 0.45)
  tuft.translate(0, 0, r)
  tuft.rotateY(((i + from) / count) * Math.PI * 2)
  return placed(tuft, { at: [0, y, z] })
})
/** 背上的冰晶：[x, y, z, 多粗, 多長, 往後倒, 往旁邊歪] */
const CRYSTALS: [number, number, number, number, number, number, number][] = [
  [0, 0.34, 0.3, 0.17, 0.72, 0.75, 0], [-0.2, 0.36, 0.22, 0.12, 0.5, 0.65, 0.5], [0.2, 0.36, 0.22, 0.12, 0.54, 0.65, -0.5],
  [-0.11, 0.1, 0.36, 0.1, 0.42, 1.05, 0.25], [0.12, 0.08, 0.36, 0.1, 0.38, 1.05, -0.3],
]

/** 小雪怪：一身藍毛、兩支角、露出兩顆小牙，背上長出冰晶，雪板是冰做的。 */
function yeti({ upper, head, arms, legs, add }: Rig): Costume {
  const back = new THREE.Group(), chin = Array.from({ length: 9 }, (_, i) => (i - 4) * 0.42)
  upper.add(back)
  add(back, 'glow', CRYSTALS.map(([x, y, z, r, long, tip, side]) => placed(new THREE.OctahedronGeometry(1), {
    at: [x, y + Math.cos(tip) * long * 0.3, z + Math.sin(tip) * long * 0.3], turn: [tip, 0, side], size: [r, long * 0.62, r],
  })))
  return {
    back, hides: ['hair', 'collar'],
    parts: [
      add(upper, 'jacket', [...tufts(0.42, -0.16, 0.3, 11, 0), ...tufts(0.12, -0.04, 0.36, 13, 0)]),
      add(upper, 'hat', [...tufts(0.28, -0.1, 0.35, 12, 0.5), ...tufts(-0.02, 0.02, 0.35, 13, 0.5, 0.28)]),
      add(upper, 'paper', [ball(0.27, [0, 0.14, -0.27], [0.95, 1.05, 0.75])]),
      // 毛茸茸的頭套，臉露在外面
      add(head, 'jacket', [
        placed(new THREE.SphereGeometry(0.35, 14, 7, 0, Math.PI * 2, 0, 1.5), { at: [0, 0.05, 0.01] }), ring(0.3, 0.1, [0, -0.01, -0.03], [0.08, 0, 0], 12), ball(0.3, [0, -0.04, 0.12]),
        ...chin.map((a) => cone(0.09, 0.24, [Math.sin(a) * 0.3, -0.24, 0.1 + Math.cos(a) * 0.2], [Math.PI - 0.3, a, 0])),
      ]),
      add(head, 'hat', [cone(0.085, 0.24, [0, 0.45, -0.02], [0.3, 0, 0]), ...BOTH.map((s) => cone(0.075, 0.2, [s * 0.09, 0.42, 0.03], [0.4, 0, -s * 0.45]))]),
      add(head, 'paper', [
        ...Array.from({ length: 14 }, (_, i) => (i / 14) * Math.PI * 2).map((a) => cone(0.075, 0.17, [Math.sin(a) * 0.3, 0.02 + Math.cos(a) * 0.27, -0.26], [0, 0, -a], 4, [1, 1, 0.7])),
        ...BOTH.map((s) => cone(0.035, 0.1, [s * 0.1, 0.105, -0.34], [Math.PI, 0, 0])),
      ]),
      add(head, 'horn', BOTH.flatMap((s) => [tube(0.085, 0.2, [s * 0.37, 0.23, 0], [0, 0, -s * 1.15], 6, 0.1), cone(0.08, 0.3, [s * 0.49, 0.38, 0], [0, 0, -s * 0.2], 6)])),
      ...arms.flatMap((arm, i) => {
        const s = BOTH[i]
        return [
          add(arm, 'hat', [0.2, 0.55, 0.9].flatMap((t) => [-1, 0, 1].map((k) => cone(0.085, 0.2, [s * (0.25 * t + 0.07), -0.22 * t - 0.03, 0.03 + k * 0.1], [Math.PI - k * 0.5, 0, s * 0.7])))),
          add(arm, 'jacket', [ball(0.185, [s * 0.23, -0.28, -0.4])]),
        ]
      }),
      ...legs.flatMap(({ thigh, shin, boot, ski }) => [
        add(thigh, 'jacket', tufts(0.05, 0, 0.13, 7, 0, 0.22)), add(shin, 'jacket', tufts(0.05, 0, 0.14, 7, 0, 0.22)),
        add(boot, 'jacket', [ball(0.23, [0, -0.1, -0.06], [1, 0.75, 1.25])]),
        add(boot, 'horn', [-1, 0, 1].map((k) => cone(0.04, 0.12, [k * 0.1, -0.17, -0.34], [-Math.PI / 2, 0, 0]))),
        add(ski, 'glow', [box(0.2, 0.06, 1.92, [0, 0.055, -0.1]), box(0.2, 0.06, 0.35, [0, 0.122, -1.18], [0.5, 0, 0]), cone(0.06, 0.18, [0, 0.15, 0.75], [0.4, 0, 0]), cone(0.05, 0.14, [0, 0.13, 0.55], [0.4, 0, 0])]),
      ]),
    ],
  }
}

/** 星際快遞員：圓頭盔和金色面罩、胸前的按鈕、噴射背包，雪板中間有一條亮亮的光。 */
function space({ upper, head, arms, legs, add }: Rig): Costume {
  const back = new THREE.Group(), flames = new THREE.Group()
  back.position.set(0, 0.3, 0.34)
  back.rotation.x = -0.36
  upper.add(back)
  add(back, 'trim', BOTH.flatMap((s) => [tube(0.15, 0.5, [s * 0.17, 0, 0]), placed(new THREE.SphereGeometry(0.15, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), { at: [s * 0.17, 0.25, 0] })]))
  add(back, 'accent', [...BOTH.flatMap((s) => [tube(0.156, 0.09, [s * 0.17, 0.12, 0]), box(0.18, 0.26, 0.03, [s * 0.36, -0.14, 0], [0, 0, s * 0.45])]), box(0.14, 0.3, 0.14, [0, 0, 0.02])])
  add(back, 'dark', BOTH.map((s) => tube(0.09, 0.12, [s * 0.17, -0.3, 0], [0, 0, 0], 10, 0.14)))
  // 原點在噴嘴，縮放時才會從那裡變長
  flames.position.y = -0.35
  back.add(flames)
  add(flames, 'glow', BOTH.map((s) => cone(0.12, 0.42, [s * 0.17, -0.21, 0], [Math.PI, 0, 0], 7)))
  return {
    back, flames, hides: ['face', 'hair', 'collar'],
    parts: [
      add(head, 'trim', [placed(new THREE.SphereGeometry(0.41, 16, 11), { at: [0, 0.03, 0.03] }), ring(0.3, 0.07, [0, -0.3, 0.02])]),
      add(head, 'lens', [placed(new THREE.SphereGeometry(0.34, 16, 10), { at: [0, 0.03, -0.14], size: [1, 0.82, 0.92] })]),
      add(head, 'paper', [box(0.11, 0.035, 0.02, [-0.13, 0.17, -0.405], [0.5, 0.35, 0.35])]),
      add(head, 'accent', BOTH.map((s) => tube(0.12, 0.08, [s * 0.41, 0.02, 0.05], [0, 0, Math.PI / 2], 10))),
      add(head, 'dark', [tube(0.018, 0.26, [0.3, 0.44, 0.08], [0, 0, -0.18], 6)]),
      add(head, 'glow', [ball(0.065, [0.325, 0.59, 0.08])]),
      add(upper, 'trim', [tube(0.385, 0.08, [0, -0.02, 0.02]), box(0.3, 0.2, 0.08, [0, 0.24, -0.43], [-0.25, 0, 0])]),
      add(upper, 'glow', [box(0.07, 0.07, 0.03, [-0.08, 0.26, -0.475], [-0.25, 0, 0])]),
      add(upper, 'accent', [box(0.07, 0.07, 0.03, [0.06, 0.26, -0.475], [-0.25, 0, 0])]),
      ...arms.map((arm, i) => add(arm, 'trim', [ring(0.13, 0.035, [BOTH[i] * 0.235, -0.255, -0.2], [0, 0, 0])])),
      ...legs.flatMap(({ ski }) => [
        add(ski, 'trim', [box(0.18, 0.055, 1.92, [0, 0.053, -0.1]), box(0.18, 0.055, 0.345, [0, 0.122, -1.18], [0.5, 0, 0])]),
        add(ski, 'glow', [box(0.06, 0.06, 1.7, [0, 0.056, -0.1])]),
        add(ski, 'accent', [box(0.035, 0.2, 0.3, [0, 0.15, 0.7], [0.3, 0, 0])]),
      ]),
    ],
  }
}

export const COSTUMES: Record<NonNullable<Outfit['set']>, (rig: Rig) => Costume> = { fox, yeti, space }
