import { CHUNK, Course, GATE_RADIUS, type Gate, type Obstacle, type Ramp } from './course'
import { clamp, crossSlope, damp, groundHeight, lerp, TRACK_HALF_WIDTH, trackCenter } from './terrain'

/**
 * 遊戲規則，完全不碰畫面，所以可以直接在 Node 裡測試。
 * 距離單位是公尺、時間是秒；前進方向為 -z。
 */

export interface Input {
  /** -1 左 .. 1 右 */
  steer: number
  /** 上：地面加速／空中前空翻 */
  up: boolean
  /** 下：地面煞車／空中後空翻 */
  down: boolean
  jump: boolean
}

export type SimEvent =
  | { type: 'coin'; x: number; y: number; z: number }
  | { type: 'deliver'; gate: Gate; points: number; combo: number }
  | { type: 'miss' }
  | { type: 'jump'; power: number }
  | { type: 'ramp' }
  | { type: 'land'; impact: number }
  | { type: 'trick'; name: string; points: number }
  | { type: 'near'; points: number }
  | { type: 'crash'; kind: Obstacle['kind'] | 'landing' }
  | { type: 'recover' }
  | { type: 'boost' }
  | { type: 'caught' }

const GRAVITY = 22
const CRASH_TIME = 1.2
const START_GAP = 48
const MAX_GAP = 95
const MAX_COMBO = 9
const SPIN_RATE = (Math.PI * 2) / 0.68
const MAX_STEP = 1 / 90

/** 直滑時的巡航速度，越遠越快。 */
export const cruiseSpeed = (distance: number) => lerp(20, 33, clamp(distance / 5000, 0, 1))
/** 雪崩比直滑慢：剛出發時寬容，三公里後幾乎跟得上直滑，摔倒就會被追近。 */
export const avalancheSpeed = (distance: number) =>
  cruiseSpeed(distance) * lerp(0.76, 0.93, clamp(distance / 3000, 0, 1))

export class Sim {
  readonly course: Course
  events: SimEvent[] = []

  x: number
  y: number
  z = 0
  speed = 12
  heading = 0
  steer = 0
  vy = 0
  airborne = false
  airTime = 0
  /** 蓄力 0..1 */
  charge = 0
  spin = 0
  flip = 0
  boost = 0.35
  boosting = false
  braking = false
  crash = 0
  invulnerable = 0

  avalanche = -START_GAP
  over = false
  overTime = 0
  time = 0

  coins = 0
  combo = 1
  bestCombo = 1
  deliveries = 0
  tricks = 0
  bonus = 0

  private ramp: Ramp | null = null
  private jumpHeld = false

  constructor(seed: number) {
    this.course = new Course(seed)
    this.x = this.course.lane(0)
    this.y = groundHeight(this.x, 0)
  }

  get distance() { return -this.z }
  get gap() { return this.distance - this.avalanche }
  get score() { return Math.floor(this.distance) + this.bonus }

  update(dt: number, input: Input) {
    const steps = Math.max(1, Math.ceil(dt / MAX_STEP))
    for (let i = 0; i < steps; i++) this.step(dt / steps, input)
  }

  private step(dt: number, input: Input) {
    this.time += dt
    // 追上之後雪牆再往前衝十幾公尺才停下
    // 貼近時稍微放慢，讓玩家有機會驚險逃脫
    const pace = this.over ? Math.exp(-this.overTime * 2) : lerp(0.86, 1, clamp(this.gap / 25, 0, 1))
    this.avalanche += avalancheSpeed(this.distance) * dt * pace
    if (this.over) {
      this.overTime += dt
      return
    }
    this.avalanche = Math.max(this.avalanche, this.distance - MAX_GAP)
    this.invulnerable = Math.max(0, this.invulnerable - dt)

    if (this.crash > 0) this.stepCrashed(dt)
    else this.stepRiding(dt, input)

    this.collect()
    if (this.gap <= 0) {
      this.over = true
      this.boosting = false
      this.events.push({ type: 'caught' })
    }
  }

  private stepCrashed(dt: number) {
    this.crash -= dt
    this.speed = damp(this.speed, 0, 3.5, dt)
    this.z -= this.speed * dt
    const ground = groundHeight(this.x, this.z)
    this.vy -= GRAVITY * dt
    this.y = Math.max(ground, this.y + this.vy * dt)
    if (this.y === ground) this.vy = 0
    if (this.crash <= 0) {
      this.crash = 0
      this.y = ground
      this.airborne = false
      this.spin = this.flip = this.heading = this.steer = this.charge = 0
      this.speed = 9
      this.invulnerable = 1.8
      this.events.push({ type: 'recover' })
    }
  }

  private stepRiding(dt: number, input: Input) {
    this.steer = damp(this.steer, input.steer, 10, dt)
    this.braking = !this.airborne && input.down
    const wasBoosting = this.boosting
    this.boosting = !this.airborne && input.up && this.boost > (wasBoosting ? 0 : 0.08)
    if (this.boosting) {
      this.boost = Math.max(0, this.boost - dt * 0.42)
      if (!wasBoosting) this.events.push({ type: 'boost' })
    }

    const offset = this.x - trackCenter(this.z)
    const deep = Math.max(0, Math.abs(offset) - TRACK_HALF_WIDTH)

    if (this.airborne) {
      this.heading = damp(this.heading, this.steer * 0.45, 2, dt)
    } else {
      this.heading = damp(this.heading, this.steer * (this.braking ? 1 : 0.82), 5.5, dt)
      const target =
        cruiseSpeed(this.distance) *
        (1 - 0.13 * (this.heading / 0.82) ** 2) *
        (this.braking ? 0.5 : 1) *
        (this.boosting ? 1.45 : 1) *
        (1 - 0.5 * clamp(deep / 6, 0, 1))
      this.speed = damp(this.speed, target, target > this.speed ? (this.boosting ? 3 : 1.1) : 1.7, dt)
    }

    // 移動；深雪的山壁會把人推回雪道
    const beforeZ = this.z
    const groundBefore = groundHeight(this.x, this.z)
    this.x += Math.sin(this.heading) * this.speed * dt
    if (deep > 0 && !this.airborne) this.x -= crossSlope(this.x, this.z) * 7 * dt
    this.z -= Math.cos(this.heading) * this.speed * dt
    const center = trackCenter(this.z)
    this.x = clamp(this.x, center - TRACK_HALF_WIDTH - 9, center + TRACK_HALF_WIDTH + 9)

    const ground = groundHeight(this.x, this.z)
    const groundVy = (ground - groundBefore) / dt

    if (this.airborne) this.stepAir(dt, input, ground)
    else this.stepGround(dt, input, ground, groundVy, beforeZ)
    this.jumpHeld = input.jump

    this.collide(beforeZ)
    this.checkGates(beforeZ)
  }

  private stepGround(dt: number, input: Input, ground: number, groundVy: number, beforeZ: number) {
    const lift = this.rampLift(beforeZ)
    if (lift === 'launch') {
      this.takeOff(groundVy + 13 + this.charge * 3)
      this.events.push({ type: 'ramp' })
      return
    }
    this.y = ground + lift
    if (input.jump) {
      this.charge = Math.min(1, this.charge + dt / 0.5)
    } else if (this.jumpHeld && this.charge > 0) {
      const power = this.charge
      this.takeOff(groundVy + lerp(6.8, 11.5, power))
      this.events.push({ type: 'jump', power })
    }
  }

  private takeOff(vy: number) {
    this.airborne = true
    this.airTime = 0
    this.vy = vy
    this.charge = 0
    this.ramp = null
    this.spin = this.flip = 0
  }

  private stepAir(dt: number, input: Input, ground: number) {
    this.airTime += dt
    this.vy -= GRAVITY * dt
    this.y += this.vy * dt

    // 按住就轉，放開會自動收到最近的整圈
    const settle = (angle: number) => damp(angle, Math.round(angle / (Math.PI * 2)) * Math.PI * 2, 9, dt)
    if (Math.abs(input.steer) > 0.5) this.spin += Math.sign(input.steer) * SPIN_RATE * dt
    else this.spin = settle(this.spin)
    if (input.up !== input.down) this.flip += (input.up ? -1 : 1) * SPIN_RATE * 0.92 * dt
    else this.flip = settle(this.flip)

    if (this.y <= ground) {
      this.y = ground
      this.land()
    }
  }

  private land() {
    const turns = (a: number) => Math.round(a / (Math.PI * 2))
    const off = (a: number) => Math.abs(a - turns(a) * Math.PI * 2)
    const spins = Math.abs(turns(this.spin))
    const flips = Math.abs(turns(this.flip))
    const forward = this.flip < 0
    // 短跳時只是輕碰方向鍵不該受罰，所以只有真的轉到一半才算摔
    const clumsy = off(this.spin) > 1.75 || off(this.flip) > 1.35
    const impact = clamp(this.airTime / 1.4, 0.15, 1)
    this.airborne = false
    this.vy = 0
    this.spin = this.flip = 0
    if (clumsy) {
      this.doCrash('landing')
      return
    }
    this.events.push({ type: 'land', impact })
    if (spins + flips > 0) {
      const names = []
      if (flips) names.push((flips > 1 ? '雙' : '') + (forward ? '前空翻' : '後空翻'))
      if (spins) names.push(`轉體 ${spins * 360}`)
      const points = (spins * 150 + flips * 200) * (spins && flips ? 2 : 1) * this.combo
      this.tricks += spins + flips
      this.bonus += points
      this.addBoost(0.28 * (spins + flips))
      this.events.push({ type: 'trick', name: names.join('＋'), points })
    }
  }

  /** 目前腳下跳台的高度；滑出跳台末端時回傳 'launch'。 */
  private rampLift(beforeZ: number): number | 'launch' {
    if (this.ramp) {
      const r = this.ramp
      if (Math.abs(this.x - r.x) > r.width / 2 + 0.2) {
        this.ramp = null
        return 0
      }
      const t = (r.z - this.z) / r.length
      return t >= 1 ? 'launch' : Math.max(0, t) * r.height
    }
    for (const c of this.nearby()) {
      for (const r of c.ramps) {
        if (beforeZ > r.z && this.z <= r.z && Math.abs(this.x - r.x) < r.width / 2 + 0.2) this.ramp = r
      }
    }
    return 0
  }

  private nearby() {
    const i = Math.floor(this.distance / CHUNK)
    return [this.course.chunk(i - 1), this.course.chunk(i), this.course.chunk(i + 1)]
  }

  private collide(beforeZ: number) {
    for (const c of this.nearby()) {
      for (const o of c.obstacles) {
        const dz = this.z - o.z
        if (Math.abs(dz) > 5) continue
        const dx = Math.abs(this.x - o.x)
        const above = this.y - groundHeight(o.x, o.z)
        const hit = o.kind === 'log'
          ? dx < o.halfLength + 0.25 && Math.abs(dz) < o.radius + 0.1 && above < o.height
          : Math.hypot(dx, dz) < o.radius + 0.35 && above < o.height
        if (hit && this.invulnerable <= 0) {
          this.doCrash(o.kind)
          return
        }
        // 擦身而過
        if (!o.passed && beforeZ > o.z && this.z <= o.z) {
          o.passed = true
          const margin = dx - o.radius - o.halfLength
          if (o.kind !== 'cabin' && margin < 1.25 && margin > 0 && above < o.height && this.speed > 15 && this.invulnerable <= 0) {
            const points = 40 * this.combo
            this.bonus += points
            this.addBoost(0.07)
            this.events.push({ type: 'near', points })
          }
        }
      }
    }
  }

  private doCrash(kind: Obstacle['kind'] | 'landing') {
    this.crash = CRASH_TIME
    // 撞到東西會往後彈，角色才不會卡在樹裡被擋住；落地失敗則順勢往前滑
    this.speed *= kind === 'landing' ? 0.22 : -0.24
    this.vy = 5
    this.combo = 1
    this.ramp = null
    this.airborne = false
    this.boosting = this.braking = false
    this.charge = 0
    this.events.push({ type: 'crash', kind })
  }

  private checkGates(beforeZ: number) {
    for (const c of this.nearby()) {
      const g = c.gate
      if (!g || g.state !== 'pending' || !(beforeZ > g.z && this.z <= g.z)) continue
      const lift = this.y - groundHeight(g.x, g.z)
      if (Math.abs(this.x - g.x) < GATE_RADIUS + 0.35 && lift < 4.6) {
        g.state = 'delivered'
        const points = 300 * this.combo
        this.bonus += points
        this.deliveries++
        this.combo = Math.min(MAX_COMBO, this.combo + 1)
        this.bestCombo = Math.max(this.bestCombo, this.combo)
        this.addBoost(0.3)
        this.events.push({ type: 'deliver', gate: g, points, combo: this.combo })
      } else {
        g.state = 'missed'
        this.combo = 1
        this.events.push({ type: 'miss' })
      }
    }
  }

  private collect() {
    if (this.crash > 0) return
    for (const c of this.nearby()) {
      for (const coin of c.coins) {
        if (coin.taken || Math.abs(coin.z - this.z) > 1.3 || Math.abs(coin.x - this.x) > 1.5) continue
        const y = groundHeight(coin.x, coin.z) + coin.lift
        if (Math.abs(y - this.y - 1) > 2.1) continue
        coin.taken = true
        this.coins++
        this.bonus += 10
        this.addBoost(0.012)
        this.events.push({ type: 'coin', x: coin.x, y, z: coin.z })
      }
    }
  }

  private addBoost(v: number) { this.boost = clamp(this.boost + v, 0, 1) }
}
