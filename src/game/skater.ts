import type { Blow } from './knock'
import type { Gate, Obstacle } from './course'
import type { GroupKind } from './crowd'
import { EASY, Flow, judge, LANDING, LIVELY, type FlowTuning, type Verdict } from './flow'
import type { Run } from './resort'
import type { Leap } from './ride-log'
import { FLAIR, NOTCH, PAUSES, STEADY, swivel, whirl, type Flair, type Swivel, type Whirl } from './aerial'
import { clamp, damp, lerp } from './terrain'
import type { Species } from './wildlife'
import { say } from '../text'

/**
 * 所有模式共用的滑雪動作：轉彎的輕重、起跳、空中動作、落地。
 * 距離單位是公尺、時間是秒；heading 0 朝 -z，正值往 +x 轉。
 */

export interface Input {
  /** -1 左 .. 1 右 */
  steer: number
  /** 上：地面加速／空中前空翻 */
  up: boolean
  /** 下：地面煞車／空中後空翻 */
  down: boolean
  jump: boolean
  /** 單手滑時手指的左右位置（像素）；id 每次重新按下都不同。沒按著或用其他方式操作時沒有 */
  slide?: { x: number; id: number } | null
}

/**
 * instant：按下就跳，按住跳更高。
 * charge：按住蓄力，放開才跳。
 * 空中的動作兩種都一樣（aerial.ts）。
 */
export type JumpMode = 'instant' | 'charge'

/** 單板哪隻腳在前：regular 是左腳，身體朝右；goofy 是右腳，身體朝左。 */
export type Stance = 'regular' | 'goofy'
const other = (stance: Stance): Stance => (stance === 'regular' ? 'goofy' : 'regular')

export type CrashKind = Obstacle['kind'] | 'landing' | 'tower' | 'building' | 'person' | 'slip'

export type SimEvent =
  | { type: 'coin'; x: number; y: number; z: number }
  | { type: 'deliver'; gate: Gate; points: number; combo: number }
  | { type: 'miss' }
  | { type: 'jump'; power: number }
  | { type: 'ramp' }
  /** PARK 裡滑上箱子或鐵桿 */
  | { type: 'grind'; kind: 'box' | 'rail' }
  /** 玩完一整條 PARK；count 是玩了幾個道具 */
  | { type: 'park'; name: string; count: number }
  | { type: 'land'; impact: number }
  | { type: 'trick'; name: string; points: number }
  | { type: 'near'; points: number }
  /** 貼著一棵樹滑過；side 是樹在哪一邊（1 右、-1 左），brush 是擦到樹枝，在樹林區裡不會摔 */
  | { type: 'tree'; x: number; z: number; scale: number; tall: number; side: number; brush: boolean }
  /** 在樹林區裡從兩棵樹中間穿過去；streak 是連續第幾道，neat 是正好在中間 */
  | { type: 'gap'; streak: number; neat: boolean }
  /** tree 是雪場裡撞到的那棵樹：side 是樹在哪一邊，hard 是撞得坐進雪裡 */
  | { type: 'crash'; kind: CrashKind; blow?: Blow; tree?: { x: number; z: number; scale: number; tall: number; side: number; hard: boolean } }
  | { type: 'recover' }
  | { type: 'boost' }
  | { type: 'caught' }
  | { type: 'finish' }
  /** 跳起來又站穩了 */
  | { type: 'leap'; leap: Leap }
  /** 滑進另一條滑道 */
  | { type: 'run'; run: Run }
  /** 穿過整片樹林區滑出來；clean 代表一次都沒摔，best 是最多連續穿過幾道縫 */
  | { type: 'grove'; name: string; clean: boolean; best: number }
  /** 在樹林裡找到了小發現；id 是護照上的 */
  | { type: 'found'; id: string; name: string }
  /** 在饅頭道上跟著節奏換了邊；streak 是連續第幾顆 */
  | { type: 'mogul'; streak: number }
  /** 換邊換得漂亮，往前彈出去；streak 是連續第幾次，good 是多好 0..1 */
  | { type: 'flow'; streak: number; good: number }
  /** 漂亮落地往前衝，push 是快了多少；或重重落地，heavy 是多重 0..1 */
  | { type: 'settled'; push: number; heavy: number }
  /** 直直衝，被雪包彈起來 */
  | { type: 'jolt' }
  /** 滑完整片雪包；best 是最多連續幾顆 */
  | { type: 'moguls'; best: number }
  /** 從別人旁邊滑過去；streak 是連續第幾次保持距離，太靠近則為 0 */
  | { type: 'pass'; kind: GroupKind; streak: number }
  /** 遇到動物；first 代表這一趟第一次遇到這一種 */
  | { type: 'animal'; kind: Species; count: number; first: boolean }
  /** 被帶回滑道上 */
  | { type: 'return'; lost: boolean }
  /** 競速出發前的倒數；left 是還剩幾拍，0 是出發 */
  | { type: 'count'; left: number }
  /** 競速過了一門；aside 是離這一門中央多遠，missed 代表沒從兩支旗中間過 */
  | { type: 'gate'; index: number; aside: number; missed: boolean }

export const GRAVITY = 22
/** 規則每一步最多前進這麼久，更新率再低也不會穿過障礙物 */
const MAX_STEP = 1 / 90

/** 以下只用於 instant 跳法 */
const JUMP_SPEED = 8.4
/** 按住空白鍵時，上升初期重力變小的時間與比例 */
const JUMP_HOLD_TIME = 0.22
const JUMP_HOLD_GRAVITY = 0.25
/** 落地前多久內按下都算數 */
const JUMP_BUFFER = 0.15

/** 放鬆的滑法轉彎有輕重。shallow 是剛按下去、deepest 是按到底轉多急，deepen 是幾秒到底；bite 壓下去、cross 換邊、release 放開各有多快 */
const WEIGHT = { shallow: 0.42, deepest: 1.15, deepen: 0.9, bite: 9, cross: 9, release: 4.5 }
/** 斜著落地：側滑收得多快、煞車多重，以及方向有幾成轉到板頭那邊 */
const SETTLE = 5
const SCRUB = 2.2
const FOLLOW = 0.8

/** 比這慢，落地就不評（公尺／秒） */
const FALLING = 8
/** 至少飛這麼久，漂亮落地才算一拍（秒） */
const CHAINED = 0.7

/** 轉到一半放開時，收到最近的整圈；unit 是轉多少算站得穩。 */
const settle = (angle: number, dt: number, unit = Math.PI * 2) => damp(angle, Math.round(angle / unit) * unit, 9, dt)

/** 上＝前空翻（-1），下＝後空翻（1），同時按或都沒按為 0。 */
const flipDirection = (input: Input) => (input.up === input.down ? 0 : input.up ? -1 : 1)

export interface Landing {
  /** 落地時板頭偏離前進方向多少（弧度），正的是往右 */
  slant: number
  /** 轉到一半就落地 */
  clumsy: boolean
  impact: number
  /** 轉了幾圈；單板可以是半圈 */
  spins: number
  /** 左右一共轉了幾圈，算到最接近的 45 度 */
  turned: number
  /** 抓了板 */
  grabbed: boolean
  flips: number
  /** 特技名稱，沒做特技時為空字串 */
  name: string
}

export abstract class Skater {
  events: SimEvent[] = []
  jumpMode: JumpMode

  x = 0
  y = 0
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
  time = 0
  tricks = 0
  /** 轉滿一圈又站穩，做過幾次 */
  whirls = 0
  /** 單板現在哪隻腳在前；雙板是 null */
  stance: Stance | null = null
  /** 單板倒著滑：空中轉了半圈，換成不習慣的那隻腳在前 */
  switched = false

  /** 衝出跳台後還有多久可以補按加成 */
  protected coyote = 0
  protected jumpBuffer = 0
  protected jumpHeld = false
  private jumpHold = 0
  /** 起跳前就按著的方向鍵不算特技，放開再按才算 */
  private carriedSteer = 0
  private carriedFlip = 0
  private spinner: Swivel = { at: 0, rate: 0, aim: 0, bound: null }
  /** 手指從哪裡開始滑、那時已經想轉幾度，以及滑到底以後多轉了多少 */
  private grip: { id: number; x: number; from: number; more: number } | null = null
  /** 按鈕按著多久、轉了幾格 */
  private notch = { way: 0, wait: 0, count: 0 }
  /** 在雪面上轉彎的速度（弧度／秒），起跳時會帶到空中 */
  protected turning = 0
  private flipper: Whirl = { at: 0, rate: 0, goal: 0 }
  /** 還差幾度才轉到想要的角度（弧度），上半身會先轉過去 */
  get winding() { return this.spinner.bound !== null ? this.spinner.bound - this.spinner.at : this.spinner.aim - this.spinner.at }
  /** 正在抓板；抓了多久 */
  grabbing = false
  private grabbed = 0
  private grabLeft = 0

  constructor(jumpMode: JumpMode) { this.jumpMode = jumpMode }

  update(dt: number, input: Input) {
    const steps = Math.max(1, Math.ceil(dt / MAX_STEP))
    for (let i = 0; i < steps; i++) this.step(dt / steps, input)
  }
  protected abstract step(dt: number, input: Input): void

  protected addBoost(v: number) { this.boost = clamp(this.boost + v, 0, 1) }

  /** 跳多高的倍率，競速依雪板決定。 */
  protected get pop() { return 1 }

  /** 換另一隻腳在前。 */
  private turnRound() {
    this.stance = this.stance && other(this.stance)
    this.switched = !this.switched
  }
  /** 習慣哪隻腳在前；雙板是 null。 */
  get natural() { return this.switched && this.stance ? other(this.stance) : this.stance }
  /** 單板的前刃（腳尖）在哪一邊：1 右（左腳在前）、-1 左；雙板是 0。 */
  get toe() { return this.stance ? (this.stance === 'regular' ? 1 : -1) : 0 }
  /** 重新站好，習慣的那隻腳在前。 */
  protected faceForward() { if (this.switched) this.turnRound() }
  /** 轉多少算站得穩：雙板要整圈，單板頭尾都能往前滑，半圈就可以。 */
  private get unit() { return this.stance ? Math.PI : Math.PI * 2 }

  /** 正在空中轉的時候，不該同時改變前進方向。 */
  protected get spinning() { return Math.abs(this.spinner.aim) > 0.25 || Math.abs(this.spinner.at) > 0.25 || this.flipper.goal !== this.flipper.at }

  /** 空中動作的手感（aerial.ts）；null 是這一跳不做動作。 */
  protected get flair(): Flair | null { return FLAIR }
  /** 還有幾秒會碰到雪面。 */
  protected get airLeft() { return Infinity }

  /** 轉彎有沒有輕重；競速的刃自己有深淺，所以沒有。 */
  protected get weighted() { return true }
  /** 這個方向按住多久了 */
  private pressed = 0
  /** 按左右時轉多深。剛按下去轉得淺，按愈久壓得愈深；放開後慢慢回正。空中照原本的。 */
  private lean(dt: number, input: Input) {
    const { steer } = this, { shallow, deepest, deepen, bite, cross, release } = WEIGHT
    if (!this.weighted || this.airborne) {
      this.pressed = 0
      return damp(steer, input.steer, 10, dt)
    }
    if (!input.steer || input.steer * steer < -0.05) this.pressed = 0
    else this.pressed += dt
    if (!input.steer) return damp(steer, 0, release, dt)
    const t = clamp(this.pressed / deepen, 0, 1), deep = lerp(shallow, deepest, t * t * (3 - 2 * t))
    // 換邊時先快快回正，再從淺的開始壓；剛彈出去時，下一邊壓得比較俐落
    return damp(steer, input.steer * deep, (input.steer * steer < 0 ? cross : bite) * (this.flow.snap > 0 ? 1.5 : 1), dt)
  }

  /** 轉彎節奏，以及連續幾次漂亮的換邊和落地 */
  readonly flow = new Flow()
  protected get tuning(): FlowTuning { return EASY }
  /** 正在打滑，這個彎就不乾淨；放鬆的滑法不會打滑。 */
  protected get slipping() { return false }
  /** 還能再快多少 0..1：已經很快就推得少一點。 */
  protected get headroom() { return clamp((38 - this.speed) / 14, 0, 1) }
  /** 現在換邊有多好 0..1，給聲音用。 */
  get ripe() { return this.airborne || this.crash > 0 ? 0 : this.flow.quality(this.tuning) }
  /** 這一趟滑完了，節奏停下來不算斷掉。 */
  get arrived() { return false }
  /** 剛才落地怎麼樣，以及畫面上還要寫多久（秒） */
  private verdict: Verdict = 'plain'
  private said = 0
  /** 剛才落地怎麼樣；沒什麼好說的時候是 null。 */
  get remark() { return this.said > 0 && this.crash <= 0 ? this.verdict : null }
  /** 重重落地後還要頓多久（秒） */
  private stalled = 0

  /** 在雪面上每一步呼叫一次。turned 是這一步轉了多少，live 是這裡算不算節奏。 */
  protected stream(dt: number, input: Input, turned: number, live: boolean) {
    this.said = Math.max(0, this.said - dt)
    if (this.stalled > 0) {
      this.stalled -= dt
      // 膝蓋壓到底的那一下，雪板吃進雪裡
      this.speed *= Math.exp(-0.35 * dt)
    }
    const { push, hit } = this.flow.step(dt, input.steer, turned, this.slipping, live && this.speed > LIVELY && !this.braking, this.tuning)
    this.speed += push * this.headroom
    if (hit) this.events.push({ type: 'flow', streak: this.flow.streak, good: hit })
  }
  /** 落得漂亮就往前衝，歪了或落在平地就重重頓一下。grade 是腳下往下多陡，trick 是有沒有做動作。 */
  protected settle(slant: number, grade: number, trick: boolean) {
    if (this.speed < FALLING) return
    const { flow } = this, { verdict, push, heavy } = judge(slant, grade, this.airTime, trick)
    if (verdict === 'plain') {
      flow.touch()
      return
    }
    if (verdict === 'sweet') {
      const chained = this.airTime >= CHAINED, times = chained ? flow.land(trick, this.tuning) : 1
      this.speed += push * times * this.headroom
      // 連起來時畫面上有連續次數，小小一跳也不說話
      if (push > 0.9 && !(chained && flow.streak > 1)) this.say(verdict)
    } else {
      this.unsettle()
      this.speed *= lerp(1, LANDING.keep, heavy)
      this.stalled = LANDING.stall * heavy
      this.say(verdict)
    }
    this.events.push({ type: 'settled', push, heavy })
  }
  private say(verdict: Verdict) {
    this.verdict = verdict
    this.said = 1
  }
  /** 摔倒或換了地方：節奏重新算。 */
  protected unsettle() {
    this.flow.drop()
    this.stalled = this.said = 0
  }

  /** 斜著落地：板頭偏離前進方向多少（弧度）。雪板一邊側滑一邊咬住，人就往板頭的方向滑出去 */
  slant = 0
  /** 落地後把側滑收掉：偏愈多煞得愈多，方向大部分轉過去。 */
  protected straighten(dt: number) {
    if (!this.slant) return
    const bite = this.slant * (1 - Math.exp(-SETTLE * dt))
    this.speed *= Math.exp(-SCRUB * Math.sin(this.slant) ** 2 * dt)
    this.heading += bite * FOLLOW
    this.slant = Math.abs(this.slant - bite) < 0.01 ? 0 : this.slant - bite
  }

  /** 處理加速、煞車與跳躍鍵的狀態，每一步先呼叫。 */
  protected readControls(dt: number, input: Input) {
    if (input.jump && !this.jumpHeld) this.jumpBuffer = JUMP_BUFFER
    else this.jumpBuffer = Math.max(0, this.jumpBuffer - dt)
    this.steer = this.lean(dt, input)
    this.braking = !this.airborne && input.down
    const wasBoosting = this.boosting
    this.boosting = !this.airborne && input.up && this.boost > (wasBoosting ? 0 : 0.08)
    if (this.boosting) {
      this.boost = Math.max(0, this.boost - dt * 0.42)
      if (!wasBoosting) this.events.push({ type: 'boost' })
    }
  }

  /** 在雪面上依跳法決定要不要起跳。groundVy 是雪面本身的垂直速度。 */
  protected tryJump(dt: number, input: Input, groundVy: number) {
    if (this.jumpMode === 'instant') {
      this.charge = 0
      if (this.jumpBuffer <= 0) return
      this.jumpBuffer = 0
      this.takeOff(groundVy + JUMP_SPEED * this.pop, input)
      this.jumpHold = JUMP_HOLD_TIME
      this.events.push({ type: 'jump', power: 0.5 })
    } else if (input.jump) {
      this.charge = Math.min(1, this.charge + dt / 0.5)
    } else if (this.jumpHeld && this.charge > 0) {
      const power = this.charge
      this.takeOff(groundVy + lerp(6.8, 11.5, power) * this.pop, input)
      this.events.push({ type: 'jump', power })
    }
  }

  protected takeOff(vy: number, input: Input) {
    this.airborne = true
    this.airTime = 0
    this.vy = vy
    this.charge = 0
    this.spin = this.flip = 0
    this.jumpHold = this.coyote = this.slant = 0
    this.carriedSteer = Math.sign(input.steer)
    this.carriedFlip = flipDirection(input)
    // 起跳前正在轉彎，身體會順著多轉一點點
    this.spinner = { at: 0, rate: clamp(this.turning * 0.5, -1.2, 1.2), aim: clamp(this.turning * 0.1, -0.18, 0.18), bound: null }
    this.grip = null
    this.notch = { way: 0, wait: 0, count: 0 }
    this.flipper = { at: 0, rate: 0, goal: 0 }
    this.grabbing = false
    this.grabbed = this.grabLeft = 0
  }

  /** 從箱子或鐵桿上下來時，板子是斜的，接著轉回來。 */
  protected unwind(angle: number) {
    this.spinner = { at: angle, rate: 0, aim: 0, bound: null }
    this.spin = angle
  }
  /** 剛過邊緣才按跳，還能多彈多快。 */
  protected get late() { return 3 }
  /** 重力剩幾成：從跳台飛起來時，最高點會飄一下。 */
  protected get hang() { return 1 }

  /** 在空中前進一步：重力與特技。落地由各模式自己判斷。 */
  protected fly(dt: number, input: Input) {
    this.airTime += dt
    let gravity = GRAVITY
    if (this.jumpMode === 'instant') {
      this.jumpHold = input.jump ? Math.max(0, this.jumpHold - dt) : 0
      if (this.jumpHold > 0) gravity *= JUMP_HOLD_GRAVITY
      this.coyote = Math.max(0, this.coyote - dt)
      if (this.coyote > 0 && this.jumpBuffer > 0) {
        this.vy += this.late
        this.coyote = this.jumpBuffer = 0
        this.events.push({ type: 'jump', power: 1 })
      }
    }
    this.vy -= gravity * this.hang * dt
    this.y += this.vy * dt

    if (this.flair) this.perform(dt, input, this.flair)
  }

  /** 想轉到幾度：手指滑多遠就轉多少；按鈕和鍵盤一次 45 度，按著會一格一格往上加。 */
  private point(dt: number, input: Input, steer: number, { reach, far, whirl: quick }: Flair) {
    const s = this.spinner, { slide } = input
    if (slide) {
      if (this.grip?.id !== slide.id) this.grip = { id: slide.id, x: slide.x, from: s.aim, more: 0 }
      const { grip } = this, off = slide.x - grip.x, way = Math.sign(off)
      if (Math.abs(off) > far) grip.more += way * quick * dt
      else {
        grip.from += grip.more
        grip.more = 0
      }
      const near = Math.max(0, Math.min(Math.abs(off), far) - STEADY)
      // 前 90 度慢慢加，好抓準；再過去加得快，拇指才搆得到 180 度
      const turn = near / reach
      if (near || grip.more) s.aim = grip.from + grip.more + way * (turn > 1 ? 1 + (turn - 1) * 2.4 : turn) * (Math.PI / 2)
      return
    }
    this.grip = null
    const { notch } = this
    if (steer !== notch.way) this.notch = { way: steer, wait: 0, count: 0 }
    if (!steer) return
    this.notch.wait -= dt
    if (this.notch.wait > 0) return
    this.notch.wait = PAUSES[Math.min(this.notch.count++, PAUSES.length - 1)]
    s.aim = (Math.round(s.aim / NOTCH) + steer) * NOTCH
  }

  /** 空中動作：左右轉到想要的角度就停住。空翻滯空不夠轉完就不開始，所以不會轉到一半摔下來。 */
  private perform(dt: number, input: Input, flair: Flair) {
    const steer = Math.abs(input.steer) > 0.5 ? Math.sign(input.steer) : 0, tumble = flipDirection(input)
    // 起跳前就按著的不算，放開再按才算
    if (steer !== this.carriedSteer) this.carriedSteer = 0
    if (tumble !== this.carriedFlip) this.carriedFlip = 0
    const left = this.airLeft, { flip, hurry } = flair
    this.point(dt, input, this.carriedSteer ? 0 : steer, flair)
    const { aim } = this.spinner
    this.spinner = swivel(this.spinner, !this.stance, this.grabbing, flair, left, dt)
    // 雙板轉完整圈後，手指從現在的位置重新算
    if (this.grip) this.grip.from += this.spinner.aim - aim
    this.flipper = whirl(this.flipper, this.carriedFlip ? 0 : tumble, Math.PI * 2, flip, hurry, left, dt)
    this.spin = this.spinner.at
    this.flip = this.flipper.at
    // 在空中再按一次跳就抓板；點一下也會抓一小段時間，手機才按得出來
    if (input.jump && !this.jumpHeld && this.airTime > 0.1 && left > 0.2) this.grabLeft = 0.4
    this.grabLeft = Math.max(input.jump && this.grabLeft > 0 ? 0.05 : 0, this.grabLeft - dt)
    this.grabbing = this.grabLeft > 0 && left > 0.12
    if (this.grabbing) this.grabbed += dt
  }

  /** 沒有操作時，單純落下並收回轉體。回傳是否碰到雪面。 */
  protected fall(dt: number, ground: number) {
    this.vy -= GRAVITY * dt
    this.y += this.vy * dt
    this.spin = settle(this.spin, dt, this.unit)
    this.flip = settle(this.flip, dt)
    if (this.y > ground) return false
    this.airborne = false
    if (this.halves % 2) this.turnRound()
    this.vy = this.spin = this.flip = 0
    return true
  }

  /** 已經轉了幾個半圈；雙板一定是偶數。 */
  private get halves() { return Math.abs(Math.round(this.spin / this.unit)) * (this.stance ? 1 : 2) }

  /** 碰到雪面，結束騰空並評斷這次特技。 */
  protected touchDown(): Landing {
    const off = (a: number, unit = Math.PI * 2) => Math.abs(a - Math.round(a / unit) * unit)
    const { halves } = this, spins = halves / 2
    const flips = Math.abs(Math.round(this.flip / (Math.PI * 2)))
    const names = []
    if (flips) names.push(this.flip < 0 ? (flips > 1 ? say.tricks.doubleFront : say.tricks.front) : flips > 1 ? say.tricks.doubleBack : say.tricks.back)
    // 什麼角度都可以落地，說最接近的 45 度
    const slant = this.spin - Math.round(this.spin / this.unit) * this.unit
    const turned = Math.round(Math.abs(this.spin) / (Math.PI / 4)) / 8, grabbed = this.grabbed > 0.2
    if (turned) names.push(say.tricks.spin(turned * 360))
    if (grabbed) names.push(say.tricks.grab)
    this.grabbing = false
    this.grabbed = this.grabLeft = 0
    // 整塊板橫著都站得住，再倒過去、或空翻到一半才算摔
    const clumsy = off(this.spin, this.unit) > 1.8 || off(this.flip) > 1.35
    if (halves % 2 && !clumsy) this.turnRound()
    if (spins >= 1 && !clumsy) this.whirls++
    this.airborne = false
    this.vy = 0
    this.spin = this.flip = 0
    return { slant, clumsy, impact: clamp(this.airTime / 1.4, 0.15, 1), spins, turned, grabbed, flips, name: names.join('＋') }
  }
}
