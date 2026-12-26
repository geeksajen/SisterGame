import type { Input } from './skater'
import { clamp, damp } from './terrain'

/**
 * 飯店大廳：脫下雪板，在室內走路。
 * 座標單位是公尺，原點在大廳中央的地板；-z 是面向雪山的那面牆，大門也在那裡。
 * 家具的位置和大小規則與畫面共用，看到的家具就是走不過去的家具。
 */

export const HALF_WIDTH = 11
/** 面向雪山的牆，以及靠鏡頭這一側走得到的盡頭 */
export const BACK = -7
export const FRONT = 6
export const DOOR = { x: -7.7, width: 2.6 }

export type FurnitureKind = 'hearth' | 'sofa' | 'armchair' | 'table' | 'counter' | 'tree' | 'rack' | 'bench' | 'plant' | 'lamp' | 'shelf'
/** w、d 是轉好方向之後，在 x、z 方向占多寬；turn 是轉幾個直角，0 面向鏡頭。 */
export interface Furniture { kind: FurnitureKind; x: number; z: number; w: number; d: number; turn: number }

export const FURNITURE: readonly Furniture[] = [
  { kind: 'hearth', x: 1.6, z: -6.1, w: 3.6, d: 1.8, turn: 0 },
  { kind: 'sofa', x: -1.9, z: -2.7, w: 1.3, d: 3, turn: 1 },
  { kind: 'sofa', x: 5.1, z: -2.7, w: 1.3, d: 3, turn: 3 },
  { kind: 'armchair', x: 1.6, z: 0.7, w: 1.4, d: 1.3, turn: 2 },
  { kind: 'table', x: 1.6, z: -2.6, w: 1.7, d: 1.7, turn: 0 },
  { kind: 'counter', x: 8.3, z: 1.6, w: 1.2, d: 4.6, turn: 3 },
  { kind: 'shelf', x: 10.6, z: 1.6, w: 0.8, d: 4.2, turn: 3 },
  { kind: 'tree', x: 8.8, z: -4.7, w: 2.6, d: 2.6, turn: 0 },
  { kind: 'rack', x: -10.4, z: -4, w: 1.1, d: 2.6, turn: 1 },
  { kind: 'bench', x: -10.3, z: 0.2, w: 1, d: 2.8, turn: 1 },
  { kind: 'lamp', x: -2.9, z: -5.9, w: 0.7, d: 0.7, turn: 0 },
  { kind: 'plant', x: -5.3, z: -6.3, w: 0.9, d: 0.9, turn: 0 },
  { kind: 'plant', x: -10.2, z: 5.2, w: 0.9, d: 0.9, turn: 0 },
]

const WALK = 4.2
/** 人的半徑 */
const BODY = 0.42
const HOP = 4.6
const GRAVITY = 15
/** 離大門這麼近就能出去 */
const DOOR_RANGE = 2.6
/** 走一步多遠 */
const STEP = 1.05

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

export class Lobby {
  /** 從大門走進來，面向大廳裡面 */
  x = DOOR.x
  y = 0
  z = BACK + 1.9
  heading = Math.PI
  speed = 0
  /** 走了幾步；整數的瞬間腳落地 */
  stride = 0
  /** 已經走出大門 */
  out = false
  private vy = 0
  private jumpHeld = false

  /** 上下左右就是畫面上的方向。 */
  update(dt: number, input: Input) {
    const dx = input.steer, dz = (input.down ? 1 : 0) - (input.up ? 1 : 0), walking = dx !== 0 || dz !== 0
    if (walking) {
      const off = wrap(Math.atan2(dx, -dz) - this.heading)
      this.heading += clamp(off, -14 * dt, 14 * dt)
      // 轉身時先慢下來，不會往旁邊滑出去
      this.speed = damp(this.speed, WALK * Math.max(0, Math.cos(off)), 12, dt)
    } else this.speed = damp(this.speed, 0, 14, dt)

    if (input.jump && !this.jumpHeld && this.y === 0) this.vy = HOP
    this.jumpHeld = input.jump
    if (this.vy || this.y) {
      this.vy -= GRAVITY * dt
      this.y = Math.max(0, this.y + this.vy * dt)
      if (this.y === 0) this.vy = 0
    }

    const x = this.x, z = this.z
    this.x += Math.sin(this.heading) * this.speed * dt
    this.z -= Math.cos(this.heading) * this.speed * dt
    for (const f of FURNITURE) this.avoid(f)
    this.contain()
    const walked = Math.hypot(this.x - x, this.z - z)
    // 被擋住時腳也停下來
    if (dt > 0) this.speed = Math.min(this.speed, walked / dt + 0.4)
    if (this.y === 0) this.stride = this.speed < 0.15 ? Math.round(this.stride) : this.stride + walked / STEP
    this.out = this.z < BACK
  }

  /** 碰到家具就推到最近的一邊，所以會沿著邊滑過去。 */
  private avoid(f: Furniture) {
    const dx = this.x - f.x, dz = this.z - f.z
    const overX = f.w / 2 + BODY - Math.abs(dx), overZ = f.d / 2 + BODY - Math.abs(dz)
    if (overX <= 0 || overZ <= 0) return
    if (overX < overZ) this.x += Math.sign(dx || 1) * overX
    else this.z += Math.sign(dz || 1) * overZ
  }

  /** 牆擋住人，只有大門走得出去。 */
  private contain() {
    const doorway = Math.abs(this.x - DOOR.x) < DOOR.width / 2 - BODY
    this.z = clamp(this.z, doorway ? BACK - 0.5 : BACK + BODY, FRONT)
    if (this.z < BACK + BODY) this.x = clamp(this.x, DOOR.x - DOOR.width / 2 + BODY, DOOR.x + DOOR.width / 2 - BODY)
    this.x = clamp(this.x, BODY - HALF_WIDTH, HALF_WIDTH - BODY)
  }

  /** 就在大門旁邊。 */
  get atDoor() { return Math.hypot(this.x - DOOR.x, this.z - BACK) < DOOR_RANGE }
}
