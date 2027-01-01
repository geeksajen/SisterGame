import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Ramp } from '../course'
import type { Point } from '../resort'
import { groundHeight, TRACK_HALF_WIDTH, trackCenter } from '../terrain'

type Vec3 = [number, number, number]
export interface Place { at?: Vec3; turn?: Vec3; size?: number | Vec3 }

/** 套用位移並統一格式，讓不同形狀可以合併成單一網格。 */
export function placed(geometry: THREE.BufferGeometry, { at = [0, 0, 0], turn = [0, 0, 0], size = 1 }: Place = {}) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry
  g.applyMatrix4(new THREE.Matrix4().compose(
    new THREE.Vector3(...at),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)),
    typeof size === 'number' ? new THREE.Vector3(size, size, size) : new THREE.Vector3(...size),
  ))
  g.deleteAttribute('uv')
  return g
}

export function painted(geometry: THREE.BufferGeometry, color: string, place?: Place) {
  const g = placed(geometry, place)
  const c = new THREE.Color(color)
  const n = g.attributes.position.count
  const data = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) c.toArray(data, i * 3)
  g.setAttribute('color', new THREE.BufferAttribute(data, 3))
  return g
}

export const merged = (parts: THREE.BufferGeometry[]) => mergeGeometries(parts)

const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d)

export function rockGeometry() {
  return {
    stone: placed(new THREE.IcosahedronGeometry(1, 0), { at: [0, 0.25, 0], size: [1, 0.85, 1], turn: [0.4, 0, 0.2] }),
    snow: placed(new THREE.IcosahedronGeometry(1, 0), { at: [0, 0.78, 0], size: [0.72, 0.4, 0.72] }),
  }
}

export const iceGeometry = () => merged([
  placed(new THREE.OctahedronGeometry(1), { at: [0, 1, 0], size: [0.65, 2, 0.65], turn: [0.08, 0, -0.1] }),
  placed(new THREE.OctahedronGeometry(1), { at: [0.6, 0.5, 0.2], size: [0.4, 1.2, 0.4], turn: [0.1, 0.5, -0.4] }),
  placed(new THREE.OctahedronGeometry(1), { at: [-0.55, 0.4, 0.15], size: [0.34, 1, 0.34], turn: [0.2, 0, 0.45] }),
])

/** 沿 x 方向、長度 2（-1..1）的橫木，使用時以 x 縮放成實際長度。 */
export function logGeometry() {
  return {
    wood: merged([
      painted(new THREE.CylinderGeometry(0.42, 0.42, 2, 9), '#7d5540', { at: [0, 0.4, 0], turn: [0, 0, Math.PI / 2] }),
      painted(new THREE.CylinderGeometry(0.34, 0.34, 2.02, 9), '#e2b98a', { at: [0, 0.4, 0], turn: [0, 0, Math.PI / 2] }),
    ]),
    snow: placed(new THREE.CylinderGeometry(0.36, 0.36, 1.85, 9), { at: [0, 0.6, 0], turn: [0, 0, Math.PI / 2], size: [1, 0.8, 1] }),
  }
}

const CABIN_COLORS = ['#c8553d', '#3f7d8c', '#d99a3d', '#8a5a44']
/** 小屋，正面朝 +z。牆面有四種顏色。 */
export function cabinGeometry() {
  const gable = new THREE.Shape([new THREE.Vector2(-2.2, 0), new THREE.Vector2(2.2, 0), new THREE.Vector2(0, 1.9)])
  const frames = [-1.3, 1.3].map((x) => painted(box(1, 1, 0.1), '#ffffff', { at: [x, 1.9, 1.8] }))
  return {
    walls: CABIN_COLORS.map((color) => merged([
      painted(box(4.4, 3.4, 3.6), color, { at: [0, 1.3, 0] }),
      painted(new THREE.ExtrudeGeometry(gable, { depth: 3.6, bevelEnabled: false }), color, { at: [0, 3, -1.8] }),
      ...[-1, 1].map((d) => painted(box(3.55, 0.16, 4.5), '#54382f', { at: [d * 1.18, 3.85, 0], turn: [0, 0, -d * 0.72] })),
      ...frames.map((f) => f.clone()),
      painted(box(0.95, 1.7, 0.14), '#54382f', { at: [0, 1.15, 1.82] }),
      painted(new THREE.SphereGeometry(0.07, 6, 5), '#ffc531', { at: [0.32, 1.1, 1.92] }),
      painted(box(1.5, 0.22, 0.9), '#7a5443', { at: [0, 0.2, 2.2] }),
      painted(box(0.7, 1.7, 0.7), '#8d7f86', { at: [1.3, 4.9, -0.7] }),
    ])),
    roof: merged([
      ...[-1, 1].map((d) => placed(box(3.5, 0.42, 4.7), { at: [d * 1.32, 4.15, 0], turn: [0, 0, -d * 0.72] })),
      placed(box(0.85, 0.22, 0.85), { at: [1.3, 5.8, -0.7] }),
    ]),
    windows: merged([-1.3, 1.3].map((x) => placed(box(0.76, 0.76, 0.14), { at: [x, 1.9, 1.82] }))),
    smoke: merged([0, 1, 2, 3].map((i) => placed(new THREE.IcosahedronGeometry(0.3 + i * 0.16, 1), { at: [1.3 + i * 0.4, 6.5 + i * 0.85, -0.7] }))),
  }
}

export const coinGeometry = () => merged([
  painted(new THREE.CylinderGeometry(0.38, 0.38, 0.1, 12), '#ffc531', { turn: [Math.PI / 2, 0, 0] }),
  painted(new THREE.CylinderGeometry(0.24, 0.24, 0.14, 12), '#fff0b0', { turn: [Math.PI / 2, 0, 0] }),
])

/** 投遞圈與上方的指示箭頭。 */
export function gateGeometry() {
  return {
    ring: merged([
      placed(new THREE.TorusGeometry(2.5, 0.2, 8, 30)),
      placed(new THREE.TorusGeometry(2.05, 0.06, 6, 30)),
    ]),
    arrow: merged([
      placed(new THREE.ConeGeometry(0.62, 0.8, 4), { turn: [Math.PI, 0, 0] }),
      placed(box(0.42, 0.7, 0.42), { at: [0, 0.65, 0], turn: [0, Math.PI / 4, 0] }),
    ]),
  }
}

/** 比賽終點：橫跨雪道的黑白格拱門，雪地上也畫一條格線。座標相對於 (0, baseY, z)。 */
export function finishGeometry(z: number, baseY: number) {
  const center = trackCenter(z)
  const half = TRACK_HALF_WIDTH + 1
  const top = groundHeight(center, z) - baseY + 7
  const checker = (i: number) => (i % 2 ? '#ffffff' : '#14284a')
  const parts = [-1, 1].flatMap((s) => {
    const x = center + s * half
    const foot = groundHeight(x, z) - baseY
    const height = top - foot + 2
    return [
      painted(box(0.7, height, 0.7), '#e8402f', { at: [x, foot + height / 2 - 0.5, 0] }),
      painted(new THREE.SphereGeometry(0.62, 10, 8), '#ffc531', { at: [x, foot + height - 0.2, 0] }),
    ]
  })
  const columns = half * 2 - 1
  for (let c = 0; c < columns; c++) {
    const x = center - half + 1 + c
    for (let r = 0; r < 2; r++) {
      parts.push(painted(box(1, 1, 0.3), checker(c + r), { at: [x, top + 0.5 - r, 0] }))
      const rowZ = r * 0.9 - 0.45
      parts.push(painted(box(1, 0.1, 0.9), checker(c + r), { at: [x, groundHeight(x, z + rowZ) - baseY + 0.06, rowZ] }))
    }
  }
  return merged(parts)
}

/** 雪地上的黑白格線：兩排、每格兩公尺，順著 line 貼在雪面上。 */
export function checkerGeometry(line: readonly Point[], height: (x: number, z: number) => number) {
  const squares: number[] = [], colors: number[] = [], dark = new THREE.Color('#14284a')
  for (let i = 1; i < line.length; i++) {
    const [ax, az] = line[i - 1], [bx, bz] = line[i]
    const length = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / length, dz = (bz - az) / length
    for (let s = 0; s < length; s += 2) {
      for (let row = 0; row < 2; row++) {
        const corner = (u: number, v: number) => {
          const x = ax + dx * Math.min(length, s + u * 2) - dz * (row + v - 1) * 2, z = az + dz * Math.min(length, s + u * 2) + dx * (row + v - 1) * 2
          return [x, height(x, z) + 0.1, z]
        }
        squares.push(...corner(0, 0), ...corner(0, 1), ...corner(1, 0), ...corner(1, 0), ...corner(0, 1), ...corner(1, 1))
        const c = (Math.round(s / 2) + row) % 2 ? [1, 1, 1] : dark.toArray()
        for (let k = 0; k < 6; k++) colors.push(...c)
      }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(squares, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  g.computeVertexNormals()
  return g
}

/** 跳台要貼合所在位置的地形，因此每座各自產生。座標相對於 (0, baseY, baseZ)。 */
export function rampGeometry(r: Ramp, baseY: number, baseZ: number) {
  const point = (u: number, t: number, lift: number): Vec3 => {
    const x = r.x + u * r.width * 0.5
    const z = r.z - t * r.length
    return [x, groundHeight(x, z) + t * r.height + lift - baseY, z - baseZ]
  }
  const bottom = (u: number, t: number): Vec3 => {
    const p = point(u, t, 0)
    return [p[0], p[1] - t * r.height - 0.5, p[2]]
  }
  const positions: number[] = []
  const colors: number[] = []
  const quad = (color: string, a: Vec3, b: Vec3, c: Vec3, d: Vec3) => {
    positions.push(...a, ...b, ...c, ...a, ...c, ...d)
    const k = new THREE.Color(color)
    for (let i = 0; i < 6; i++) colors.push(k.r, k.g, k.b)
  }
  const blue = '#8fd0f5', edge = '#5aa9de'
  const N = 4
  for (let i = 0; i < N; i++) {
    const a = i / N, b = (i + 1) / N
    quad(blue, point(-1, a, 0.03), point(1, a, 0.03), point(1, b, 0.03), point(-1, b, 0.03))
    quad(edge, bottom(-1, a), point(-1, a, 0.03), point(-1, b, 0.03), bottom(-1, b))
    quad(edge, bottom(1, b), point(1, b, 0.03), point(1, a, 0.03), bottom(1, a))
  }
  quad(edge, point(-1, 1, 0.03), point(1, 1, 0.03), bottom(1, 1), bottom(-1, 1))
  // 指向跳台末端的箭頭
  for (const t of [0.2, 0.48, 0.76]) {
    for (const s of [-1, 1]) {
      const p: [Vec3, Vec3, Vec3, Vec3] = [point(s * 0.55, t - 0.08, 0.07), point(0, t + 0.08, 0.07), point(0, t + 0.18, 0.07), point(s * 0.55, t + 0.02, 0.07)]
      if (s === 1) p.reverse()
      quad('#ffffff', ...p)
    }
  }
  const flags = [-1, 1].flatMap((s) => {
    const [x, y, z] = point(s * 1.12, 1, 0)
    return [
      painted(new THREE.CylinderGeometry(0.05, 0.05, 2.6, 5), '#ffffff', { at: [x, y + 0.2, z] }),
      painted(box(0.8, 0.5, 0.05), '#e8402f', { at: [x + s * 0.42, y + 1.2, z] }),
    ]
  })
  const deck = new THREE.BufferGeometry()
  deck.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  deck.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  deck.computeVertexNormals()
  return merged([deck, ...flags])
}

// ---- 真實雪場 ----
/** 滑道邊緣的標示桿；白色部分會乘上難度顏色。 */
export const poleGeometry = () => merged([
  painted(new THREE.CylinderGeometry(0.07, 0.07, 1.9, 5), '#ffffff', { at: [0, 0.95, 0] }),
  painted(new THREE.SphereGeometry(0.2, 7, 5), '#ffffff', { at: [0, 1.95, 0] }),
])

/** 石頭刻的貓，坐著、圍紅色圍兜，頭上積了一點雪；面向 +z。 */
const stoneCat = (x: number, z: number) => {
  const stone = '#8f9aa8', at = (dx: number, y: number, dz: number): Vec3 => [x + dx, y, z + dz]
  return [
    painted(box(0.7, 0.5, 0.7), '#7a8492', { at: at(0, 0.25, 0) }),
    painted(new THREE.ConeGeometry(0.3, 0.8, 7), stone, { at: at(0, 0.85, 0) }),
    painted(new THREE.IcosahedronGeometry(0.24, 1), stone, { at: at(0, 1.25, 0.06) }),
    ...[-1, 1].map((d) => painted(new THREE.ConeGeometry(0.09, 0.2, 4), stone, { at: at(d * 0.13, 1.5, 0.04) })),
    painted(new THREE.CylinderGeometry(0.17, 0.25, 0.16, 7), '#d23b2f', { at: at(0, 1.03, 0.05) }),
    painted(new THREE.IcosahedronGeometry(0.14, 0), '#ffffff', { at: at(0, 1.47, -0.05), size: [1, 0.5, 1] }),
  ]
}
/** 樹林裡的小神社：積雪的小祠堂、兩隻石貓，前面立一座可以滑過去的鳥居；正面朝 +z。 */
export const shrineGeometry = () => {
  const red = '#d23b2f', dark = '#54382f', gate = 4.6
  return merged([
    painted(box(1.7, 0.9, 1.5), '#7a8492', { at: [0, 0.2, 0] }),
    painted(box(1.2, 1.2, 1), '#a9794f', { at: [0, 1.2, 0] }),
    painted(box(0.7, 0.85, 0.06), dark, { at: [0, 1.1, 0.51] }),
    painted(new THREE.SphereGeometry(0.1, 6, 5), '#ffc531', { at: [0, 1.72, 0.62] }),
    ...[-1, 1].flatMap((d) => [
      painted(box(1.35, 0.1, 1.8), dark, { at: [d * 0.52, 2.1, 0], turn: [0, 0, -d * 0.6] }),
      painted(box(1.3, 0.24, 1.7), '#ffffff', { at: [d * 0.54, 2.27, 0], turn: [0, 0, -d * 0.6] }),
      painted(new THREE.CylinderGeometry(0.17, 0.21, 4.4, 8), red, { at: [d * 1.9, 2, gate], turn: [0, 0, d * 0.04] }),
      painted(new THREE.CylinderGeometry(0.26, 0.28, 0.6, 8), '#2b3040', { at: [d * 1.98, 0.2, gate] }),
      ...stoneCat(d * 1.6, 1.3),
    ]),
    painted(box(4.6, 0.24, 0.24), red, { at: [0, 3.35, gate] }),
    painted(box(0.3, 0.6, 0.2), '#ffc531', { at: [0, 3.75, gate] }),
    painted(box(5.6, 0.3, 0.4), red, { at: [0, 4.2, gate] }),
    painted(box(5.8, 0.24, 0.5), '#ffffff', { at: [0, 4.45, gate] }),
  ])
}

/** 名牌的木框與兩根腳；牌面朝 +z。 */
export const signGeometry = () => merged([
  painted(box(4.7, 1.95, 0.16), '#6b4a3a', { at: [0, 2.6, 0] }),
  ...[-1.8, 1.8].map((x) => painted(box(0.2, 3.6, 0.2), '#54382f', { at: [x, 0.9, -0.06] })),
])

/** 朋友分享雪道的路牌：白框、兩根腳，上緣積著雪；牌面朝 +z。 */
export const greetingGeometry = () => merged([
  painted(box(4.76, 2.56, 0.2), '#ffffff', { at: [0, 2.7, 0] }),
  ...[-1.7, 1.7].map((x) => painted(box(0.22, 3.2, 0.22), '#54382f', { at: [x, 0.4, -0.08] })),
  ...[[-1.75, 1.0, 0.36], [-0.75, 0.95, 0.27], [0.35, 1.1, 0.4], [1.6, 1.15, 0.3]].map(([x, w, h]) => painted(new THREE.IcosahedronGeometry(1, 1), '#ffffff', { at: [x, 4.0, 0.04], size: [w, h, 0.42] })),
])

export const flagGeometry = (at: Vec3, turn: number, color: string) => {
  const g = merged([
    painted(new THREE.CylinderGeometry(0.06, 0.06, 4, 5), '#ffffff', { at: [0, 1.9, 0] }),
    painted(box(1.5, 0.9, 0.05), color, { at: [0.78, 3.4, 0] }),
  ])
  return g.applyMatrix4(new THREE.Matrix4().makeRotationY(turn).setPosition(...at))
}

/** 纜車柱，高度 1，使用時以 y 縮放。 */
export const towerGeometry = () => painted(new THREE.CylinderGeometry(0.28, 0.42, 1, 7), '#8fa3bf', { at: [0, 0.5, 0] })
export const towerArmGeometry = () => merged([
  painted(box(4.6, 0.32, 0.4), '#8fa3bf', { at: [0, 0.1, 0] }),
  ...[-1.9, 1.9].map((x) => painted(box(0.3, 0.3, 1.8), '#46587a', { at: [x, -0.02, 0] })),
])
export function ropeGeometry(a: Vec3, b: Vec3) {
  const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b)
  const g = painted(new THREE.BoxGeometry(0.09, 0.09, from.distanceTo(to)), '#33415e')
  return g.applyMatrix4(new THREE.Matrix4().lookAt(from, to, new THREE.Vector3(0, 1, 0)).setPosition(from.lerp(to, 0.5)))
}
/** 車廂與吊椅，原點在纜繩上，前方是 -z。車廂四面開窗，看得到坐在裡面的人。 */
export const gondolaGeometry = () => merged([
  painted(box(0.14, 1.3, 0.14), '#46587a', { at: [0, -0.6, 0] }),
  painted(box(2.5, 0.24, 2.9), '#ffffff', { at: [0, -1.25, 0] }),
  painted(box(2.4, 0.18, 2.8), '#b8301f', { at: [0, -3.95, 0] }),
  ...[-1, 1].flatMap((s) => [
    ...[-1, 1].map((e) => painted(box(0.1, 1.05, 0.75), '#e8402f', { at: [s * 1.17, -3.4, e * 1.025] })),
    painted(box(2.4, 1.05, 0.1), '#e8402f', { at: [0, -3.4, s * 1.37] }),
    ...[-1, 1].map((e) => painted(box(0.16, 1.6, 0.16), '#ffffff', { at: [s * 1.12, -2.1, e * 1.32] })),
  ]),
])
/** 車廂的一片門，兩側各一片；開門時沿著車廂往前或往後滑。門寬 DOOR 公尺。 */
export const DOOR = 0.65
export const cabinDoorGeometry = () => merged([-1, 1].flatMap((s) => [
  painted(box(0.08, 1.05, DOOR - 0.03), '#ff6a55', { at: [s * 1.24, -3.4, 0] }),
  ...[-1, 1].map((e) => painted(box(0.08, 1.45, 0.07), '#ffffff', { at: [s * 1.24, -2.15, e * (DOOR / 2 - 0.05)] })),
  painted(box(0.08, 0.1, DOOR - 0.03), '#ffffff', { at: [s * 1.24, -1.45, 0] }),
]))
/** 吊椅的安全桿，原點在椅背頂端的轉軸；往上轉就打開。 */
export const BAR_HINGE = [0, -2, 0.42] as const
export const CHAIR = 2.4
export const chairBarGeometry = (wide = CHAIR) => merged([
  ...[0.08 - wide / 2, wide / 2 - 0.08].map((x) => painted(box(0.07, 0.07, 1.08), '#ffc531', { at: [x, -0.27, -0.46], turn: [-0.5, 0, 0] })),
  painted(box(wide - 0.1, 0.09, 0.09), '#ffc531', { at: [0, -0.54, -0.93] }),
])
/** 纜椅，wide 是椅子多寬：雙人 2.4，四人 3.3。 */
export const chairGeometry = (wide = CHAIR) => merged([
  painted(box(0.1, 1.5, 0.1), '#46587a', { at: [0, -0.7, 0.42] }),
  painted(box(wide + 0.1, 0.1, 0.1), '#46587a', { at: [0, -1.4, 0.42] }),
  ...[-1, 1].map((s) => painted(box(0.1, 1.7, 0.1), '#46587a', { at: [(s * wide) / 2, -2.2, 0.42] })),
  painted(box(wide, 0.14, 0.75), '#2f6fb0', { at: [0, -3, 0.05] }),
  painted(box(wide, 0.8, 0.12), '#2f6fb0', { at: [0, -2.55, 0.42] }),
])
/** 擋風的透明罩子，原點在安全桿的轉軸：從頭頂往前彎到膝蓋前面，掀起來時翻到椅背後面。 */
export function chairHoodGeometry(wide: number) {
  const curve: [number, number][] = [[-0.04, 1.02], [-0.75, 0.98], [-1.3, 0.62], [-1.6, 0], [-1.56, -0.8]]
  const shell = new THREE.BufferGeometry(), points: number[] = [], half = wide / 2 + 0.06
  const quad = (a: number[], b: number[], c: number[], d: number[]) => points.push(...a, ...b, ...c, ...b, ...d, ...c)
  for (let i = 1; i < curve.length; i++) {
    const [[z0, y0], [z1, y1]] = [curve[i - 1], curve[i]]
    quad([-half, y0, z0], [half, y0, z0], [-half, y1, z1], [half, y1, z1])
    // 兩側只遮到一半，像風鏡的邊
    for (const s of [-half, half]) points.push(s, y0, z0, s, y1, z1, s, -0.3, 0.05)
  }
  shell.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
  shell.computeVertexNormals()
  return shell
}
/** 搭車處的門：兩根柱子撐著站名牌，牌面朝 ±z。白色部分會乘上纜車種類的顏色。 */
export const dockGateGeometry = () => merged([
  ...[-3.1, 3.1].map((x) => painted(box(0.36, 5.6, 0.36), '#ffffff', { at: [x, 2.4, 0] })),
  painted(box(7.2, 0.36, 0.5), '#ffffff', { at: [0, 5.3, 0] }),
  painted(box(5.1, 2.05, 0.22), '#54382f', { at: [0, 4.1, 0] }),
])
/** 旗門的一支：兩根桿子撐著一塊旗布，正面朝 ±z。 */
export const gateFlagGeometry = () => merged([
  ...[-0.5, 0.5].map((x) => placed(new THREE.CylinderGeometry(0.055, 0.055, 3, 6), { at: [x, 0.9, 0] })),
  placed(box(1.06, 0.95, 0.06), { at: [0, 1.75, 0] }),
])
/** 賽道起點與終點的拱門，正面朝 ±z。left、right 是兩根柱子腳下的雪面，top 是橫樑底部，都以原點的雪面為 0。 */
export function archGeometry(half: number, left: number, right: number, top: number) {
  const posts = [[-half, left], [half, right]] as const
  return {
    frame: merged([
      ...posts.map(([x, foot]) => placed(box(0.5, top - foot + 3.4, 0.5), { at: [x, (top + foot + 1.6) / 2, 0] })),
      placed(box(half * 2, 1.9, 0.3), { at: [0, top + 0.95, 0] }),
    ]),
    knobs: merged(posts.map(([x]) => placed(new THREE.SphereGeometry(0.42, 10, 8), { at: [x, top + 2.6, 0] }))),
  }
}
/** 飯店大門，原點在牆腳中央，正面朝 +z。 */
export const entranceGeometry = () => ({
  frame: merged([
    painted(box(6.4, 4.6, 0.5), '#6b4a3a', { at: [0, 2.1, 0.1] }),
    painted(box(9, 0.4, 4), '#8a5a44', { at: [0, 4.75, 2] }),
    painted(box(9.1, 0.24, 0.3), '#54382f', { at: [0, 4.55, 4] }),
    painted(box(8.5, 3.5, 0.3), '#54382f', { at: [0, 7.6, 0.55] }),
    painted(box(5.2, 0.16, 3.4), '#b8432f', { at: [0, 0.1, 1.9] }),
    ...[-2.4, 0, 2.4].map((x) => painted(box(0.2, 3.8, 0.2), '#54382f', { at: [x, 1.9, 0.5] })),
    ...[-0.3, 0.3].map((x) => painted(box(0.1, 0.9, 0.12), '#ffc531', { at: [x, 1.7, 0.6] })),
  ]),
  snow: placed(box(9.2, 0.45, 4.1), { at: [0, 5.15, 2] }),
  glass: merged([
    ...[-1.2, 1.2].map((x) => placed(box(2.1, 3.6, 0.12), { at: [x, 1.9, 0.38] })),
    ...[-3.6, 3.6].map((x) => placed(new THREE.SphereGeometry(0.3, 10, 8), { at: [x, 4.1, 3.4] })),
  ]),
})
/** 飄在搭車處上方、往下指的箭頭。 */
export const arrowGeometry = () => merged([
  placed(new THREE.ConeGeometry(1.15, 1.7, 4), { turn: [Math.PI, 0, 0] }),
  placed(new THREE.BoxGeometry(0.8, 1.3, 0.8), { at: [0, 1.4, 0], turn: [0, Math.PI / 4, 0] }),
])
