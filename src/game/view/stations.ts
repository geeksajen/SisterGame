import * as THREE from 'three'
import type { Lift, Resort } from '../resort'
import { COLUMNS, HALL, ROPE_SIDE, type Terminal } from '../terminal'
import type { Materials } from './atmosphere'
import { merged, painted, placed } from './models'
import { signTexture } from './signs'

/** 纜車兩頭的車站：會轉的大轉輪、機房、操作員的小屋，以及纜車的站房。原點都在轉輪中心的纜繩高度，-z 朝站外。 */

const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d)
/** 柱子和牆往下伸多深，斜坡上才不會懸空 */
const DEEP = 8

/** 側面看是一個多邊形的機殼：outline 是 [往纜繩那頭, 高度]，寬 wide 公尺。 */
function hull(outline: [number, number][], wide: number) {
  const shape = new THREE.Shape(outline.map(([z, y]) => new THREE.Vector2(z, y)))
  return new THREE.ExtrudeGeometry(shape, { depth: wide, bevelEnabled: false }).applyMatrix4(new THREE.Matrix4().makeRotationY(-Math.PI / 2)).translate(wide / 2, 0, 0)
}

/** 纜椅車站：兩根柱子撐著一間橫的機房，轉輪在下面。 */
function chairStation(color: string) {
  const out = -COLUMNS[1] - 1.4, back = 6.4
  return {
    frame: merged([
      ...COLUMNS.map((c) => painted(box(0.62, DEEP + 0.6, 0.8), '#8fa3bf', { at: [0, 0.6 - (DEEP + 0.6) / 2, -c] })),
      painted(hull([[out, 1], [out + 1, 0.5], [back - 1.4, 0.5], [back, 1.1], [back - 0.5, 2.1], [out + 0.5, 2.1]], 4.3), '#f2f5fb'),
      painted(hull([[out + 0.1, 1.02], [out + 0.28, 0.9], [back - 0.5, 0.9], [back - 0.1, 1.08], [back - 0.2, 1.3], [out + 0.2, 1.3]], 4.4), color),
      // 上人和下人那兩側的導軌
      ...[-1, 1].map((s) => painted(box(0.34, 0.2, back - 1), '#46587a', { at: [s * ROPE_SIDE, 0.34, (back - 1) / 2] })),
    ]),
    snow: placed(hull([[out + 0.4, 2.08], [back - 0.4, 2.08], [back - 0.9, 2.5], [out + 0.9, 2.5]], 4.2)),
    glass: merged([-1, 1].flatMap((s) => [-3.4, -0.6, 2.2].map((z) => placed(box(0.1, 0.42, 1.7), { at: [s * 2.2, 1.68, z] })))),
  }
}

/** 纜車站房：靠站外和不下車的那一側有牆，另外兩側敞開，車廂從纜繩那頭開進來。 */
function hall(side: number, color: string) {
  const { out, back, half } = HALL, long = out + back, mid = (back - out) / 2, top = 1.5, tall = DEEP + top, y = top - tall / 2
  return {
    frame: merged([
      painted(box(half * 2, tall, 0.3), '#e9edf5', { at: [0, y, -out] }),
      painted(box(0.3, tall, long), '#e9edf5', { at: [-side * half, y, mid] }),
      ...[-out, back].map((z) => painted(box(0.5, tall, 0.5), '#54382f', { at: [side * half, y, z] })),
      painted(box(0.5, tall, 0.5), '#54382f', { at: [-side * half, y, back] }),
      // 牆腳的彩色飾帶、屋簷和撐著轉輪的橫樑
      painted(box(half * 2 + 0.1, 0.5, 0.4), color, { at: [0, -0.4, -out] }),
      painted(box(0.4, 0.5, long), color, { at: [-side * half, -0.4, mid] }),
      painted(box(half * 2 + 1.6, 0.35, long + 1.6), '#54382f', { at: [0, top + 0.15, mid] }),
      painted(box(0.6, 1.3, 0.6), '#8fa3bf', { at: [0, 0.8, 0] }),
      ...[-1, 1].map((s) => painted(box(0.3, 0.3, back), '#46587a', { at: [s * ROPE_SIDE, 0.32, back / 2] })),
    ]),
    snow: placed(box(half * 2 + 1.8, 0.7, long + 1.8), { at: [0, top + 0.66, mid] }),
    glass: merged([
      ...[-3.6, 0, 3.6].map((x) => placed(box(2.6, 1.7, 0.42), { at: [x, -1.9, -out] })),
      ...[-2.6, 1.8, 6.2].map((z) => placed(box(0.42, 1.7, 3), { at: [-side * half, -1.9, z] })),
      // 天花板的燈
      ...[-2.5, 2.5, 6.5].map((z) => placed(box(5, 0.08, 0.4), { at: [side * 2.4, top - 0.08, z] })),
    ]),
  }
}

/** 橫躺著轉的大轉輪。 */
const wheelGeometry = () => merged([
  painted(new THREE.TorusGeometry(ROPE_SIDE - 0.05, 0.13, 6, 28), '#e8402f', { turn: [Math.PI / 2, 0, 0] }),
  ...[0, 1, 2].map((i) => painted(box(ROPE_SIDE * 2, 0.12, 0.2), '#ffc531', { turn: [0, (i * Math.PI) / 3, 0] })),
  painted(new THREE.CylinderGeometry(0.5, 0.5, 0.34, 10), '#46587a'),
])

/** 操作員的小屋，門窗朝 +z。 */
const hutGeometry = (color: string) => ({
  frame: merged([
    painted(box(2.3, 6.4, 2.1), color, { at: [0, -0.8, 0] }), painted(box(2.36, 0.24, 2.16), '#ffffff', { at: [0, 1.05, 0] }),
    painted(box(2.9, 0.2, 2.7), '#54382f', { at: [0, 2.5, 0.1] }),
  ]),
  snow: placed(box(2.8, 0.34, 2.6), { at: [0, 2.76, 0.1] }),
  glass: merged([placed(box(1.8, 0.9, 0.1), { at: [0, 1.7, 1.05] }), ...[-1, 1].map((s) => placed(box(0.1, 0.9, 1.4), { at: [s * 1.15, 1.7, 0.1] }))]),
})

/** 蓋在大房子裡的車站：牆上的出口，正面朝 +z，原點在牆腳。 */
const exitGeometry = () => ({
  frame: merged([
    painted(box(5, 6.2, 0.6), '#6b4a3a', { at: [0, 1.1, 0] }), painted(box(6, 0.35, 2.6), '#8a5a44', { at: [0, 4.2, 1.1] }),
    ...[-2.6, 2.6].map((x) => painted(box(0.24, 6, 0.24), '#54382f', { at: [x, 1.1, 2.1] })),
  ]),
  snow: placed(box(6.1, 0.4, 2.7), { at: [0, 4.55, 1.1] }),
  glass: placed(box(3.8, 5.4, 0.2), { at: [0, 1, 0.25] }),
})

type Shape = { frame: THREE.BufferGeometry; snow: THREE.BufferGeometry; glass: THREE.BufferGeometry }
interface Wheel { lift: Lift; t: Terminal }

export class StationsView {
  readonly root = new THREE.Group()
  private readonly wheels: Wheel[]
  private readonly wheel: THREE.InstancedMesh
  private readonly dummy = new THREE.Object3D()

  constructor(materials: Materials, resort: Resort, colors: Record<Lift['kind'], string>) {
    const ends = resort.lifts.flatMap((lift) => lift.ends.flatMap((t): Wheel[] => (t ? [{ lift, t }] : [])))
    this.wheels = ends
    const { dummy, root } = this
    const place = (shape: Shape, spots: { x: number; y: number; z: number; turn: number }[]) => {
      if (!spots.length) return
      for (const [geometry, material] of [[shape.frame, materials.painted], [shape.snow, materials.snow], [shape.glass, materials.window]] as const) {
        const mesh = new THREE.InstancedMesh(geometry, material, spots.length)
        spots.forEach((s, i) => {
          dummy.position.set(s.x, s.y, s.z)
          dummy.rotation.set(0, s.turn, 0)
          dummy.updateMatrix()
          mesh.setMatrixAt(i, dummy.matrix)
        })
        mesh.castShadow = mesh.receiveShadow = true
        mesh.frustumCulled = false
        root.add(mesh)
      }
    }
    const spot = ({ x, y, z, heading }: Terminal) => ({ x, y, z, turn: -heading })
    place(chairStation(colors.chair), ends.filter(({ t }) => t.kind === 'chair').map(({ t }) => spot(t)))
    place(hutGeometry(colors.chair), ends.flatMap(({ t: { hut } }) => (hut ? [{ x: hut.x, y: resort.heightAt(hut.x, hut.z) - 0.35, z: hut.z, turn: hut.rot }] : [])))
    for (const { lift, t } of ends.filter((e) => e.t.kind === 'gondola')) {
      place(hall(t.side, colors.gondola), [spot(t)])
      const name = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 2.1), new THREE.MeshBasicMaterial({ map: signTexture(lift.name, '', colors.gondola) }))
      name.position.set(t.side * (HALL.half + 0.95), 1.5, (HALL.back - HALL.out) / 2)
      name.rotation.y = (t.side * Math.PI) / 2
      const board = new THREE.Group()
      board.add(name)
      board.position.set(t.x, t.y, t.z)
      board.rotation.y = -t.heading
      root.add(board)
    }
    place(exitGeometry(), resort.docks.flatMap(({ door }) => (door ? [{ x: door.x, y: resort.heightAt(door.x + Math.sin(door.heading), door.z - Math.cos(door.heading)), z: door.z, turn: Math.PI - door.heading }] : [])))

    this.wheel = new THREE.InstancedMesh(wheelGeometry(), materials.painted, ends.length)
    this.wheel.frustumCulled = false
    this.wheel.castShadow = true
    root.add(this.wheel)
  }

  /** 讓轉輪跟著纜繩轉；travelled 是那條纜繩走了多遠。 */
  turn(travelled: (lift: Lift) => number) {
    const { dummy, wheel } = this
    this.wheels.forEach(({ lift, t }, i) => {
      dummy.position.set(t.x, t.y, t.z)
      dummy.rotation.set(0, (lift.side * travelled(lift)) / ROPE_SIDE, 0)
      dummy.updateMatrix()
      wheel.setMatrixAt(i, dummy.matrix)
    })
    wheel.instanceMatrix.needsUpdate = true
  }
}
