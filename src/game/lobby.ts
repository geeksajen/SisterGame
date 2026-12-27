import { doorway, perchesOf, ROOMS, type Door, type Furniture, type Perch, type Room, type RoomId } from './rooms'
import type { Input } from './skater'
import { clamp, damp } from './terrain'

/** 在飯店裡：脫下雪板走路，從大廳走進各個房間，坐下、躺著、睡覺和泡溫泉。 */

const WALK = 4.2
/** 人的半徑 */
const BODY = 0.42
const HOP = 4.6
const GRAVITY = 15
/** 離大門、離房間的門這麼近就能走過去 */
const DOOR_RANGE = 2.6
const ROOM_RANGE = 1.5
/** 剛走進房間時離門多遠 */
const INSIDE = 1.3
/** 離床或椅子的邊緣這麼近就能坐下 */
const REACH = 0.95
/** 坐下、躺下或起身要幾秒 */
const SETTLE = 0.6
/** 走一步多遠 */
const STEP = 1.05

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

/** 按 Enter 會做的事；sleep 是已經躺著，接著睡覺。 */
export type Offer = { do: 'door'; door: Door } | { do: 'rest'; perch: Perch } | { do: 'sleep' }

export class Lobby {
  room: Room = ROOMS.lobby
  /** 從大門走進來，面向大廳裡面 */
  x: number
  y = 0
  z: number
  heading: number
  speed = 0
  /** 走了幾步；整數的瞬間腳落地 */
  stride = 0
  /** 剛走過的門，由外面的流程換房間 */
  passed: Door | null = null
  /** 正在坐、躺或泡湯；人的 x、z 還留在原本站的地方，起身就回到那裡 */
  rest: Perch | null = null
  /** 坐下或躺下的程度 0..1 */
  ease = 0
  asleep = false
  private rising = false
  /** 正踩在哪一扇門的門框裡 */
  private sill: Door | null = null
  private vy = 0
  private jumpHeld = false

  constructor() {
    const { x, z, heading } = doorway(this.room, this.room.doors[0])
    this.x = x
    this.z = z + 1.9
    this.heading = heading
  }

  /** 走進另一個房間，站在通往原本房間的那扇門前面。 */
  enter(id: RoomId) {
    const from = this.room.id
    this.room = ROOMS[id]
    const { x, z, heading } = doorway(this.room, this.room.doors.find((d) => d.to === from)!)
    this.x = x + Math.sin(heading) * INSIDE
    this.z = z - Math.cos(heading) * INSIDE
    this.heading = heading
    this.y = this.vy = this.speed = 0
    this.passed = this.sill = null
  }

  /** 上下左右就是畫面上的方向。 */
  update(dt: number, input: Input) {
    if (this.rest) this.relax(dt, input)
    else this.walk(dt, input)
    this.jumpHeld = input.jump
  }

  private walk(dt: number, input: Input) {
    const dx = input.steer, dz = (input.down ? 1 : 0) - (input.up ? 1 : 0), walking = dx !== 0 || dz !== 0
    if (walking) {
      const off = wrap(Math.atan2(dx, -dz) - this.heading)
      this.heading += clamp(off, -14 * dt, 14 * dt)
      // 轉身時先慢下來，不會往旁邊滑出去
      this.speed = damp(this.speed, WALK * Math.max(0, Math.cos(off)), 12, dt)
    } else this.speed = damp(this.speed, 0, 14, dt)

    if (input.jump && !this.jumpHeld && this.y === 0) this.vy = HOP
    if (this.vy || this.y) {
      this.vy -= GRAVITY * dt
      this.y = Math.max(0, this.y + this.vy * dt)
      if (this.y === 0) this.vy = 0
    }

    const x = this.x, z = this.z
    this.x += Math.sin(this.heading) * this.speed * dt
    this.z -= Math.cos(this.heading) * this.speed * dt
    for (const f of this.room.furniture) this.avoid(f)
    this.contain()
    const walked = Math.hypot(this.x - x, this.z - z)
    // 被擋住時腳也停下來
    if (dt > 0) this.speed = Math.min(this.speed, walked / dt + 0.4)
    if (this.y === 0) this.stride = this.speed < 0.15 ? Math.round(this.stride) : this.stride + walked / STEP
  }

  /** 坐好或躺好以後，按任何方向鍵或空白鍵就起身。 */
  private relax(dt: number, input: Input) {
    this.ease = clamp(this.ease + (this.rising ? -dt : dt) / SETTLE, 0, 1)
    if (this.rising && this.ease === 0) this.rest = null
    else if (this.ease === 1 && (input.steer || input.up || input.down || (input.jump && !this.jumpHeld))) {
      this.rising = true
      this.asleep = false
    }
  }

  /** 按下 Enter。走過門的話要由外面的流程換房間。 */
  act(): Offer | null {
    const { offer } = this
    if (offer?.do === 'door') this.passed = offer.door
    else if (offer?.do === 'sleep') this.asleep = true
    else if (offer) {
      this.rest = offer.perch
      this.ease = this.y = this.vy = this.speed = 0
      this.stride = Math.round(this.stride)
      this.asleep = this.rising = false
    }
    return offer
  }

  /** 現在按 Enter 會做什麼。 */
  get offer(): Offer | null {
    if (this.rest) return this.rest.how === 'lie' && !this.asleep && !this.rising ? { do: 'sleep' } : null
    const away = (p: { x: number; z: number }) => Math.hypot(p.x - this.x, p.z - this.z)
    const [perch] = this.room.furniture
      .filter((f) => Math.hypot(Math.max(0, Math.abs(this.x - f.x) - f.w / 2), Math.max(0, Math.abs(this.z - f.z) - f.d / 2)) < REACH)
      .flatMap(perchesOf).sort((a, b) => away(a) - away(b))
    if (perch) return { do: 'rest', perch }
    const { door } = this
    return door && { do: 'door', door }
  }

  /** 旁邊的門。 */
  get door(): Door | null {
    const away = (d: Door) => {
      const { x, z } = doorway(this.room, d)
      return Math.hypot(x - this.x, z - this.z)
    }
    return this.room.doors.filter((d) => away(d) < (d.to === 'outside' ? DOOR_RANGE : ROOM_RANGE)).sort((a, b) => away(a) - away(b))[0] ?? null
  }

  /** 碰到家具就推到最近的一邊，所以會沿著邊滑過去。 */
  private avoid(f: Furniture) {
    const dx = this.x - f.x, dz = this.z - f.z
    const overX = f.w / 2 + BODY - Math.abs(dx), overZ = f.d / 2 + BODY - Math.abs(dz)
    if (overX <= 0 || overZ <= 0) return
    if (overX < overZ) this.x += Math.sign(dx || 1) * overX
    else this.z += Math.sign(dz || 1) * overZ
  }

  /** 牆擋住人，只有門走得出去。 */
  private contain() {
    const { half, back, front, doors } = this.room, { sill } = this
    const play = (d: Door) => d.width / 2 - BODY
    const door = sill ?? doors.find((d) => Math.abs((d.wall === 'back' ? this.x : this.z) - d.at) < play(d))
    // 已經走進門框裡，左右就被門框擋住
    if (sill?.wall === 'back') this.x = clamp(this.x, sill.at - play(sill), sill.at + play(sill))
    else if (sill) this.z = clamp(this.z, sill.at - play(sill), sill.at + play(sill))
    const wall = door?.wall
    this.z = clamp(this.z, wall === 'back' ? back - 0.5 : back + BODY, front)
    this.x = clamp(this.x, wall === 'left' ? -half - 0.5 : BODY - half, wall === 'right' ? half + 0.5 : half - BODY)
    // 走進門框多深；整個人都過了牆面才算走出去
    const deep = wall === 'back' ? back + BODY - this.z : wall === 'left' ? BODY - half - this.x : wall === 'right' ? this.x - half + BODY : 0
    this.sill = door && deep > 0 ? door : null
    this.passed = door && deep > BODY ? door : null
  }
}
