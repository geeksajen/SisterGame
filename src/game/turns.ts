import { clamp, damp } from './terrain'

/** 刻滑的數字：都從真正滑出來的彎算，不是另外編的。 */

/** 真實的重力，用來把過彎的力道換成 G 和角度 */
const G = 9.8
/** 刃壓超過這麼多才算開始一個彎，收到這麼少就算結束 */
const START = 0.22
const END = 0.1
/** 太短或太淺的不算一彎 */
const SHORTEST = 0.35
const SHALLOWEST = 15
/** 側滑超過這個角度（弧度）就是打滑，和 carve-ride.ts 的 SKID 一樣 */
const SKID = 0.1
/** 一彎裡打滑的時間佔幾成以下算乾淨、以下算普通 */
const CLEAN = 0.08
const FAIR = 0.35
/** 留最近幾彎 */
export const KEPT = 8

export type Grade = 'clean' | 'fair' | 'skid'
/** 一個彎：往哪邊、最大角度（度）和 G，以及刻得乾不乾淨 */
export interface Turn { side: -1 | 1; angle: number; g: number; grade: Grade }
interface Carver { airborne: boolean; crash: number; edge: number; slip: number; bite: number }

/** 過彎的力道要立刃幾度才平衡，以及身體承受幾個 G。 */
export const angleOf = (bite: number) => (Math.atan(Math.abs(bite) / G) * 180) / Math.PI
export const forceOf = (bite: number) => Math.hypot(1, bite / G)

export class Turns {
  readonly last: Turn[] = []
  /** 做完幾彎了 */
  count = 0
  /** 顯示用：衝到最高很快，掉下來慢一點，眼睛才來得及看 */
  angle = 0
  g = 1
  private bite = 0
  private now: { side: -1 | 1; time: number; skid: number; angle: number; g: number } | null = null

  update(dt: number, s: Carver) {
    const gliding = !s.airborne && s.crash <= 0
    this.bite = damp(this.bite, gliding ? s.bite : 0, 14, dt)
    const angle = angleOf(this.bite), g = gliding ? forceOf(this.bite) : 0
    this.angle = angle > this.angle ? angle : damp(this.angle, angle, 3.5, dt)
    this.g = g > this.g ? g : damp(this.g, g, 3.5, dt)
    // 飛起來或摔倒，這一彎就不算了
    if (!gliding) { this.now = null; return }
    const side = Math.sign(s.edge) as -1 | 0 | 1, depth = Math.abs(s.edge)
    if (this.now && (side !== this.now.side || depth < END)) this.finish()
    if (!this.now && side && depth > START) this.now = { side, time: 0, skid: 0, angle: 0, g: 1 }
    const { now } = this
    if (!now) return
    now.time += dt
    if (Math.abs(s.slip) > SKID) now.skid += dt
    // 剛換邊時，力道還是上一彎留下來的
    if (Math.sign(this.bite) !== now.side) return
    now.angle = Math.max(now.angle, angle)
    now.g = Math.max(now.g, g)
  }

  private finish() {
    const { side, time, skid, angle, g } = this.now!
    this.now = null
    if (time < SHORTEST || angle < SHALLOWEST) return
    const part = clamp(skid / time, 0, 1)
    this.last.push({ side, angle, g, grade: part < CLEAN ? 'clean' : part < FAIR ? 'fair' : 'skid' })
    if (this.last.length > KEPT) this.last.shift()
    this.count++
  }
}
