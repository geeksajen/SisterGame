import { FreeRide } from './freeride'
import { TREE_CELL, type Resort, type Start, type Way } from './resort'
import type { Input, Stance } from './skater'
import { clamp } from './terrain'

/**
 * 首頁的開場：第一次打開時，先看到人從鏡頭前壓彎滑過，再滑進起點停下來。
 * 壓彎那一段是真的在雪道上滑，只是左右照著寫好的按；路上會撞到東西的起點就不演這一段。
 */

/** 鏡頭打開以前先滑多久（秒），速度才夠快；以及這一段給人看多久 */
const BEFORE = 3.6
export const SHOT = 1.9
/** 從旁邊滑進起點、停下來要多久（秒），以及從多遠滑進來（公尺） */
export const ARRIVE = 1.15
const FROM = 6.5
const STEP = 1 / 60
/** 什麼時候（秒）開始往哪邊壓；最後一個彎壓得最低的時候，正好在鏡頭前面 */
const TURNS: [from: number, steer: number][] = [[0, 0], [2.5, 1], [2.93, -1], [4.07, 1], [5.1, -1]]
/** 鏡頭跟在人的旁邊：往前、往旁邊、往上幾公尺 */
export const BESIDE = { ahead: 1.8, aside: 6.2, rise: 1, aim: 0.35, fov: 55, wide: 42, tall: 0.15 }
/** 鏡頭到人之間，樹離這麼近（公尺）就會擋住 */
const CLEAR = 1.6

const inputAt = (time: number, side: number): Input => ({ steer: -side * TURNS.findLast(([from]) => time >= from)![1], up: false, down: false, jump: false })

/** 鏡頭跟著滑道的方向，不跟著人左右轉。 */
export function besideOf(resort: Resort, { sim: { x, z, safe }, side }: Stunt) {
  const { heading } = resort.pointOn(safe.run, safe.along), dx = Math.sin(heading), dz = -Math.cos(heading), aside = side * BESIDE.aside
  return { x: x + dx * BESIDE.ahead - dz * aside, z: z + dz * BESIDE.ahead + dx * aside }
}
export function hidden(resort: Resort, stunt: Stunt) {
  const { sim } = stunt, eye = besideOf(resort, stunt), i = Math.floor((sim.x + eye.x) / 2 / TREE_CELL), j = Math.floor((sim.z + eye.z) / 2 / TREE_CELL)
  const dx = eye.x - sim.x, dz = eye.z - sim.z, long = dx * dx + dz * dz
  for (let a = i - 2; a <= i + 2; a++) {
    for (let b = j - 2; b <= j + 2; b++) {
      const tree = resort.treeAt(a, b)
      if (!tree) continue
      const t = clamp(((tree.x - sim.x) * dx + (tree.z - sim.z) * dz) / long, 0, 1.2)
      if (Math.hypot(tree.x - sim.x - dx * t, tree.z - sim.z - dz * t) < CLEAR * tree.scale) return true
    }
  }
  return false
}

/** 開場壓彎的那一段。 */
export class Stunt {
  readonly sim: FreeRide
  /** 鏡頭在哪一邊：-1 左、1 右；左右也照著換邊 */
  readonly side: number
  private time = 0

  constructor(resort: Resort, way: Way, start: Start, stance: Stance | null, side: number) {
    this.side = side
    this.sim = new FreeRide(resort, start, 'instant')
    this.sim.stance = stance
    this.sim.standAt(way)
    this.sim.leave()
  }
  get shown() { return this.time - BEFORE }
  get done() { return this.shown >= SHOT }
  step(dt: number) {
    this.sim.update(dt, inputAt(this.time, this.side))
    this.sim.events.length = 0
    this.time += dt
  }
  /** 滑到鏡頭打開的時候。 */
  lead() { while (this.shown < 0) this.step(STEP) }
}

/** 先自己滑一次看看，回傳路上經過的地方；會摔、會飛起來，或被樹擋住就是 null。 */
function scout(resort: Resort, trial: Stunt) {
  const { sim } = trial, passes: { x: number; z: number }[] = []
  for (let n = 0; !trial.done; n++) {
    trial.step(STEP)
    if (sim.crash > 0 || sim.finished) return null
    if (trial.shown < 0) continue
    if (sim.airborne || sim.grind || sim.grove || sim.below) return null
    if (n % 6 === 0) {
      if (hidden(resort, trial)) return null
      passes.push({ x: sim.x, z: sim.z })
    }
  }
  return passes
}
/** 找出鏡頭在哪一邊拍得到。兩邊都不行是 null；passes 是路上經過的地方，要請別人讓開。 */
export function rehearse(resort: Resort, way: Way, start: Start, stance: Stance | null) {
  for (const side of [-1, 1]) {
    const passes = scout(resort, new Stunt(resort, way, start, stance, side))
    if (!passes) continue
    const stunt = new Stunt(resort, way, start, stance, side)
    stunt.lead()
    return { stunt, passes }
  }
  return null
}

/** 滑進起點停下來：過了 time 秒，還差幾公尺、多快（公尺／秒）。 */
export function arriving(time: number) {
  const left = clamp(1 - time / ARRIVE, 0, 1)
  return { far: FROM * left * left, speed: (2 * FROM * left) / ARRIVE }
}
