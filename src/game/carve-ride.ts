import { BROADSIDE, findBoard, glide, sharpest, soar, type Board, type BoardId, type Glide } from './carve'
import { RACE, SNAPPY } from './flow'
import { FreeRide } from './freeride'
import type { Nearby, Resort, Run, Start } from './resort'
import type { CrashKind, Input, JumpMode, Stance } from './skater'
import { clamp, damp } from './terrain'

/** 側滑超過這個角度（弧度）就算打滑 */
export const SKID = 0.1
/** wobble 到這個程度，抓地力表就催玩家放開 */
export const ALARM = 0.35
/** 刃至少壓這麼深才算在刻滑 */
const EDGED = 0.15
/** 離滑道邊緣剩這麼多就開始幫忙，再滑這麼遠幫到最多 */
const HELP_FROM = 3
const HELP_SPAN = 4
/** 放開左右鍵這麼久以後才開始順著滑道，再過多久帶到最多；連續換邊時才不會被干涉 */
const LET_GO = 0.35
const TAKE_OVER = 0.8
/** 自動帶方向時最多壓多深；彎太急、這樣還不夠時，每秒減多少速度 */
const GENTLE = 0.9
const EASE_OFF = 12
/** 鬆雪滑道的雪，是滑道外最深的雪的幾成 */
const FLUFFY = 0.4
/** 樹林裡的雪也沒壓過，完全浮得起來的雪板快幾成 */
const FLOATS = 0.15
/** 平地和緩上坡可以踏步前進，至少這麼快；再陡就爬不上去 */
const WALK = 3
const CLIMB = -0.3

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

/**
 * 雪場自由滑的競速：雪場的規則和 FreeRide 一樣，滑行換成 carve.ts 的物理。
 * 沒有加速條，自己跳起來才做特技；按著左右就完全自己控制，放開一陣子才會順著滑道。
 * 競速練習也是以它為基礎（GateRide）。
 */
export class CarveRide extends FreeRide implements Glide {
  board!: Board
  slip = 0
  edge = 0
  tuck = 0
  load = 0
  bite = 0
  scrub = 0
  sweep = 0
  facing = 1
  /** 壓著刃乾淨刻滑，以及打滑，各滑了幾秒 */
  carved = 0
  skidded = 0
  /** 打滑到快站不住的程度 0..1，到 1 就摔倒；只有競速練習會摔，其他玩法一直是 0 */
  wobble = 0
  /** 正跟著的滑道上的位置 */
  private here: Nearby | null = null
  /** 放開左右鍵多久了 */
  private loose = 0
  /** 是自己按跳躍跳起來的，不是被地形彈起來 */
  private leapt = false

  /** lead 是站在起點往前幾公尺。 */
  constructor(resort: Resort, start: Start, board: BoardId, jumpMode: JumpMode, lead?: number) {
    super(resort, start, jumpMode, lead)
    this.equip(board)
    this.boost = 0
  }

  /** 換一塊板。stance 是滑單板時哪隻腳在前，雙板用不到。 */
  equip(board: BoardId, stance: Stance = 'regular') {
    this.board = findBoard(board)
    this.stance = this.board.sport === 'board' ? stance : null
    this.switched = false
  }
  /** 雪板現在朝哪個方向。 */
  get pointing() { return this.heading + this.slip + this.across }
  /** 單板煞車時，板頭再往右偏多少；本來就在側滑的話少橫一點，才不會轉過頭。 */
  get across() { return this.toe ? this.facing * Math.max(0, this.sweep * BROADSIDE - Math.max(0, this.facing * this.slip)) : 0 }
  protected get pop() { return this.board.pop }
  /** 競速借用雪場時，PARK 的道具收起來，整條都是平的。 */
  protected get playground() { return false }
  /** 競速放開左右一定順著滑道。 */
  roams = false
  /** 刃自己有深淺，不用再加輕重。 */
  protected get weighted() { return false }
  protected get tuning() { return RACE }
  protected get slipping() { return Math.abs(this.slip) > SKID }
  /** 自己按跳躍跳起來才做特技，被地形彈起來時方向鍵只是先把刃擺好。 */
  protected get flair() { return this.leapt ? super.flair : null }

  /** 轉彎時有多少是乾淨的刻滑 0..1。 */
  get clean() { return this.carved / Math.max(0.1, this.carved + this.skidded) }

  protected stepRiding(dt: number, input: Input) {
    // 山腳和等車的地方很擠，過了終點線或放手滑向車站時，用放鬆的滑法慢慢停好
    // 髮夾彎和轉進樹林的入口也一樣：放開左右有一陣子了，就慢慢帶過去
    const eased = (this.tight > 0 || this.turningIn) && !input.steer && this.loose > LET_GO
    // 饅頭道和樹林裡要一直換邊，刻滑轉不了這麼急
    if (this.finished || (this.goal && !input.steer) || eased || this.rhythm || this.grove) {
      const loose = this.loose + dt
      this.relax(dt)
      super.stepRiding(dt, input)
      if (eased) this.loose = loose
    } else this.stepCarving(dt, input)
  }

  /** 用刻滑的物理前進一步，再依雪面起伏決定貼著滑、飛出去還是落地。 */
  protected stepCarving(dt: number, input: Input) {
    const { resort, x, z } = this
    this.readControls(dt, input)
    this.clearance = resort.clearance(x, z)
    this.run = this.choose(input)
    const before = resort.slopeHeight(x, z)
    if (this.airborne) soar(this, this.board, dt, this.spinning ? 0 : input.steer)
    else this.slide(dt, input)
    this.travelled += Math.hypot(this.x - x, this.z - z)
    this.contour(dt, input, before)
  }

  /** 現在跟著哪條滑道。 */
  protected choose(input: Input): Run | null {
    this.explore()
    this.here = this.grove ? null : this.follow(!!input.steer)
    this.tight = this.hairpin(this.here)
    return this.here?.run ?? null
  }

  /** 雪板在雪面上前進一步。 */
  protected slide(dt: number, input: Input) {
    const { resort, x, z } = this
    this.loose = input.steer ? 0 : this.loose + dt
    // 剛彈出去時，下一邊壓得比較俐落
    const board = this.flow.snap > 0 ? { ...this.board, quick: this.board.quick * SNAPPY } : this.board
    glide(this, board, dt, input, input.steer ? 0 : this.homing(dt), { ...resort.slopeAt(x, z), deep: Math.max(clamp(this.clearance / 7, 0, 1), FLUFFY * (this.powder?.depth ?? 0)) })
    this.push(dt, input)
    if (Math.abs(this.slip) > SKID) this.skidded += dt
    else if (Math.abs(this.edge) > EDGED) this.carved += dt
  }

  /** 平地上踏步前進，才不會卡在平緩的聯絡道。 */
  protected push(dt: number, input: Input) {
    if (input.down || this.speed >= WALK || this.resort.gradeAlong(this.x, this.z, this.heading) < CLIMB) return
    this.speed = Math.min(WALK, this.speed + 6 * dt)
  }

  /** 快滑出滑道時，要幫忙帶回來多少 0..1；在滑道中間是 0。 */
  protected get straying() { return clamp((this.clearance + HELP_FROM) / HELP_SPAN, 0, 1) }

  /** 沒按左右時想要的刃：放開一陣子就慢慢順著滑道，快滑出去時馬上幫忙。 */
  protected homing(dt: number) {
    const { heading, pull } = this.guide(this.here)
    const help = Math.max(this.straying, clamp((this.loose - LET_GO) / TAKE_OVER, 0, 1)) * Math.min(1, pull / 1.9)
    if (!help) return 0
    const want = this.towards(heading, 16 + this.speed * 0.45)
    this.speed -= EASE_OFF * help * clamp(Math.abs(want) - GENTLE, 0, 1) * dt
    return clamp(want, -GENTLE, GENTLE) * help
  }

  /** 要沿著一條弧線滑到 far 公尺外的那個方向，刃得壓多深；超過 1 代表轉不了這麼急。 */
  protected towards(heading: number, far: number) {
    return (2 * Math.sin(clamp(wrap(heading - this.heading), -1.3, 1.3))) / far / sharpest(this.board, Math.max(1, this.speed))
  }

  returnToRun(lost = false) {
    super.returnToRun(lost)
    this.flatten()
  }
  leaveHotel() {
    super.leaveHotel()
    this.flatten()
  }
  protected doCrash(kind: CrashKind) {
    super.doCrash(kind)
    this.flatten()
  }
  /** 雪板放平，重新開始。 */
  protected flatten() { this.slip = this.edge = this.tuck = this.load = this.bite = this.scrub = this.sweep = this.loose = this.wobble = 0 }
  /** 雪板慢慢放平，換成放鬆的滑法。 */
  private relax(dt: number) {
    for (const k of ['slip', 'edge', 'tuck', 'load', 'bite', 'scrub', 'sweep'] as const) this[k] = damp(this[k], 0, 7, dt)
    this.loose = 0
  }

  protected get pace() { return super.pace * (1 + this.board.float * FLOATS) }
  /** 只靠地形和技巧加速。 */
  protected addBoost() {}
  protected takeOff(vy: number, input: Input) {
    super.takeOff(vy, input)
    this.leapt = false
  }
  protected tryJump(dt: number, input: Input, groundVy: number) {
    super.tryJump(dt, input, groundVy)
    this.leapt = this.airborne
  }
}
