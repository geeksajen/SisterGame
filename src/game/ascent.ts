import { onLift, type Dock } from './resort'
import { clamp, lerp } from './terrain'

/**
 * 坐纜車上山。長的纜車全程要好幾分鐘，所以剪成山腳、半山腰、山頂三段，
 * 每段都用看得清楚風景的速度走；短的纜椅一路坐到底。
 * 坐到下車的地方就結束，接著由 Alight 走下車。要轉乘的，兩條各坐頭尾兩段，換車的那一下跳接過去。
 */

const PACE = 14
/** 每一段多長（公尺） */
const SHOT = 125
/** 轉乘時，中間那兩段多長 */
const CHANGE = 45
/** 進出站時慢慢加速、減速的距離 */
const EASE = 22
/** 在車站裡的速度是平常的幾成；纜車要慢到走得出來 */
const SLOW = { chair: 0.3, gondola: 0.14 }
/** 離下車的地方這麼近就準備下車（公尺） */
export const NEAR = 13
/** 到站前後差多少秒以內按，算是抓準時機 */
const TIMELY = 0.9

export class Ascent {
  /** 現在坐的這一條；轉乘以後是第二條 */
  dock: Dock
  /** 目前在纜繩上的位置 */
  along: number
  speed = 0
  /** 目前是第幾段；換段的瞬間畫面會跳過中間的路程 */
  shot = 0
  done = false
  /** 準備下車時按了沒有：還沒按是 null，抓準時機是 true。沒按或按錯都會自己下車，不會摔 */
  timed: boolean | null = null
  private readonly shots: { dock: Dock; a: number; b: number }[]

  constructor(dock: Dock) {
    this.dock = dock
    const { from, to, then } = dock, length = to - from
    const pairs = then ? [[from, from + SHOT], [to - CHANGE, to]]
      : length < SHOT * 3.3 ? [[from, to]] : [[from, from + SHOT], [(from + to - SHOT) / 2, (from + to + SHOT) / 2], [to - SHOT, to]]
    this.shots = pairs.map(([a, b]) => ({ dock, a, b }))
    if (then) this.shots.push({ dock: then, a: then.from, b: then.from + CHANGE }, { dock: then, a: then.to - SHOT, b: then.to })
    this.along = from
  }

  update(dt: number) {
    if (this.done) return
    const { from, to, lift: { kind } } = this.dock
    this.speed = PACE * Math.min(lerp(0.3, 1, clamp((this.along - from) / EASE, 0, 1)), lerp(SLOW[kind], 1, clamp((to - this.along) / EASE, 0, 1)))
    this.along = Math.min(to, this.along + this.speed * dt)
    if (this.along < this.shots[this.shot].b) return
    if (this.shot === this.shots.length - 1) this.done = true
    else this.cut(this.shot + 1)
  }

  private cut(shot: number) {
    this.shot = shot
    this.dock = this.shots[shot].dock
    this.along = this.shots[shot].a
  }

  /** 按了跳躍鍵或畫面上的按鈕：還在路上就直接到站前面；快下車時是站起來，抓準時機會滑得快一點。 */
  press() {
    if (!this.near) {
      this.cut(this.shots.length - 1)
      this.along = this.dock.to - NEAR
    } else if (this.dock.lift.kind === 'gondola') this.done = true
    else this.timed ??= this.now
  }

  /** 離下車的地方還有多遠；還沒轉乘時不算。 */
  get left() { return this.dock.then ? Infinity : this.dock.to - this.along }
  /** 快到站了，準備下車。 */
  get near() { return this.shot === this.shots.length - 1 && this.along >= this.dock.to - NEAR }
  /** 現在站起來正好。 */
  get now() { return this.near && this.dock.lift.kind === 'chair' && (this.dock.to - this.along) / Math.max(0.1, this.speed) < TIMELY }

  /** 看得到的路程走了多少，0..1。 */
  get progress() {
    const total = this.shots.reduce((sum, { a, b }) => sum + b - a, 0)
    const before = this.shots.slice(0, this.shot).reduce((sum, { a, b }) => sum + b - a, 0)
    return clamp((before + this.along - this.shots[this.shot].a) / total, 0, 1)
  }

  /** 車廂吊在纜繩上的位置。 */
  get car() { return onLift(this.dock.lift, this.along) }
}
