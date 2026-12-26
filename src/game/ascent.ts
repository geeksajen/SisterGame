import { onLift, type Dock } from './resort'
import { clamp, lerp } from './terrain'

/**
 * 坐纜車上山。長的纜車全程要好幾分鐘，所以剪成山腳、半山腰、山頂三段，
 * 每段都用看得清楚風景的速度走；短的纜椅一路坐到底。
 */

const PACE = 14
/** 每一段多長（公尺） */
const SHOT = 125
/** 進出站時慢慢加速、減速的距離 */
const EASE = 22

export class Ascent {
  readonly dock: Dock
  /** 目前在纜繩上的位置 */
  along: number
  speed = 0
  /** 目前是第幾段；換段的瞬間畫面會跳過中間的路程 */
  shot = 0
  done = false
  private readonly shots: [number, number][]

  constructor(dock: Dock) {
    this.dock = dock
    const { from, lift: { length } } = dock
    this.shots = length < SHOT * 3.3 ? [[from, length]] : [[from, from + SHOT], [(length - SHOT) / 2, (length + SHOT) / 2], [length - SHOT, length]]
    this.along = from
  }

  update(dt: number) {
    if (this.done) return
    const { from, lift: { length } } = this.dock
    this.speed = PACE * lerp(0.3, 1, clamp(Math.min(this.along - from, length - this.along) / EASE, 0, 1))
    this.along += this.speed * dt
    if (this.along < this.shots[this.shot][1]) return
    if (this.shot === this.shots.length - 1) {
      this.done = true
      return
    }
    this.along = this.shots[++this.shot][0]
  }

  /** 不想等，直接到山上。 */
  skip() { this.done = true }

  /** 看得到的路程走了多少，0..1。 */
  get progress() {
    const total = this.shots.reduce((sum, [a, b]) => sum + b - a, 0)
    const before = this.shots.slice(0, this.shot).reduce((sum, [a, b]) => sum + b - a, 0)
    return clamp((before + this.along - this.shots[this.shot][0]) / total, 0, 1)
  }

  /** 車廂吊在纜繩上的位置。 */
  get car() { return onLift(this.dock.lift, this.along) }
}
