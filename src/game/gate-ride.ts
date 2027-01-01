import type { BoardId } from './carve'
import { CarveRide, SKID } from './carve-ride'
import { MISS_PENALTY, relative, through, type Spot, type Track } from './gates'
import type { CrashKind, Input, JumpMode } from './skater'
import { clamp, damp, lerp } from './terrain'

/** 倒數幾拍、每拍幾秒；重來時已經認得賽道，就數快一點 */
const BEATS = 3
const BEAT = 1
const QUICK_BEAT = 0.5
/** 從開始倒數到出發幾秒，重來時不算 */
export const COUNT_IN = BEATS * BEAT
/** 從起跑門推出去的速度 */
const KICK = 7
/** 離滑道這麼遠就提示可以重新出發 */
const FAR = 25
/** 過終點後甩尾煞停：雪板橫過來多少（弧度）、每秒至少減多少速度、最多花幾秒 */
const ACROSS = 1.25
const STOP = 11
const STOP_WITHIN = 1.6
/** 過一門的路上打滑超過幾秒，就不算乾淨 */
const SLIPPED = 0.3
/** 打滑時，比 STEADY 慢（公尺／秒）一定站得住；從這裡到 SHAKY，愈快愈站不穩。大約是時速 40 到 55 公里 */
const STEADY = 11
const SHAKY = 15.3
/** 不再打滑以後，幾秒內完全站穩 */
const REGAIN = 0.5
/** 斜著落地時，最多偏離賽道多少（弧度） */
const SIDEWAYS = 1.1
/** 過終點後就不再聽按鍵 */
const HANDS_OFF: Input = { steer: 0, up: false, down: false, jump: false }

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

/**
 * 競速練習的一趟：在起點倒數，照順序穿過旗門，滑過終點線。
 * 滑行和雪場的競速一樣（CarveRide），只是不會自動順著滑道，也不會自動停好。
 */
export class GateRide extends CarveRide {
  readonly track: Track
  /** 還在起點選雪板，go() 之後才開始倒數 */
  waiting = true
  /** 倒數剩幾秒，0 是已經出發 */
  countdown = COUNT_IN
  private tempo = BEAT
  /** 下一門是第幾門，從 0 開始 */
  next = 0
  missed = 0
  /** 過每一門時的時間（含漏門加的秒數），最後一項是終點 */
  readonly splits: number[] = []
  /** 每一門過得怎樣，一門一個字母：c 乾淨、s 打滑、m 漏門 */
  marks = ''
  /** 打滑太久，滑倒幾次 */
  falls = 0
  /** 過上一門時總共打滑了幾秒 */
  private slipped = 0
  /** 過終點後每秒減多少速度；正的是往右甩尾，負的往左 */
  private stopping = STOP

  constructor(track: Track, board: BoardId, jumpMode: JumpMode) {
    super(track.resort, track.start, board, jumpMode, 0)
    this.track = track
    this.speed = 0
  }

  /** 比賽的賽道壓過雪，官方平常不壓雪的那幾條也是。 */
  protected get ungroomed() { return false }

  /** 開始倒數。quick 是重來一次，數得比較快。 */
  go(quick = false) {
    this.tempo = quick ? QUICK_BEAT : BEAT
    this.countdown = BEATS * this.tempo
    this.waiting = false
    this.events.push({ type: 'count', left: BEATS })
  }
  /** 畫面停住了 seconds 秒，但是對戰的時間照走：人留在原地，先扣掉倒數，再算進成績。 */
  fallBehind(seconds: number) {
    if (this.waiting || this.finished) return
    const counted = Math.min(this.countdown, seconds)
    if (counted) this.countIn(counted)
    this.time += seconds - counted
  }
  /** 倒數還剩幾拍，0 是已經出發。 */
  get beats() { return Math.ceil(this.countdown / this.tempo) }
  /** 正在計時。 */
  get racing() { return !this.waiting && this.countdown <= 0 && !this.finished }
  /** 成績：花的時間加上漏門的罰時。 */
  get total() { return (this.finishTime ?? this.time) + this.missed * MISS_PENALTY }

  protected step(dt: number, input: Input) {
    if (this.waiting || this.countdown > 0) {
      // 出發前就按著的跳躍鍵不算
      this.jumpHeld = input.jump
      if (!this.waiting) this.countIn(dt)
      return
    }
    const { x, z, time } = this
    if (!this.finished) this.time += dt
    this.invulnerable = Math.max(0, this.invulnerable - dt)
    if (this.crash > 0) this.stepCrashed(dt)
    else this.stepRiding(dt, input)
    if (this.finished) return
    this.log.update(this)
    this.pass({ x, z }, time, dt)
  }

  private countIn(dt: number) {
    const before = this.beats
    this.countdown = Math.max(0, this.countdown - dt)
    if (this.beats === before) return
    this.events.push({ type: 'count', left: this.beats })
    if (!this.beats) this.speed = KICK
  }

  /** 這一步有沒有越過下一門或終點線。from 和 time 是這一步之前的位置與時間。 */
  private pass(from: Spot, time: number, dt: number) {
    const { gates, finish } = this.track
    for (;;) {
      const gate = this.next < gates.length ? gates[this.next] : null, line = gate ?? finish
      const now = relative(line, this)
      if (now.beyond < 0) return
      // 算出越過那條線的瞬間，成績才準到百分之一秒
      const was = relative(line, from), part = was.beyond < 0 ? was.beyond / (was.beyond - now.beyond) : 0
      const at = time + dt * part
      if (!gate) {
        this.finishTime = at
        this.splits.push(this.total)
        // 單板用後刃停，身體剛好面向山下
        this.stopping = Math.max(STOP, this.speed / STOP_WITHIN) * (-this.toe || (this.edge < 0 ? -1 : 1))
        this.charge = 0
        this.invulnerable = Infinity
        this.hint = null
        this.events.push({ type: 'finish' })
        return
      }
      const aside = lerp(was.aside, now.aside, part), missed = !through(aside)
      if (missed) this.missed++
      this.marks += missed ? 'm' : this.skidded - this.slipped > SLIPPED ? 's' : 'c'
      this.slipped = this.skidded
      this.splits.push(at + this.missed * MISS_PENALTY)
      this.events.push({ type: 'gate', index: this.next++, aside, missed })
    }
  }

  protected stepRiding(dt: number, input: Input) {
    if (!this.finished) {
      this.stepCarving(dt, input)
      if (this.wobble >= 1 && this.crash <= 0) this.doCrash('slip')
    } else if (this.speed) this.stepCarving(dt, HANDS_OFF)
  }
  protected choose() { return this.track.run }
  protected slide(dt: number, input: Input) {
    if (this.finished) this.pullUp(dt)
    else {
      super.slide(dt, input)
      this.balance(dt, !!input.steer && !input.down)
    }
  }
  /** 高速時一直打滑，身體會愈來愈晃，最後摔倒；放開就站得回來。forcing 是還按著左右；按著煞車是故意橫過來的，不算。 */
  private balance(dt: number, forcing: boolean) {
    const sliding = forcing && Math.abs(this.slip) > SKID
    this.wobble = clamp(this.wobble + (sliding ? clamp((this.speed - STEADY) / (SHAKY - STEADY), 0, 1) / this.board.forgive : -1 / REGAIN) * dt, 0, 1)
  }
  protected doCrash(kind: CrashKind) {
    super.doCrash(kind)
    if (kind === 'slip') this.falls++
  }
  /** 比賽不踏步，慢下來就是慢了。 */
  protected push() {}

  /** 斜著落地會往旁邊滑出去，但不會轉到往山上，不然比賽時很難再回來。過終點時人照原本的方向滑，只把板子轉正。 */
  protected straighten(dt: number) {
    if (!this.slant) return
    const { heading } = this, off = (h: number) => Math.abs(wrap(h - course)), course = this.finished ? 0 : this.homeward().heading
    super.straighten(dt)
    if (this.finished || (off(this.heading) > SIDEWAYS && off(this.heading) > off(heading))) this.heading = heading
  }

  /** 雪板橫過來刮雪，人照原本的方向滑到停。 */
  private pullUp(dt: number) {
    const side = Math.sign(this.stopping)
    this.slip = damp(this.slip, side * ACROSS, 7, dt)
    this.edge = damp(this.edge, side * 0.6, 7, dt)
    this.tuck = damp(this.tuck, 0, 7, dt)
    this.sweep = damp(this.sweep, 0, 7, dt)
    this.scrub = Math.abs(this.stopping * Math.sin(this.slip))
    this.speed = Math.max(0, this.speed - this.scrub * dt)
    this.load = this.wobble = 0
    this.bite = this.speed ? this.stopping : 0
    if (!this.speed) this.scrub = 0
    this.x += Math.sin(this.heading) * this.speed * dt
    this.z -= Math.cos(this.heading) * this.speed * dt
  }

  /** 滑道上往前一段的方向；速度愈快看得愈遠。 */
  private homeward() {
    const { run } = this.track
    const along = this.resort.near(this.x, this.z).find((n) => n.run === run)?.along ?? this.safe.along
    const p = this.resort.pointOn(run, along + 10 + this.speed * 0.7), dx = p.x - this.x, dz = p.z - this.z
    return { heading: Math.atan2(dx, -dz), far: Math.hypot(dx, dz) }
  }

  /** 沒按左右、又快滑出滑道時輕輕帶回來；在滑道中間完全不干涉，旗門要自己過。 */
  protected homing() {
    const help = this.straying
    if (!help) return 0
    const { heading, far } = this.homeward()
    return clamp(this.towards(heading, Math.max(6, far)), -0.8, 0.8) * help
  }

  /** 每次更新檢查一次：有沒有滑出賽道或卡住。 */
  protected keepTrack(dt: number) {
    if (!this.racing) return
    const { run } = this.track, here = this.resort.near(this.x, this.z).find((n) => n.run === run)
    if (here && this.clearance <= 0) this.safe = { run, along: here.along }
    this.slow = this.speed < 2.2 && this.crash <= 0 && !this.braking && !this.airborne ? this.slow + dt : 0
    this.hint = this.slow > 1.6 ? 'stuck' : this.clearance > FAR ? 'far' : null
    if (!here || this.resort.outside(this.x, this.z) > -25) this.returnToRun(true)
  }

  protected stepCrashed(dt: number) {
    super.stepCrashed(dt)
    // 爬起來時面向賽道前方，不會跟到旁邊的滑道去
    if (this.crash <= 0) this.heading = this.homeward().heading
  }
}
