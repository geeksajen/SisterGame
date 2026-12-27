import * as THREE from 'three'
import type { CosyKind } from '../rooms'
import { createRandom } from '../terrain'
import { painted } from './models'

/** 房間和溫泉裡的東西長什麼樣子。原點在地板上，正面朝 +z；會動或會發光的在 rooms.ts 另外做。 */

export type Vec3 = [number, number, number]
type Parts = THREE.BufferGeometry[]

export const WOOD = '#8a5a3c', DARK_WOOD = '#5d3b2a'
const SKY = '#8ecbf5', BLUE = '#4f9fe0', WHITE = '#ffffff', PINK = '#ffb9cc', TWIGS = ['#8d6646', '#a57b56', '#76533a']

export const box = (color: string, size: Vec3, at: Vec3, turn?: Vec3) => painted(new THREE.BoxGeometry(...size), color, { at, turn })
export const tube = (color: string, top: number, bottom: number, height: number, at: Vec3, sides = 10, turn?: Vec3) => painted(new THREE.CylinderGeometry(top, bottom, height, sides), color, { at, turn })
export const ball = (color: string, r: number, at: Vec3, detail = 1) => painted(new THREE.IcosahedronGeometry(r, detail), color, { at })
/** 壓扁或拉長的球 */
export const blob = (color: string, r: number, at: Vec3, size: Vec3, detail = 2, turn?: Vec3) => painted(new THREE.IcosahedronGeometry(r, detail), color, { at, size, turn })
const ring = (color: string, r: number, thick: number, at: Vec3, turn?: Vec3, arc = Math.PI * 2, size?: Vec3) => painted(new THREE.TorusGeometry(r, thick, 6, 20, arc), color, { at, turn, size })

/** 把做好的一組零件整個搬到別的地方。 */
export function moved(parts: Parts, at: Vec3, size = 1, turn: Vec3 = [0, 0, 0]) {
  const m = new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), new THREE.Vector3(size, size, size))
  return parts.map((g) => g.applyMatrix4(m))
}

/** 白色小狗的頭：又長又大的耳朵往兩邊垂。原點在頭的中央，半徑約 0.6。 */
export const puppyHead = (): Parts => [
  blob(WHITE, 0.62, [0, 0, 0], [1.16, 0.92, 1]),
  ...[-0.16, 0.02, 0.18].map((x, i) => blob(WHITE, 0.13, [x, 0.58 + (i % 2) * 0.05, 0.08], [1, 1, 1], 1)),
  ...[-1, 1].flatMap((s) => [
    painted(new THREE.CapsuleGeometry(0.22, 0.95, 4, 10), WHITE, { at: [s * 0.97, 0, -0.05], turn: [0, 0, s * 0.86], size: [1, 1, 0.55] }),
    painted(new THREE.CapsuleGeometry(0.13, 0.78, 4, 8), SKY, { at: [s * 1.02, -0.05, 0.04], turn: [0, 0, s * 0.86], size: [1, 1, 0.45] }),
    blob('#2f79c9', 0.1, [s * 0.25, 0, 0.57], [0.8, 1.25, 0.5]), ball(WHITE, 0.03, [s * 0.25 + 0.03, 0.05, 0.63], 0),
    blob(PINK, 0.11, [s * 0.43, -0.19, 0.48], [1.1, 0.7, 0.4]),
    ring('#5b4a55', 0.055, 0.015, [s * 0.055, -0.15, 0.585], [0, 0, Math.PI], Math.PI),
  ]),
  blob('#5b4a55', 0.05, [0, -0.09, 0.62], [1.3, 0.9, 0.7], 1),
]
/** 坐著的小狗，約 1.9 公尺高；尾巴捲成一圈。 */
export const puppy = (): Parts => [
  blob(WHITE, 0.52, [0, 0.47, 0], [1, 0.95, 0.88]),
  ...[-1, 1].flatMap((s) => [blob(WHITE, 0.2, [s * 0.3, 0.16, 0.42], [0.9, 0.8, 1.2]), blob(SKY, 0.09, [s * 0.3, 0.17, 0.63], [1, 0.9, 0.4]), blob(WHITE, 0.16, [s * 0.44, 0.62, 0.26], [0.8, 1.4, 0.8], 2, [0.5, 0, s * 0.3])]),
  ring(WHITE, 0.2, 0.1, [0.42, 0.42, -0.42], [0, 0.7, 0]), ring(BLUE, 0.36, 0.06, [0, 0.86, 0.02], [Math.PI / 2, 0, 0]), ball('#ffd257', 0.09, [0, 0.82, 0.42]),
  ...moved(puppyHead(), [0, 1.36, 0.04]),
]

/** 長尾山雀：雪白的圓球、一點點嘴巴、又黑又長的尾巴，約 1 公尺高。 */
export const tit = (): Parts => [
  blob(WHITE, 0.5, [0, 0.46, 0], [1.02, 0.9, 0.98], 3), blob(WHITE, 0.41, [0, 0.72, 0.03], [1.02, 0.9, 1], 3),
  ...[-1, 1].flatMap((s) => [
    blob('#1d1a20', 0.043, [s * 0.17, 0.76, 0.395], [1, 1, 0.6], 1), ball(WHITE, 0.012, [s * 0.17 + 0.012, 0.778, 0.425], 0),
    blob('#3a3033', 0.32, [s * 0.44, 0.5, -0.12], [0.3, 0.72, 1.05], 2, [0.35, 0, 0]), blob('#d5a093', 0.2, [s * 0.47, 0.62, -0.08], [0.3, 0.55, 1.1], 2, [0.35, 0, 0]),
    tube('#4a3a36', 0.014, 0.014, 0.16, [s * 0.13, 0, 0.16], 5),
    box(WHITE, [0.03, 0.05, 0.86], [s * 0.075, 0.55, -0.8], [0.5, 0, 0]),
  ]),
  painted(new THREE.ConeGeometry(0.036, 0.075, 6), '#1d1a20', { at: [0, 0.69, 0.46], turn: [Math.PI / 2, 0, 0] }),
  box('#2c2628', [0.12, 0.055, 0.95], [0, 0.57, -0.83], [0.5, 0, 0]),
]

/** 泡湯的水豚，頭上頂著柚子；原點在水面。 */
export const capybara = (): Parts => [
  blob('#9a6b45', 0.55, [0, -0.05, -0.35], [0.85, 0.62, 1.25]), blob('#a87850', 0.3, [0, 0.42, 0.28], [0.9, 0.85, 1.1]), blob('#8a5c3a', 0.21, [0, 0.36, 0.54], [1, 0.9, 0.75]),
  ...[-1, 1].flatMap((s) => [blob('#7a4f31', 0.075, [s * 0.2, 0.68, 0.14], [1, 1, 0.6], 1), box('#33231a', [0.1, 0.018, 0.03], [s * 0.21, 0.48, 0.5], [0, s * 0.7, 0]), ball('#33231a', 0.022, [s * 0.07, 0.4, 0.69], 0)]),
  blob('#ffc531', 0.13, [0, 0.77, 0.24], [1, 0.85, 1]), box('#3f9a5f', [0.1, 0.02, 0.05], [0.04, 0.89, 0.24], [0, 0.4, 0.3]),
]
export const duck = (): Parts => [
  blob('#ffd23f', 0.17, [0, 0.07, 0], [1, 0.75, 1.25]), ball('#ffd23f', 0.115, [0, 0.27, 0.11]), box('#ff8a2b', [0.1, 0.035, 0.09], [0, 0.26, 0.24]),
  ...[-1, 1].map((s) => ball('#33231a', 0.017, [s * 0.06, 0.31, 0.2], 0)), painted(new THREE.ConeGeometry(0.06, 0.13, 5), '#ffd23f', { at: [0, 0.14, -0.23], turn: [-0.9, 0, 0] }),
]

/** 一朵雲：幾顆壓扁的白球。 */
export const cloud = (at: Vec3, size: number, color = WHITE, flat = 0.5): Parts => ([[-0.62, 0, 0.36], [-0.2, 0.2, 0.46], [0.3, 0.14, 0.42], [0.72, -0.02, 0.32], [0.05, -0.1, 0.42]] as const)
  .map(([x, y, r]) => blob(color, r * size, [at[0] + x * size, at[1] + y * size, at[2]], [1, 1, flat]))

const heart = (color: string, at: Vec3, size: number): Parts => [...[-1, 1].map((s) => blob(color, size, [at[0] + s * size * 0.62, at[1], at[2]], [1, 1, 0.6], 1)), box(color, [size * 1.55, size * 1.55, size * 0.8], [at[0], at[1] - size * 0.45, at[2]], [0, 0, Math.PI / 4])]

/** 一排書；從 x 開始往右放。 */
const books = (x: number, y: number, colors: string[]): Parts => colors.map((c, i) => box(c, [0.1, 0.36 - (i % 3) * 0.05, 0.3], [x + i * 0.115, y + 0.18 - (i % 3) * 0.025, 0], [0, 0, i === colors.length - 1 ? -0.18 : 0]))

function cabinet(color: string, back: string): Parts {
  return [
    box(back, [2.2, 1.7, 0.06], [0, 0.85, -0.36]), ...[-1.07, 1.07].map((x) => box(color, [0.08, 1.7, 0.7], [x, 0.85, -0.03])),
    ...[0.06, 0.62, 1.18, 1.72].map((y) => box(color, [2.2, 0.08, 0.74], [0, y, -0.03])),
  ]
}

const cup = (color: string, x: number, y: number, z: number): Parts => [tube(color, 0.1, 0.08, 0.17, [x, y + 0.09, z], 9), tube('#6b3f28', 0.085, 0.085, 0.02, [x, y + 0.175, z], 9), ring(color, 0.055, 0.016, [x + 0.11, y + 0.09, z])]

export const SHAPES: Record<CosyKind, () => Parts> = {
  // ---- 大耳狗的房間 ----
  cloudbed: () => [
    box(WHITE, [2.5, 0.36, 3.1], [0, 0.26, 0]), box('#d6ecff', [2.32, 0.28, 2.96], [0, 0.48, 0.02]),
    ...[-1, 1].flatMap((s) => [ball(WHITE, 0.2, [s * 1.1, 0.16, 1.4]), ball(WHITE, 0.2, [s * 1.1, 0.16, -1.4])]),
    // 床頭是一朵雲，小狗從後面探出頭
    ...([[-0.98, 0.86, 0.44], [-0.5, 1.12, 0.54], [0.1, 1.2, 0.6], [0.62, 1.08, 0.52], [1.02, 0.84, 0.42]] as const).map(([x, y, r]) => blob(WHITE, r, [x, y, -1.42], [1, 1, 0.42])),
    ...moved(puppyHead(), [0.02, 1.98, -1.4], 0.74),
    blob(WHITE, 0.6, [0, 0.72, -1.02], [1.25, 0.3, 0.6]), blob('#ffe28a', 0.28, [0.85, 0.82, -1.08], [1, 0.95, 0.5], 1, [-0.4, -0.2, 0]),
  ],
  starlamp: () => [tube(WHITE, 0.24, 0.28, 0.08, [0, 0.04, 0]), tube(SKY, 0.035, 0.035, 1.7, [0, 0.9, 0], 6)],
  cloudsofa: () => [
    box('#a9d8fa', [2.9, 0.44, 1.15], [0, 0.36, 0]), ...([[-1.1, 0.95, 0.44], [-0.5, 1.12, 0.5], [0.2, 1.16, 0.54], [0.85, 1.04, 0.47], [1.25, 0.86, 0.36]] as const).map(([x, y, r]) => blob(WHITE, r, [x, y, -0.44], [1, 1, 0.45])),
    ...[-1, 1].flatMap((s) => [blob(WHITE, 0.36, [s * 1.38, 0.68, 0.02], [0.65, 0.85, 1.45]), blob(WHITE, 0.62, [s * 0.62, 0.62, 0.12], [1, 0.17, 0.74])]),
    ...heart(PINK, [-0.92, 0.95, -0.06], 0.15),
  ],
  puff: () => [blob(BLUE, 0.64, [0, 0.34, 0], [1, 0.56, 1]), blob('#7cbcf0', 0.5, [0, 0.42, 0.04], [1, 0.42, 1]), blob(BLUE, 0.5, [0, 0.74, -0.36], [1, 0.82, 0.46]), ...[-1, 1].map((s) => painted(new THREE.CapsuleGeometry(0.12, 0.34, 3, 8), BLUE, { at: [s * 0.55, 0.92, -0.34], turn: [0, 0, s * 0.95], size: [1, 1, 0.55] }))],
  cafe: () => [
    tube(WHITE, 0.64, 0.64, 0.07, [0, 0.62, 0], 18), tube(SKY, 0.65, 0.65, 0.03, [0, 0.57, 0], 18), tube(WHITE, 0.07, 0.1, 0.56, [0, 0.3, 0], 8), tube(SKY, 0.34, 0.38, 0.06, [0, 0.03, 0], 12),
    ...cup(SKY, -0.32, 0.655, 0.2), ...cup(PINK, 0.34, 0.655, 0.22), tube('#eaf5ff', 0.26, 0.2, 0.04, [0.02, 0.675, -0.2], 14),
    // 肉桂捲
    ...([[-0.1, -0.22], [0.12, -0.14], [0.03, -0.32]] as const).flatMap(([x, z]) => [tube('#d79a5b', 0.095, 0.1, 0.09, [x, 0.74, z], 10), ring('#8a5230', 0.05, 0.012, [x, 0.787, z], [Math.PI / 2, 0, 0]), ball(WHITE, 0.026, [x, 0.795, z], 0)]),
  ],
  plush: () => moved(puppy(), [0, 0, 0], 1.12),
  toyshelf: () => [
    ...cabinet(WHITE, '#bfe2fb'), ...books(-0.95, 0.1, ['#4f9fe0', '#ffd257', '#ff9fb8', '#7ac8a4', '#4f9fe0']), ...books(0.2, 0.66, ['#ff9fb8', '#8ecbf5', '#ffd257', '#a78be0']),
    ball('#ff9fb8', 0.17, [0.5, 0.28, 0.05]), ball('#ffd257', 0.12, [0.85, 0.23, 0.12]), ...cloud([-0.55, 0.86, 0], 0.3), ...cup(BLUE, -0.7, 1.22, 0.05), ...heart('#ff86a8', [0.1, 1.42, 0], 0.11),
    ...moved(puppy(), [-0.45, 1.76, 0], 0.42, [0, 0.2, 0]), ...moved(puppy(), [0.6, 1.76, 0], 0.3, [0, -0.3, 0]),
  ],

  // ---- 長尾山雀的房間 ----
  nestbed: () => {
    const random = createRandom(12)
    return [
      tube('#6b4a33', 1.42, 1.2, 0.4, [0, 0.2, 0], 18), tube('#fff6ea', 1.34, 1.34, 0.2, [0, 0.52, 0], 20),
      ring(TWIGS[0], 1.44, 0.17, [0, 0.4, 0], [Math.PI / 2, 0, 0]), ring(TWIGS[1], 1.42, 0.14, [0, 0.62, 0], [Math.PI / 2, 0, 0]),
      // 交錯的樹枝
      ...Array.from({ length: 46 }, (_, i) => {
        const a = (i / 46) * Math.PI * 2, r = 1.48 + random() * 0.12
        return tube(TWIGS[i % 3], 0.022, 0.03, 0.75 + random() * 0.4, [Math.sin(a) * r, 0.36 + random() * 0.4, Math.cos(a) * r], 5, [0, a, Math.PI / 2 + (random() - 0.5) * 0.7])
      }),
      ...[0.7, 2.2, 4.2, 5.4].flatMap((a) => [blob('#5fae74', 0.13, [Math.sin(a) * 1.56, 0.72, Math.cos(a) * 1.56], [1.4, 0.35, 0.8], 1, [0, a, 0.4]), ball('#d8504a', 0.055, [Math.sin(a + 0.09) * 1.58, 0.76, Math.cos(a + 0.09) * 1.58])]),
      // 大隻的長尾山雀守在床頭
      ...moved(tit(), [0, 0.98, -1.5], 1.3), blob(WHITE, 0.55, [0, 0.72, -0.72], [1.2, 0.3, 0.6]),
    ]
  },
  plushbird: () => moved(tit(), [0, 0, 0.1], 1.4),
  egg: () => {
    const shell = (r: number, color: string, inside: boolean) => painted(new THREE.SphereGeometry(r, 18, 14, Math.PI / 2 + 0.92, Math.PI * 2 - 1.84), color, { at: [0, 1.28, -0.02], size: [inside ? -1 : 1, 1.2, 0.95] })
    return [
      shell(0.97, '#fffaf0', false), shell(0.93, '#f3d9cf', true), ...[[-0.6, 1.9, -0.55], [0.7, 1.6, -0.5], [0.5, 2.15, -0.35], [-0.75, 1.2, -0.45]].map(([x, y, z]) => blob('#c9a58c', 0.09, [x, y, z], [1, 1, 0.6], 1)),
      ring(TWIGS[1], 0.62, 0.14, [0, 0.14, 0], [Math.PI / 2, 0, 0]), ring(TWIGS[2], 0.5, 0.12, [0, 0.28, 0], [Math.PI / 2, 0, 0]), blob('#d5a093', 0.64, [0, 0.52, 0.12], [1, 0.24, 0.95]),
    ]
  },
  stump: () => [
    tube('#9b7452', 0.56, 0.64, 0.58, [0, 0.29, 0], 14), tube('#e9cfa6', 0.55, 0.55, 0.03, [0, 0.59, 0], 14), ...[0.42, 0.27, 0.13].map((r) => ring('#c29a6b', r, 0.012, [0, 0.603, 0], [Math.PI / 2, 0, 0])),
    ...cup('#fffaf0', -0.26, 0.6, 0.16), ...cup('#d5a093', 0.28, 0.6, 0.12),
    ...([[0, -0.22], [0.14, -0.28], [0.06, -0.12]] as const).flatMap(([x, z]) => [blob('#b9783e', 0.055, [x, 0.66, z], [1, 1.2, 1], 1), blob('#6b4a33', 0.056, [x, 0.7, z], [1.1, 0.6, 1.1], 1)]),
  ],
  mushroom: () => [
    tube('#f6ead6', 0.17, 0.24, 0.42, [0, 0.21, 0], 10), painted(new THREE.SphereGeometry(0.46, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2), '#d9604c', { at: [0, 0.36, 0], size: [1, 0.48, 1] }), tube('#fff3e2', 0.45, 0.3, 0.05, [0, 0.345, 0], 14),
    ...[0.4, 1.7, 3, 4.3, 5.5].map((a) => blob(WHITE, 0.07, [Math.sin(a) * 0.31, 0.52, Math.cos(a) * 0.31], [1, 0.4, 1], 1)),
  ],
  birch: () => {
    const limb = (x: number, y: number, z: number, length: number, lean: number, spin: number): Parts => [tube('#f4efe6', 0.035, 0.06, length, [x, y, z], 6, [0, spin, lean])]
    return [
      tube('#f4efe6', 0.15, 0.22, 4.3, [0, 2.15, 0], 9), ...Array.from({ length: 13 }, (_, i) => box('#4a4140', [0.2, 0.035, 0.05], [Math.sin(i * 2.4) * 0.13, 0.3 + i * 0.31, 0.17 - i * 0.004], [0, Math.sin(i * 2.4) * 0.6, 0.08])),
      ...limb(-0.6, 2.75, 0.1, 1.5, 0.95, 0), ...limb(-0.45, 3.65, 0, 1.2, 0.8, 0), ...limb(0.32, 3.25, 0, 0.9, -0.8, 0), ...limb(0.28, 2.2, 0, 0.7, -0.9, 0),
      // 樹枝上的雪和葉子
      ...([[-1.12, 3.16, 0.1, 0.24], [-0.6, 2.9, 0.1, 0.16], [-0.85, 4.05, 0, 0.26], [0.62, 3.56, 0, 0.22], [0.52, 2.42, 0, 0.16], [0, 4.35, 0, 0.32]] as const).map(([x, y, z, r]) => blob(WHITE, r, [x, y, z], [1.25, 0.6, 1])),
      blob(WHITE, 0.56, [0, 0.04, 0], [1, 0.25, 1]), ...moved(tit(), [-0.78, 2.98, 0.12], 0.36, [0, 0.3, 0]), ...moved(tit(), [-0.42, 2.78, 0.14], 0.34, [0, -0.2, 0]),
    ]
  },
  nook: () => [
    ...cabinet('#b98b5e', '#f4e8d4'), ...books(-0.95, 0.66, ['#7a5a44', '#d5a093', '#5fae74', '#f3d9a0', '#7a5a44', '#c96f5a']), ...books(0.1, 0.1, ['#5fae74', '#d5a093', '#8a5a3c']),
    ...[0.62, 0.8, 0.71].map((x, i) => blob('#fffaf0', 0.1, [x, 0.24 + (i === 2 ? 0.14 : 0), 0.05], [0.85, 1.1, 0.85], 1)), ...moved(tit(), [0.6, 0.66, 0.05], 0.38), ...moved(tit(), [-0.6, 1.22, 0.02], 0.36, [0, 0.4, 0]), ...moved(tit(), [-0.2, 1.22, 0.02], 0.36, [0, -0.3, 0]),
    // 小鳥屋
    box('#d9604c', [0.62, 0.56, 0.5], [0.45, 2.04, 0]), ...[-1, 1].map((s) => box('#7a5a44', [0.52, 0.06, 0.62], [0.45 + s * 0.2, 2.42, 0], [0, 0, -s * 0.72])), tube('#33231a', 0.1, 0.1, 0.03, [0.45, 2.1, 0.25], 12, [Math.PI / 2, 0, 0]), tube('#7a5a44', 0.02, 0.02, 0.16, [0.45, 1.94, 0.31], 5, [Math.PI / 2, 0, 0]),
    tube(WHITE, 0.16, 0.12, 0.24, [-0.6, 1.88, 0], 10), ...[0, 1, 2, 3].map((i) => blob('#5fae74', 0.15, [-0.6 + Math.sin(i * 1.6) * 0.12, 2.1 + i * 0.05, Math.cos(i * 1.6) * 0.12], [0.6, 1.2, 0.6], 1)),
  ],

  // ---- 露天溫泉 ----
  pool: () => {
    const random = createRandom(31), rocks: Parts = [], colors = ['#7f8794', '#969daa', '#6d7482', '#a7adb8']
    const rock = (x: number, z: number, r: number) => {
      const color = colors[Math.floor(random() * 4)], h = 0.7 + random() * 0.25
      rocks.push(blob(color, r, [x, 0.2, z], [1.1, h, 1], 0, [random() * 0.4, random() * 6, random() * 0.4]))
      if (z < -1.4 || random() < 0.3) rocks.push(blob(WHITE, r * 0.74, [x, 0.2 + r * h * 0.72, z], [1.1, 0.42, 1], 1))
    }
    for (let x = -4; x <= 4; x += 0.66) for (const s of [-1, 1]) rock(x + (random() - 0.5) * 0.2, s * 2.18, 0.36 + random() * 0.12 + (s < 0 ? 0.16 : 0))
    for (let z = -1.6; z <= 1.7; z += 0.62) for (const s of [-1, 1]) rock(s * 3.98, z + (random() - 0.5) * 0.2, 0.38 + random() * 0.12)
    return [
      ...rocks,
      // 出水口的竹管
      tube('#8a9a4f', 0.09, 0.09, 1.5, [-2.35, 1.18, -1.72], 9, [Math.PI / 2 - 0.22, 0, 0]), ...[-0.4, 0.3].map((z) => ring('#66733a', 0.092, 0.018, [-2.35, 1.18 - z * 0.22, -1.72 + z], [0.22, 0, 0])), box('#6d7482', [0.7, 0.95, 0.5], [-2.35, 0.55, -2.2], [0, 0.2, 0]),
      // 木桶和毛巾放在池邊
      tube('#c99a6b', 0.2, 0.17, 0.2, [2.5, 0.66, 2.16], 12), tube('#a87b50', 0.17, 0.17, 0.02, [2.5, 0.75, 2.16], 12), box('#f7f3ea', [0.34, 0.07, 0.24], [2.95, 0.6, 2.16], [0, 0.4, 0]),
    ]
  },
  lantern: () => [
    tube('#8d94a0', 0.36, 0.42, 0.2, [0, 0.1, 0], 6), tube('#9da4af', 0.14, 0.17, 0.75, [0, 0.55, 0], 8), tube('#8d94a0', 0.36, 0.26, 0.14, [0, 0.98, 0], 6),
    ...[0, 1, 2, 3].map((i) => box('#8d94a0', [0.09, 0.4, 0.09], [(i % 2 ? 1 : -1) * 0.2, 1.24, (i < 2 ? 1 : -1) * 0.2])), painted(new THREE.ConeGeometry(0.58, 0.34, 6), '#7f8794', { at: [0, 1.6, 0] }), painted(new THREE.ConeGeometry(0.52, 0.3, 6), WHITE, { at: [0, 1.7, 0] }), ball(WHITE, 0.09, [0, 1.88, 0]),
  ],
  pine: () => [
    tube('#6b4a33', 0.1, 0.17, 1.5, [0.05, 0.75, 0], 7, [0, 0, 0.16]), ...([[0, 1.05, 0.55], [-0.28, 1.65, 0.62], [0.18, 2.2, 0.5], [-0.1, 2.72, 0.36]] as const).flatMap(([x, y, r]) => [blob('#2f7f5a', r, [x, y, 0], [1.25, 0.45, 1]), blob(WHITE, r * 0.86, [x, y + r * 0.24, 0], [1.2, 0.32, 0.95])]), blob(WHITE, 0.6, [0, 0.05, 0], [1.1, 0.25, 1.1]),
  ],
  settle: () => [box('#b98b5e', [2.8, 0.12, 0.92], [0, 0.55, 0]), ...[-0.3, 0, 0.3].map((z) => box('#a3764b', [2.8, 0.02, 0.03], [0, 0.615, z])), ...[-1.15, 1.15].map((x) => box(WOOD, [0.16, 0.5, 0.8], [x, 0.25, 0])), box('#f7f3ea', [0.4, 0.1, 0.3], [0, 0.67, -0.24], [0, 0.2, 0])],
  towels: () => [
    ...[-0.72, 0.72].map((x) => box(WOOD, [0.08, 1.5, 0.6], [x, 0.75, 0])), ...[0.1, 0.62, 1.14, 1.5].map((y) => box('#b98b5e', [1.52, 0.07, 0.62], [0, y, 0])),
    ...[0.2, 0.72, 1.24].flatMap((y, row) => [-0.45, 0, 0.45].map((x, i) => box(['#f7f3ea', '#a9d8fa', '#f5c3cf'][(row + i) % 3], [0.36, 0.17, 0.44], [x, y + 0.02, 0.03]))),
  ],
  washing: () => [
    box('#b98b5e', [2.5, 0.1, 0.3], [0, 0.85, -0.42]), box('#cfd6df', [2.5, 0.7, 0.08], [0, 0.42, -0.52]),
    ...[-0.7, 0.6].flatMap((x) => [
      tube('#c99a6b', 0.26, 0.26, 0.1, [x, 0.36, 0.15], 12), ...[-1, 1].map((s) => box('#a87b50', [0.07, 0.32, 0.36], [x + s * 0.17, 0.16, 0.15])),
      box('#d9e4ee', [0.5, 0.62, 0.05], [x, 1.42, -0.5]), box(WOOD, [0.6, 0.72, 0.04], [x, 1.42, -0.53]), tube('#aab4bf', 0.03, 0.03, 0.26, [x, 0.7, -0.38], 6, [Math.PI / 2, 0, 0]),
    ]),
    tube('#c99a6b', 0.21, 0.17, 0.2, [-0.05, 0.1, 0.1], 12), tube('#bfe3f5', 0.18, 0.18, 0.02, [-0.05, 0.19, 0.1], 12), ...['#ffb9cc', '#8ecbf5', '#fff1b8'].map((c, i) => tube(c, 0.055, 0.06, 0.24, [0.05 + i * 0.16, 1.02, -0.42], 8)),
  ],
}
