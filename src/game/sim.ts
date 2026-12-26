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

/**
 * instant：按下就跳，按住跳更高；空中方向鍵輕按微調落點，按住才做特技。
 * charge：按住蓄力，放開才跳；空中方向鍵一按就做特技。
 */
export type JumpMode = 'instant' | 'charge'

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
  | { type: 'finish' }

const GRAVITY = 22
const CRASH_TIME = 1.2
export const START_GAP = 48
export const MAX_GAP = 95
/** 比賽中被雪崩埋住的時間；加上重新起步，總共大約損失 3 秒 */
const BURIED_TIME = 2.2
/** 比賽中落後很多時，滑行最多快多少 */
const CATCH_UP_SPEED = 0.12
const MAX_COMBO = 9
const SPIN_RATE = (Math.PI * 2) / 0.68
const MAX_STEP = 1 / 90

/** 以下只用於 instant 跳法 */
const JUMP_SPEED = 8.4
/** 按住空白鍵時，上升初期重力變小的時間與比例 */
const JUMP_HOLD_TIME = 0.22
const JUMP_HOLD_GRAVITY = 0.25
/** 落地前多久內按下都算數 */
const JUMP_BUFFER = 0.15
/** 衝出跳台後多久內按下仍有加成 */
const COYOTE_TIME = 0.1
/** 空中按住方向鍵超過這個時間才開始轉體 */
const SPIN_DELAY = 0.16

/** 直滑時的巡航速度，越遠越快。 */
export const cruiseSpeed = (distance: number) => lerp(20, 33, clamp(distance / 5000, 0, 1))
/** 雪崩比直滑慢：剛出發時寬容，三公里後幾乎跟得上直滑，摔倒就會被追近。 */
export const avalancheSpeed = (distance: number) =>
  cruiseSpeed(distance) * lerp(0.76, 0.93, clamp(distance / 3000, 0, 1))

/** 雪崩這一刻的速度；貼近時稍微放慢，讓玩家有機會驚險逃脫。 */
export const avalanchePace = (distance: number, gap: number) =>
  avalancheSpeed(distance) * lerp(0.86, 1, clamp(gap / 25, 0, 1))

/** 轉到一半放開時，收到最近的整圈。 */
const settle = (angle: number, dt: number) => damp(angle, Math.round(angle / (Math.PI * 2)) * Math.PI * 2, 9, dt)

/** 上＝前空翻（-1），下＝後空翻（1），同時按或都沒按為 0。 */
const flipDirection = (input: Input) => (input.up === input.down ? 0 : input.up ? -1 : 1)

export class Sim {
  readonly course: Course
  events: SimEvent[] = []
  jumpMode: JumpMode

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

  /** 比賽的終點距離；null 代表一直滑到被雪崩追上。比賽中雪崩由 Race 控制 */
  readonly goal: number | null
  /** 抵達終點的時間（秒） */
  finishTime: number | null = null
  /** 比完了，正自己沿路線停下，不再受操作與障礙物影響 */
  coasting = false
  /** 停下時離安全路線多遠，兩人各停一邊才不會疊在一起 */
  parkOffset = 0
  /** 還要多久才能從雪裡爬出來 */
  buried = 0
  /** 落後補償 0..1，越高滑得越快、加速條補得越多 */
  catchUp = 0

  private ramp: Ramp | null = null
  private jumpHeld = false
  private jumpBuffer = 0
  private jumpHold = 0
  private coyote = 0
  /** 起跳前就按著的方向鍵不算特技，放開再按才算 */
  private carriedSteer = 0
  private carriedFlip = 0
  private spinHold = 0

  constructor(seed: number, jumpMode: JumpMode = 'charge', goal: number | null = null) {
    this.jumpMode = jumpMode
    this.goal = goal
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
    if (this.goal === null) {
      // 追上之後雪牆再往前衝十幾公尺才停下
      this.avalanche += dt * (this.over
        ? avalancheSpeed(this.distance) * Math.exp(-this.overTime * 2)
        : avalanchePace(this.distance, this.gap))
      if (this.over) {
        this.overTime += dt
        return
      }
      this.avalanche = Math.max(this.avalanche, this.distance - MAX_GAP)
    } else if (this.coasting) {
      this.coast(dt)
      return
    } else if (this.buried > 0) {
      this.dig(dt)
      return
    }
    this.invulnerable = Math.max(0, this.invulnerable - dt)

    if (this.crash > 0) this.stepCrashed(dt)
    else this.stepRiding(dt, input)

    this.collect()
    if (this.goal !== null) {
      if (this.distance >= this.goal) this.finish(this.distance - this.goal)
    } else if (this.gap <= 0) {
      this.over = true
      this.boosting = false
      this.events.push({ type: 'caught' })
    }
  }

  /** 比賽中被雪崩追上：埋住一會兒，而不是結束。 */
  bury() {
    this.halt()
    this.buried = BURIED_TIME
    this.speed = 0
    this.combo = 1
    this.airborne = false
    this.spin = this.flip = this.vy = 0
    this.y = groundHeight(this.x, this.z)
    this.events.push({ type: 'caught' })
  }

  private dig(dt: number) {
    this.buried -= dt
    if (this.buried > 0) return
    this.buried = 0
    // 從安全路線上重新出發，不會一爬出來又撞樹
    this.x = this.course.lane(this.z)
    this.y = groundHeight(this.x, this.z)
    this.heading = this.steer = 0
    this.speed = 12
    this.invulnerable = 2.4
    this.events.push({ type: 'recover' })
  }

  private finish(past: number) {
    // 扣掉衝過頭的那一小段，同一幀抵達也分得出先後
    this.finishTime = this.time - past / Math.max(1, this.speed)
    this.retire()
    this.events.push({ type: 'finish' })
  }

  /** 比賽結束，不管有沒有到終點都慢慢停下。 */
  retire() {
    this.halt()
    this.buried = 0
    this.coasting = true
  }

  private halt() {
    this.boosting = this.braking = false
    this.crash = this.charge = this.jumpBuffer = 0
    this.ramp = null
  }

  /** 過終點後沿著安全路線慢慢停下。 */
  private coast(dt: number) {
    const aim = Math.atan2(this.course.lane(this.z - 8) + this.parkOffset - this.x, 8)
    this.heading = damp(this.heading, clamp(aim, -0.6, 0.6), 4, dt)
    this.steer = damp(this.steer, 0, 4, dt)
    this.speed = damp(this.speed, 0, 0.9, dt)
    this.x += Math.sin(this.heading) * this.speed * dt
    this.z -= Math.cos(this.heading) * this.speed * dt
    const ground = groundHeight(this.x, this.z)
    if (this.airborne) {
      this.vy -= GRAVITY * dt
      this.y += this.vy * dt
      this.spin = settle(this.spin, dt)
      this.flip = settle(this.flip, dt)
      if (this.y > ground) return
      this.airborne = false
      this.vy = this.spin = this.flip = 0
    }
    this.y = ground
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
    if (input.jump && !this.jumpHeld) this.jumpBuffer = JUMP_BUFFER
    else this.jumpBuffer = Math.max(0, this.jumpBuffer - dt)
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
      // instant 跳法在空中也能明顯橫移，轉體時則維持原方向
      if (this.jumpMode === 'charge') this.heading = damp(this.heading, this.steer * 0.45, 2, dt)
      else if (this.spinHold <= SPIN_DELAY) this.heading = damp(this.heading, this.steer * 0.75, 6, dt)
    } else {
      this.heading = damp(this.heading, this.steer * (this.braking ? 1 : 0.82), 5.5, dt)
      const target =
        cruiseSpeed(this.distance) *
        (1 + CATCH_UP_SPEED * this.catchUp) *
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
      const boosted = this.charge > 0
      this.takeOff(groundVy + 13 + this.charge * 3, input)
      if (!boosted) this.coyote = COYOTE_TIME
      this.events.push({ type: 'ramp' })
      return
    }
    this.y = ground + lift
    if (this.jumpMode === 'instant') {
      // 在跳台上按下不會提早離開，而是讓衝出去時跳得更高
      if (!this.ramp) this.charge = 0
      if (this.jumpBuffer <= 0) return
      this.jumpBuffer = 0
      if (this.ramp) {
        this.charge = 1
        return
      }
      this.takeOff(groundVy + JUMP_SPEED, input)
      this.jumpHold = JUMP_HOLD_TIME
      this.events.push({ type: 'jump', power: 0.5 })
    } else if (input.jump) {
      this.charge = Math.min(1, this.charge + dt / 0.5)
    } else if (this.jumpHeld && this.charge > 0) {
      const power = this.charge
      this.takeOff(groundVy + lerp(6.8, 11.5, power), input)
      this.events.push({ type: 'jump', power })
    }
  }

  private takeOff(vy: number, input: Input) {
    this.airborne = true
    this.airTime = 0
    this.vy = vy
    this.charge = 0
    this.ramp = null
    this.spin = this.flip = 0
    this.jumpHold = this.coyote = this.spinHold = 0
    this.carriedSteer = Math.sign(input.steer)
    this.carriedFlip = flipDirection(input)
  }

  /** 這一刻方向鍵要求的特技方向；0 代表不轉。 */
  private trickInput(dt: number, input: Input) {
    const steer = Math.abs(input.steer) > 0.5 ? Math.sign(input.steer) : 0
    const flip = flipDirection(input)
    if (this.jumpMode === 'charge') return { spin: steer, flip }
    if (steer !== this.carriedSteer) this.carriedSteer = 0
    if (flip !== this.carriedFlip) this.carriedFlip = 0
    this.spinHold = steer && !this.carriedSteer ? this.spinHold + dt : 0
    return { spin: this.spinHold > SPIN_DELAY ? steer : 0, flip: this.carriedFlip ? 0 : flip }
  }

  private stepAir(dt: number, input: Input, ground: number) {
    this.airTime += dt
    let gravity = GRAVITY
    if (this.jumpMode === 'instant') {
      this.jumpHold = input.jump ? Math.max(0, this.jumpHold - dt) : 0
      if (this.jumpHold > 0) gravity *= JUMP_HOLD_GRAVITY
      this.coyote = Math.max(0, this.coyote - dt)
      if (this.coyote > 0 && this.jumpBuffer > 0) {
        this.vy += 3
        this.coyote = this.jumpBuffer = 0
        this.events.push({ type: 'jump', power: 1 })
      }
    }
    this.vy -= gravity * dt
    this.y += this.vy * dt

    // 按住就轉，放開會自動收到最近的整圈
    const trick = this.trickInput(dt, input)
    this.spin = trick.spin ? this.spin + trick.spin * SPIN_RATE * dt : settle(this.spin, dt)
    this.flip = trick.flip ? this.flip + trick.flip * SPIN_RATE * 0.92 * dt : settle(this.flip, dt)

    // 可能落在雪地，也可能落在跳台上
    const ramp = this.rampBelow()
    const surface = ground + (ramp ? ((ramp.z - this.z) / ramp.length) * ramp.height : 0)
    if (this.y <= surface) {
      this.y = surface
      this.ramp = ramp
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

  /** 空中時正下方的跳台；已經低於台面太多代表是從側面經過，不算。 */
  private rampBelow(): Ramp | null {
    for (const c of this.nearby()) {
      for (const r of c.ramps) {
        const t = (r.z - this.z) / r.length
        if (t < 0 || t >= 1 || Math.abs(this.x - r.x) > r.width / 2) continue
        if (this.y > groundHeight(this.x, this.z) + t * r.height - 0.8) return r
      }
    }
    return null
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
    this.charge = this.jumpBuffer = 0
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

  private addBoost(v: number) { this.boost = clamp(this.boost + v * (1 + this.catchUp), 0, 1) }
}
