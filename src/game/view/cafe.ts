import * as THREE from 'three'
import type { CafeData } from '../resort'
import { merged, painted, placed } from './models'

/** 牆多高、屋頂再往上多高、屋簷伸出去多少（公尺） */
const WALL = 3.9, RISE = 4.4, EAVES = 0.9
/** 一根原木多粗 */
const LOG = 0.48
const LOGS = ['#9a6340', '#875333']
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d)
type Spin = (g: THREE.BufferGeometry) => THREE.BufferGeometry

/** 長峰山腰的木屋餐廳：十字形、疊起來的原木牆、厚雪屋頂、南邊有木平台。原點在中心的室內地板，deep 是牆往下伸多深，斜坡上才不會懸空。 */
export function cafeGeometry({ main, wing, deck }: CafeData, deep: number) {
  const solid: THREE.BufferGeometry[] = [], snow: THREE.BufferGeometry[] = [], glass: THREE.BufferGeometry[] = []
  for (const [[wide, long], spin] of [[main, (g) => g], [wing, (g) => g.rotateY(Math.PI / 2)]] as [[number, number], Spin][]) {
    const half = wide / 2, slope = Math.atan2(RISE, half), slant = Math.hypot(half, RISE) + EAVES
    solid.push(spin(painted(box(wide + 0.3, deep, long + 0.3), '#8d7f86', { at: [0, -deep / 2, 0] })))
    for (let y = 0, n = 0; y < WALL + RISE - LOG; y += LOG, n++) {
      // 山牆的原木愈往上愈短
      const w = y < WALL ? wide : wide * (1 - (y - WALL) / RISE)
      solid.push(spin(painted(box(w + (n % 2) * 0.16, LOG, long + (n % 2) * 0.16), LOGS[n % 2], { at: [0, y + LOG / 2, 0] })))
    }
    for (const d of [-1, 1]) {
      const over = (r: number, up: number) => [d * (half + EAVES * Math.cos(slope) - (slant / 2) * Math.cos(slope)) + d * Math.sin(slope) * up, WALL + (slant / 2 - EAVES) * Math.sin(slope) + Math.cos(slope) * up, 0].map((v) => v * r) as [number, number, number]
      solid.push(spin(painted(box(slant, 0.22, long + 2), '#51637f', { at: over(1, 0.1), turn: [0, 0, -d * slope] })))
      snow.push(spin(placed(box(slant - 0.25, 0.55, long + 1.8), { at: over(1, 0.46), turn: [0, 0, -d * slope] })))
      // 山牆上的大窗和兩側的窗戶
      for (const x of [-half * 0.5, half * 0.5]) {
        solid.push(spin(painted(box(2.5, 1.9, 0.2), '#f4efe4', { at: [x, 1.85, d * (long / 2 + 0.06)] })))
        glass.push(spin(placed(box(2.1, 1.5, 0.2), { at: [x, 1.85, d * (long / 2 + 0.12)] })))
      }
      // 另一頭的山牆掛招牌
      if (d < 0) glass.push(spin(placed(box(1.6, 1.3, 0.2), { at: [0, WALL + 1.1, d * (long / 2 + 0.12)] })))
      for (let z = -long / 2 + 2.6; z <= long / 2 - 2.5; z += 3.6) glass.push(spin(placed(box(0.2, 1.3, 1.5), { at: [d * (half + 0.12), 1.95, z] })))
    }
    snow.push(spin(placed(box(1.4, 0.5, long + 1.8), { at: [0, WALL + RISE + 0.5, 0] })))
  }
  solid.push(painted(box(1.5, 4.4, 1.5), '#8d7f86', { at: [main[0] * 0.28, WALL + RISE - 0.9, -main[1] * 0.3] }))
  snow.push(placed(box(1.7, 0.4, 1.7), { at: [main[0] * 0.28, WALL + RISE + 1.5, -main[1] * 0.3] }))

  // 木平台：欄杆、兩張長桌
  const out = main[1] / 2 + deck, mid = main[1] / 2 + deck / 2, side = main[0] / 2
  solid.push(painted(box(main[0], 0.3, deck), '#b98a5c', { at: [0, -0.15, mid] }), painted(box(main[0] - 0.6, deep, deck - 0.6), '#6b4a3a', { at: [0, -deep / 2 - 0.3, mid] }))
  solid.push(painted(box(main[0], 0.14, 0.14), '#6b4a3a', { at: [0, 1, out - 0.1] }), ...[-1, 1].map((s) => painted(box(0.14, 0.14, deck), '#6b4a3a', { at: [s * (side - 0.1), 1, mid] })))
  for (let x = -side + 0.1; x <= side; x += (side * 2 - 0.2) / 6) solid.push(painted(box(0.14, 1.1, 0.14), '#6b4a3a', { at: [x, 0.5, out - 0.1] }))
  for (const x of [-side * 0.5, side * 0.5]) {
    solid.push(painted(box(2.6, 0.14, 1), '#d9a871', { at: [x, 0.8, mid] }), painted(box(0.3, 0.8, 0.7), '#6b4a3a', { at: [x, 0.4, mid] }))
    for (const s of [-1, 1]) solid.push(painted(box(2.6, 0.12, 0.36), '#d9a871', { at: [x, 0.45, mid + s * 0.95] }))
    snow.push(placed(box(2.4, 0.16, 0.9), { at: [x, 0.95, mid] }))
  }
  const smoke = merged([0, 1, 2, 3].map((i) => placed(new THREE.IcosahedronGeometry(0.5 + i * 0.26, 1), { at: [main[0] * 0.28 + i * 0.7, WALL + RISE + 2.6 + i * 1.4, -main[1] * 0.3] })))
  return { solid: merged(solid), snow: merged(snow), glass: merged(glass), smoke, sign: { high: WALL + 0.75, south: main[1] / 2 + 0.45, east: wing[1] / 2 + 0.45 } }
}
