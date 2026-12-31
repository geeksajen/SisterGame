import * as THREE from 'three'
import type { Ground } from './effects'
import type { Materials } from './atmosphere'
import * as models from './models'
import { signTexture } from './signs'

/** 橫樑離雪面多高。鏡頭跟在後面會從底下穿過去，太低就會撞上 */
const CLEAR = 4.6

/** 橫跨雪道的拱門，兩面都掛名牌；half 是柱子離中央多遠，paint 是拱門的材質，color 是名牌左邊的顏色。big 是名牌放大幾倍；sign 是名牌的正中央。 */
export function raiseArch({ x, z, heading }: { x: number; z: number; heading: number }, half: number, name: string, small: string, paint: THREE.Material, color: string, height: Ground, mat: Materials, big = 1) {
  const base = height(x, z), group = new THREE.Group()
  const foot = (d: number) => height(x + Math.cos(heading) * d, z + Math.sin(heading) * d) - base
  const left = foot(-half), right = foot(half), top = Math.max(left, right, 0) + CLEAR
  const parts = models.archGeometry(half, left, right, top)
  const frame = new THREE.Mesh(parts.frame, paint)
  frame.castShadow = true
  group.add(frame, new THREE.Mesh(parts.knobs, mat.gate))
  const face = new THREE.MeshBasicMaterial({ map: signTexture(name, small, color) })
  for (const side of [1, -1]) {
    const board = new THREE.Mesh(new THREE.PlaneGeometry(4.6 * big, 1.72 * big), face)
    board.position.set(0, top + 0.95, side * 0.17)
    board.rotation.y = side > 0 ? 0 : Math.PI
    group.add(board)
  }
  group.position.set(x, base, z)
  group.rotation.y = -heading
  return { group, sign: new THREE.Vector3(x, base + top + 0.95, z) }
}
