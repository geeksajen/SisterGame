import { CHUNK, Course, GATE_RADIUS, type Obstacle, type Ramp } from './course'
import { ROAD } from './flow'
import { GRAVITY, Skater, type Input, type JumpMode } from './skater'
import { clamp, crossSlope, damp, groundHeight, lerp, TRACK_HALF_WIDTH, trackCenter } from './terrain'

/**
 * 雪崩山路的規則，完全不碰畫面，所以可以直接在 Node 裡測試。
 * 前進方向為 -z；跳躍與特技在 skater.ts。
 */

const CRASH_TIME = 1.2
export const START_GAP = 48
export const MAX_GAP = 95
/** 比賽中被雪崩埋住的時間；加上重新起步，總共大約損失 3 秒 */
const BURIED_TIME = 2.2
/** 比賽中落後很多時，滑行最多快多少 */
const CATCH_UP_SPEED = 0.12
const MAX_COMBO = 9
/** 斜著落地時，最多偏離正下方多少（弧度） */
const SIDEWAYS = 1.1
/** 衝出跳台後多久內按下仍有加成 */
const COYOTE_TIME = 0.1

/** 直滑時的巡航速度，越遠越快。 */
export const cruiseSpeed = (distance: number) => lerp(20, 33, clamp(distance / 5000, 0, 1))
/** 雪崩比直滑慢：剛出發時寬容，三公里後幾乎跟得上直滑，摔倒就會被追近。 */
export const avalancheSpeed = (distance: number) =>
  cruiseSpeed(distance) * lerp(0.76, 0.93, clamp(distance / 3000, 0, 1))

/** 雪崩這一刻的速度；貼近時稍微放慢，讓玩家有機會驚險逃脫。 */
export const avalanchePace = (distance: number, gap: number) =>
  avalancheSpeed(distance) * lerp(0.86, 1, clamp(gap / 25, 0, 1))

export class Sim extends Skater {
  readonly course: Course

  avalanche = -START_GAP
  over = false
  overTime = 0

  coins = 0
  combo = 1
  bestCombo = 1
  deliveries = 0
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

  constructor(seed: number, jumpMode: JumpMode = 'charge', goal: number | null = null) {
    super(jumpMode)
    this.goal = goal
    this.course = new Course(seed)
    this.x = this.course.lane(0)
    this.y = groundHeight(this.x, 0)
  }

  get distance() { return -this.z }
  /** 滑出壓過的賽道多遠（公尺）；在賽道上是 0 */
  get deep() { return Math.max(0, Math.abs(this.x - trackCenter(this.z)) - TRACK_HALF_WIDTH) }
  get gap() { return this.distance - this.avalanche }
  get score() { return Math.floor(this.distance) + this.bonus }

  protected step(dt: number, input: Input) {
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
    this.faceForward()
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
    this.unsettle()
    this.boosting = this.braking = false
    this.crash = this.charge = this.jumpBuffer = this.slant = 0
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
    if (this.airborne && !this.fall(dt, ground)) return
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
      this.spin = this.flip = this.heading = this.steer = this.charge = this.slant = 0
      this.faceForward()
      this.speed = 9
      this.invulnerable = 1.8
      this.events.push({ type: 'recover' })
    }
  }

  private stepRiding(dt: number, input: Input) {
    this.readControls(dt, input)
    const { deep } = this

    if (this.airborne) {
      // 空中也能橫移，instant 跳法更明顯；轉體時則維持原方向
      const [drift, quick] = this.jumpMode === 'charge' ? [0.45, 2] : [0.75, 6]
      if (!this.spinning) this.heading = damp(this.heading, this.steer * drift, quick, dt)
    } else {
      const before = this.heading
      this.heading = damp(before, this.steer * (this.braking ? 1.1 : 0.92), 7, dt)
      this.straighten(dt)
      // 斜著落地會往旁邊滑出去，但不會倒回山上
      this.heading = clamp(this.heading, -SIDEWAYS, SIDEWAYS)
      this.turning = damp(this.turning, (this.heading - before) / dt, 10, dt)
      const target =
        cruiseSpeed(this.distance) *
        (1 + CATCH_UP_SPEED * this.catchUp) *
        (1 - 0.13 * Math.min(1, (this.heading / 0.92) ** 2)) *
        (this.braking ? 0.3 : 1) *
        (this.boosting ? 1.45 : 1) *
        (1 - 0.5 * clamp(deep / 6, 0, 1))
      this.speed = damp(this.speed, target, target > this.speed ? (this.boosting ? 3 : 1.1) : this.braking ? 2.2 : 1.7, dt)
      this.stream(dt, input, this.heading - before, deep < 1 && !this.ramp)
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
    if (this.ramp && this.jumpMode === 'instant') {
      // 在跳台上按下不會提早離開，而是讓衝出去時跳得更高
      if (this.jumpBuffer <= 0) return
      this.jumpBuffer = 0
      this.charge = 1
      return
    }
    this.tryJump(dt, input, groundVy)
  }

  protected takeOff(vy: number, input: Input) {
    super.takeOff(vy, input)
    this.ramp = null
  }

  private stepAir(dt: number, input: Input, ground: number) {
    this.fly(dt, input)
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
    const { slant, clumsy, impact, spins, turned, grabbed, flips, name } = this.touchDown()
    if (clumsy) {
      this.doCrash('landing')
      return
    }
    this.slant = slant
    this.events.push({ type: 'land', impact })
    const { x, z, heading } = this
    this.settle(slant, (groundHeight(x, z) - groundHeight(x + Math.sin(heading) * 5, z - Math.cos(heading) * 5)) / 5, !!name)
    if (!name) return
    // 不到半圈也有分數，以 5 分為單位
    const points = Math.round(((turned * 150 + (grabbed ? 50 : 0) + flips * 200) * (turned && flips ? 2 : 1)) / 5) * 5 * this.combo
    this.tricks += spins + flips
    this.bonus += points
    this.addBoost(0.28 * (turned + flips) + (grabbed ? 0.05 : 0))
    this.events.push({ type: 'trick', name, points })
  }

  /** 照現在的速度飛下去，還有幾秒碰到雪面或跳台。 */
  protected get airLeft() {
    const sin = Math.sin(this.heading) * this.speed, cos = Math.cos(this.heading) * this.speed
    for (let t = 0.05; t < 3; t += 0.05) {
      const x = this.x + sin * t, z = this.z - cos * t, y = this.y + this.vy * t - (GRAVITY * t * t) / 2
      if (y <= groundHeight(x, z) + this.rampRise(x, y, z)) return t
    }
    return 3
  }
  /** 這個位置的跳台比雪面高多少；沒有跳台，或已經比台面低太多，就是 0。 */
  private rampRise(x: number, y: number, z: number) {
    const r = this.rampBelow(x, y, z)
    return r ? ((r.z - z) / r.length) * r.height : 0
  }

  /** 空中時正下方的跳台；已經低於台面太多代表是從側面經過，不算。 */
  private rampBelow(x = this.x, y = this.y, z = this.z): Ramp | null {
    for (const c of this.nearby()) {
      for (const r of c.ramps) {
        const t = (r.z - z) / r.length
        if (t < 0 || t >= 1 || Math.abs(x - r.x) > r.width / 2) continue
        if (y > groundHeight(x, z) + t * r.height - 0.8) return r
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
    this.unsettle()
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

  get arrived() { return this.coasting || this.over }
  protected get tuning() { return ROAD }
  /** 山路本來就快，遠一點的地方也還推得動。 */
  protected get headroom() { return clamp((52 - this.speed) / 16, 0, 1) }

  protected addBoost(v: number) { super.addBoost(v * (1 + this.catchUp)) }
}
