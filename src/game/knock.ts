import { GRAVITY } from './skater'
import { damp } from './terrain'

/**
 * 撞到人的力道。兩個人差不多重，撞上後把速度分掉，一起往前滑；看的是兩人的速度差，不是玩家自己多快。
 * 沒有人會受傷，但是撞得愈快，要愈久才爬得起來。
 */

/** 輕輕碰到、撞倒、噴飛 */
export type Blow = 'bump' | 'spill' | 'blast'

export interface Vec { x: number; z: number }
/** 撞上以後，兩個人各自的速度。 */
export interface Knock { blow: Blow; me: Vec; them: Vec }

const BLOWS: Blow[] = ['bump', 'spill', 'blast']
/** 速度差到多少（公尺／秒）算撞倒、噴飛：時速 25 和 60 公里 */
const SPILL_FROM = 25 / 3.6
const BLAST_FROM = 60 / 3.6
/** 偏離正面這麼多（夾角的餘弦）就是擦到，降一級 */
const SQUARE = 0.7
/** 撞上後分開得多快：0 是黏在一起滑，1 是完全彈開 */
const SPRINGY = 0.3
/** 就算正面撞上，兩個人也會往兩側偏開一點（弧度），爬起來時對方才不會擋在正前方 */
const PART = { me: 0.12, them: 0.3 }
/** 每一級滑出去最快多快（公尺／秒） */
const FASTEST: Record<Blow, number> = { bump: 2.5, spill: 8, blast: 17 }
/** 往上飛多快 */
export const LIFT: Record<Blow, number> = { bump: 1.2, spill: 2.4, blast: 7 }
/** 在雪上滑行時，速度掉得多快 */
export const DRAG: Record<Blow, number> = { bump: 3.5, spill: 1.2, blast: 1.05 }
/** 玩家多久爬起來（秒） */
export const LIE_TIME: Record<Blow, number> = { bump: 0.8, spill: 1.5, blast: 2.5 }
/** 對方從撞上到站好多久；坐著的人都比玩家晚一點起來 */
export const THEIR_TIME: Record<Blow, number> = { bump: 0.7, spill: 2.6, blast: 3.8 }
/** 對方每滑一公尺，身體轉多少（弧度） */
export const TWIRL: Record<Blow, number> = { bump: 0, spill: 0.4, blast: 0.12 }
/** 噴飛前停頓一下 */
export const HOLD: Record<Blow, number> = { bump: 0, spill: 0.03, blast: 0.08 }

const turned = ({ x, z }: Vec, angle: number): Vec => ({ x: x * Math.cos(angle) - z * Math.sin(angle), z: x * Math.sin(angle) + z * Math.cos(angle) })

/** me、them 是撞上前的速度，to 是從我到對方的方向。正在分開時不算撞到。 */
export function knock(me: Vec, them: Vec, to: Vec): Knock | null {
  const far = Math.hypot(to.x, to.z) || 1, nx = to.x / far, nz = to.z / far
  const vx = me.x - them.x, vz = me.z - them.z, closing = vx * nx + vz * nz, fast = Math.hypot(vx, vz)
  if (closing <= 0.2) return null
  const level = (fast >= BLAST_FROM ? 2 : fast >= SPILL_FROM ? 1 : 0) - (closing / fast < SQUARE ? 1 : 0), blow = BLOWS[Math.max(0, level)]
  const push = (closing * (1 + SPRINGY)) / 2
  // 對方在前進方向的右邊是正的
  const side = vx * nz - vz * nx < 0 ? -1 : 1
  const mine = turned({ x: me.x - nx * push, z: me.z - nz * push }, -side * PART.me), theirs = turned({ x: them.x + nx * push, z: them.z + nz * push }, side * PART.them)
  // 兩個人用同樣的比例放慢，才不會又疊在一起
  const slow = Math.min(1, FASTEST[blow] / Math.max(Math.hypot(mine.x, mine.z), Math.hypot(theirs.x, theirs.z)))
  return { blow, me: { x: mine.x * slow, z: mine.z * slow }, them: { x: theirs.x * slow, z: theirs.z * slow } }
}

/** 被撞出去的人：先飛起來，落地後在雪上滑到停。 */
export class Tumble {
  readonly blow: Blow
  /** 往哪裡飛（弧度） */
  readonly way: number
  /** 撞上後過了多久 */
  age = 0
  speed: number
  /** 離雪面多高 */
  height = 0
  private rise: number

  constructor(blow: Blow, { x, z }: Vec) {
    this.blow = blow
    this.way = Math.atan2(x, -z)
    this.speed = Math.hypot(x, z)
    this.rise = LIFT[blow]
  }

  /** 還在剛撞上的停頓裡。 */
  get held() { return this.age <= HOLD[this.blow] }

  /** 過了 dt 秒，回傳在地面上移動多少。 */
  step(dt: number): Vec {
    this.age += dt
    if (this.held) return { x: 0, z: 0 }
    this.rise -= GRAVITY * dt
    this.height = Math.max(0, this.height + this.rise * dt)
    if (!this.height) {
      this.rise = 0
      this.speed = damp(this.speed, 0, DRAG[this.blow], dt)
    }
    return { x: Math.sin(this.way) * this.speed * dt, z: -Math.cos(this.way) * this.speed * dt }
  }
  /** 撞到樹或房子，停在前面。 */
  stop() { this.speed = 0 }
}
