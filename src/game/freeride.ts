import { NET_TALL } from './bridge'
import type { Crowd } from './crowd'
import { LIE_TIME, Tumble, type Knock } from './knock'
import type { MogulSpot } from './moguls'
import { bankOf, besideDeck, LANE_WIDE, onDeck, onProp, overLip, spotOf, untilLip, type Prop } from './park'
import { onPacked, packedMiddle, type PowderSpot } from './powder'
import { TREE_CELL, type Dock, type Grove, type Nearby, type ParkSpot, type Resort, type Run, type Start, type Tree, type Way } from './resort'
import { findId } from './resorts/finds'
import { Rhythm, type Guidance } from './rhythm'
import { RideLog } from './ride-log'
import { GRAVITY, Skater, type CrashKind, type Input, type JumpMode } from './skater'
import { clamp, damp, lerp } from './terrain'
import { Weave } from './weave'
import type { Species, Wildlife } from './wildlife'
import { parkTitle, say } from '../text'

/**
 * 真實滑雪場的自由滑：可以往任何方向滑，選自己的路線到山腳。
 * 沒有雪崩；放開方向鍵時會順著腳下的滑道，離開滑道則順著山坡。
 * 過了終點線時間就停，但可以繼續滑；放開方向鍵會滑到最近的搭車處。
 */

const CRASH_TIME = 1.1
/** 選好的雪道在出發後這麼長的距離（公尺）優先 */
const CHOSEN_REACH = 250
/** 剛出發就換一條：原地踏步轉過去，每秒轉多少，轉的時候最快多快，以及差多少就算轉好了 */
const PIVOT = 2.6
const PIVOT_SPEED = 5
const PIVOTED = 0.25
/** 換了以後這麼長的距離（公尺），只跟著那一條，不會又被旁邊的帶走 */
const PIVOT_REACH = 60
/** 出發時的速度 */
const LEAVING = 7
const MAX_SPEED = 36
/** 平地上靠滑步維持的速度，才不會卡在平緩的路段 */
const SKATING = 8
/** 坡度每增加 1（45 度）快多少 */
const SPEED_PER_GRADE = 48
/** 終點線的感應距離 */
const FINISH_GAP = 3
/** 離滑道這麼遠就提示可以回去，再遠就直接帶回去 */
const FAR_HINT = 90
const FAR_LIMIT = 330
/** 自己去探索的人可以滑得更遠 */
const ROAM_LIMIT = 900
/** 離搭車處這麼近就能上車 */
const BOARD_RANGE = 20
/** 離飯店大門這麼近就能進去；再遠一點放開方向鍵會自動滑過去 */
const HOTEL_RANGE = 9
const HOTEL_PULL = 24
/** 出來時站在門前再往外一點，身後的鏡頭才不會卡在門廊裡 */
const STEP_OUT = 7
/** 門有多寬（中線到兩側），對準就能直接滑進去 */
const DOOR_HALF = 2.2
/** 山腳是平地，過終點線後慢慢滑就好 */
const FOOT_SPEED = 9
/** 在一條滑道上滑超過這麼久才算滑過，路口擦過去不算 */
const SETTLE_TIME = 0.7

/** 保持距離繞過別人時補充的加速能量 */
const POLITE_BOOST = 0.08

/** 在 BEND 公尺內轉超過 HAIRPIN 弧度的彎，放開方向鍵時會先慢下來；再多 HAIRPIN_SPAN 就是髮夾彎，慢到 HAIRPIN_SPEED */
const BEND = 20
const HAIRPIN = 1.3
const HAIRPIN_SPAN = 0.7
const HAIRPIN_SPEED = 7
/** 半寬在這以內的窄路才需要這樣帶，寬的滑道轉得過去 */
const PATH_HALF = 7

/** 放開方向鍵時，這麼多公尺加上這麼多秒以前就開始繞過大雪坡上的東西 */
const SKIRT_FROM = 10
const SKIRT_SECONDS = 1.6

/** 按著左右往滑道外面滑：斜著（弧度）離開邊緣一點點，或不管方向已經離這麼遠（公尺），就是自己想去探索 */
const LEAVE_ANGLE = 0.5
const LEAVE_NEAR = 1.5
const LEAVE_FAR = 6
/** 在探索時放開左右，每秒往下坡轉多少成；太橫、快往上坡滑時（弧度）才轉得快 */
const DRIFT_DOWN = 0.18
const DRIFT_BACK = 3
const DRIFT_WIDE = 1.1
const DRIFT_SLOW = 5
/** 探索時在開闊的地方，離終點線這麼近（公尺）就照常帶過去 */
const HOME_NEAR = 60
/** 樹有多密（0..1）才算在樹林裡 */
const WOODED = 0.4

/** 樹林區的雪沒有壓過，但比旁邊的密林好滑：速度打這個折扣 */
const GROVE_DRAG = 0.46
/** 離小發現這麼近就算找到 */
const FIND_RANGE = 11
/** 樹林裡最快多快、按加速時再快多少，以及太快時多快慢下來：來得及看下一道縫 */
const GROVE_PACE = 8.6
const GROVE_RUSH = 3.4
const GROVE_SOAK = 1.5
/** 有大起伏的樹林：滑下去衝多快、滑上來慢多少（重力的幾倍），坡多陡可以比平常快多少，以及最快多快、最慢多慢 */
const SWOOP = 1.7
const SWOOP_SPARE = 14
const SWOOP_FASTEST = 12.5
const SWOOP_SLOWEST = 5.5
/** 樹林裡轉得比較靈活 */
const GROVE_NIMBLE = 1.3
/** 樹林裡快要正面撞上樹時，雪板自己往比較空的一邊偏多少（弧度／秒），以及看多遠（公尺）、多寬 */
const SHY = 0.8
const SHY_FAR = 8
const SHY_WIDE = 1.1
/** 樹林區外的樹比較粗，放開左右時要偏得多一點、看寬一點；自己在轉就不多幫 */
const SHY_WOODS = 1.6
const SHY_WOODS_WIDE = 1.6
/** 樹林裡的樹幹多粗（一般大小的樹，公尺）；樹枝在這外面多遠還會擦到 */
const TRUNK = 0.26
const TWIGS = 0.6
/** 離樹幹中間不到這個比例才算正面撞上；再偏一點就從旁邊滑開 */
const SQUARE = 0.55
/** 擦到樹枝、從樹幹旁邊滑開時，剩下幾成的速度 */
const RUSTLED = 0.9
const GLANCED = 0.7
/** 撞到樹不會翻：慢的時候頓一下就滑開，快又正面撞上才坐進雪裡，各多久。比這快（公尺／秒）才會坐下，再快就連擦到也會 */
const BUMP_TIME = 0.3
const SIT_TIME = 0.8
const HARD = 9.6
const HARDEST = 16
/** 撞到樹以後剩下幾成的速度，以及最慢、最快多快（公尺／秒） */
const BUMPED = { keep: 0.33, least: 2.8, most: 4.5 }
const SEATED = { keep: 0.5, least: 3.2, most: 7 }
/** 撞到樹以後轉開多少（弧度）、多快轉過去；貼著樹幹時，每秒再往外轉多少 */
const VEER = 0.75
const VEER_LEAST = 0.35
const VEER_RATE = 3.2
const VEER_OFF = 3
/** 這麼慢碰到樹只會被擋著滑開，不算撞到 */
const NUDGE = 3
/** 撞到樹以後這麼久（秒）碰到別棵樹也只會滑開 */
const BRUISED = 1

/** 離樹這麼近（公尺）滑過，樹上的雪會掉下來 */
const BESIDE = 1.9
/** 在樹林區裡，左右兩邊的樹要看到這麼遠；只查旁邊一格的樹，所以不能再大 */
const ABREAST = 5.2
/** 比這慢就不算貼著樹滑過，樹上的雪也不會被帶下來 */
const BRISK = 5
/** 要去的樹林區剩這麼遠（公尺）就開始轉進去，看著前面幾公尺的小路；快到入口時慢到多快，每公尺可以多快多少 */
const TURN_IN = 50
const TURN_LOOK = 12
const TURN_PACE = 7
const TURN_EASE = 0.25
/** 離入口比最近的時候又遠了這麼多，就是滑過頭了，不再帶過去 */
const MISSED = 50
/** 至少滑過樹林區的這個比例，出來時才算穿過 */
const CROSSED = 0.6

/** 饅頭道上轉向的快慢、每秒最多轉多少，以及太快時多快慢下來 */
const HOP = 7
const HOP_RATE = 3.2
const SOAK = 1.6
/** 被雪包彈起來時往上的速度，以及剩下幾成的速度 */
const KICK = 3.2
const KEPT = 0.72
/** 放開方向鍵時，離雪包這麼遠就開始慢下來；每公尺可以快多少 */
const BRACE = 45
const BRACED = 7
const BRACE_RATE = 0.4
/** 至少滑過雪包區的這個比例，滑出來才算滑完 */
const THROUGH = 0.7

/** 鬆雪滑道：慢幾成。雪還是滑道上的，比外面的深雪好滑得多 */
const FLUFFY = 0.14

/** 跳台：快到邊緣前這麼久（秒）按跳都算，留到邊緣才彈起來；多彈多快（公尺／秒），以及飛到最高點時重力剩幾成 */
const EARLY = 0.32
const POP = 5
const HANG = 0.72
/** 跳台的上坡有幾成會影響速度 */
const CLIMB = 0.2
/** 比這慢（公尺／秒）就只是滑過邊緣，不會飛起來 */
const LAUNCH = 6
/** 在箱子和鐵桿上：最慢多慢，板子最多橫過來多少（弧度），滑過這麼長（公尺）才算數，以及對準多少（弧度）才滑得上去 */
const GLIDE = 5
const ACROSS = Math.PI / 2
const RODE = 3
const AIMED = 0.7
/** PARK 裡放開方向鍵時，對準前面這麼遠以內（公尺）的道具；差這麼多公尺以內才算同一排 */
const LINE_UP = 70
const SAME_ROW = 5
/** 在彎道雪牆上，走比中間再外面多少公尺；滑過去加多少加速能量 */
const BERM = 0.9, BERM_BOOST = 0.12
/** 至少玩了幾個，滑完才說 */
const PLAYED = 3

/** 騰空超過這麼久才報告這一跳，雪面小起伏不算 */
const LEAP_TIME = 0.5

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

export type Hint = 'stuck' | 'far' | null

/** 往旁邊落地後，讓人自己滑多久才慢慢帶回滑道（秒） */
const SWERVE = 1.1

export class FreeRide extends Skater {
  readonly resort: Resort
  readonly start: Start

  /** 目前跟著的滑道；離開滑道時為 null */
  run: Run | null
  /** 滑過的滑道，依先後順序 */
  readonly visited: Run[] = []
  hint: Hint = null
  /** 雪場裡的其他人；清場時為 null */
  crowd: Crowd | null = null
  /** 雪場裡的動物，以及這一趟遇到了幾隻 */
  wildlife: Wildlife | null = null
  readonly met: Record<Species, number> = { hare: 0, fox: 0, serow: 0 }
  /** 有禮貌地繞過了幾個人、撞到幾次人，以及連續繞過幾群 */
  passed = 0
  bumps = 0
  private streak = 0
  /** 這次摔倒是為什麼 */
  fell: CrashKind | null = null
  /** 剛撞到樹：side 是往哪一邊滑開，hard 是坐進雪裡，heading 是要轉去的方向；滑開一陣子後變回 null */
  struck: { side: number; hard: boolean; heading: number } | null = null
  /** 撞到人以後，自己怎麼飛出去；沒有撞到人是 null */
  tumble: Tumble | null = null
  /** 離滑道邊緣多遠，0 以下代表在滑道上 */
  clearance = 0
  travelled = 0
  /** 這一趟的紀錄，過了終點線就不再增加 */
  log: RideLog
  finishTime: number | null = null
  /** 從朋友分享的雪道中途出發的，是哪一條；比完整的一趟短，所以不算成績 */
  midway: Run | null = null
  /** 正在哪個樹林區裡，滑到哪裡 */
  grove: { grove: Grove; along: number } | null = null
  /** 自己滑出滑道去探索了；這時放開左右不會被拉回去，滑回滑道上才變回 false */
  roaming = false
  /** 能不能自己離開滑道去探索；教學和競速時不行，放開左右一定會帶回滑道 */
  roams = true
  /** 在探索時滑進了密林；和樹林區一樣轉得靈活、快撞到樹時會偏開一點 */
  woods = false
  /** 選起點時挑好要滑的樹林區；放開左右會自己轉進去，滑進去或滑過頭以後是 null */
  bound: Grove | null = null
  /** 離要去的入口最近到多近，以及正看著小路的哪裡 */
  private closest = Infinity
  private carrot = 0
  /** 這次從樹林區的哪裡進來，有沒有摔過 */
  private entered = { along: 0, clean: true }
  /** 這次摔倒一共躺多久 */
  down = CRASH_TIME
  /** 在樹林區裡連續穿過幾道縫；每次進去重新算 */
  weave = new Weave()
  /** 旁邊的樹裡，還在前面沒滑過的，以及剛擦過、還沒離開的那棵 */
  private readonly coming = new Set<number>()
  private rustled: number | null = null
  /** 這一趟找到的小發現 */
  readonly found: string[] = []
  /** 正在滑饅頭道：節奏，以及從哪裡開始滑的 */
  rhythm: Rhythm | null = null
  private spot: MogulSpot | null = null
  private began = 0
  /** 被雪包彈起來的，不是自己跳的；按鍵不會變成特技 */
  private tossed = false
  /** 正在鬆雪滑道的路段上；雪多鬆看 depth */
  powder: PowderSpot | null = null
  /** 在 PARK 裡；playing 代表玩家選了有道具的那一邊，不是旁邊平的那條 */
  park: ParkSpot | null = null
  playing = false
  /** 從選起點的地圖挑好要滑的 PARK 在哪條雪道；到了路口會自己轉進去 */
  toPark: Run | null = null
  /** 這次在 PARK 玩了哪些道具 */
  private readonly enjoyed = new Set<Prop>()
  /** 正在箱子或鐵桿上：滑到哪裡、離中間多遠，從哪裡滑上去的，板子最多橫過來多少 */
  grind: { prop: Prop; s: number; u: number; from: number; across: number } | null = null
  /** 還有幾秒滑到跳台的邊緣；不在跳台上是 null */
  lipIn: number | null = null
  /** 在邊緣前按了跳，還有多久有效 */
  private primed = 0
  /** 正從跳台飛出去 */
  private launched = false
  /** 旁邊可以搭的纜車 */
  dock: Dock | null = null
  /** 飯店大門就在旁邊 */
  atHotel = false
  /** 直接滑進了飯店大門 */
  indoors = false
  /** 剛從飯店出來，走遠以前不會又被帶回門口 */
  private leaving = false
  /** 沒有別的路要走時，自動滑過去等車的搭車處，或飯店門口 */
  protected goal: { x: number; z: number } | null = null
  private goalAge = 0

  protected slideVy = 0
  private settled = 0
  /** 前方有髮夾彎 0..1 */
  protected tight = 0
  private candidate: Run | null = null
  /** 在起點選好的雪道；自己轉向或滑遠以後就不管了 */
  private chosen: Run | null = null
  /** 正在轉去剛換的那條雪道 */
  private pivoting = false
  /** 滑到多遠以前只跟著剛換的那條 */
  private devoted = 0
  protected slow = 0
  /** 最後一次在滑道上的位置 */
  safe: { run: Run; along: number }
  private away = 0
  /** 正從哪棵樹旁邊擦過 */
  private graze: number | null = null
  /** 在橋底下的隧道裡（或隧道口前面）；同一個地方有上下兩層雪面 */
  below = false
  /** 這一小步從哪裡開始 */
  private came = { x: 0, z: 0 }

  /** lead 是站在起點往前幾公尺。 */
  constructor(resort: Resort, start: Start, jumpMode: JumpMode, lead = 8) {
    super(jumpMode)
    this.resort = resort
    resort.parkOpen = this.playground
    resort.powderOpen = this.ungroomed
    this.start = start
    this.run = start.run
    this.safe = { run: start.run, along: Math.min(start.along + lead, start.run.length - 20) }
    this.speed = LEAVING
    this.boost = 0.6
    this.place()
    this.log = new RideLog(resort, this)
  }

  /** 出發前換到另一條雪道的入口站好；這一趟從那裡開始算。 */
  standAt({ run, along }: Way, lead = 8) {
    this.safe = { run, along: along + lead }
    this.speed = this.time = this.travelled = this.devoted = this.visited.length = 0
    this.place()
    this.log = new RideLog(this.resort, this)
  }
  /** 有沒有跳台和箱子；競速是平的。 */
  protected get playground() { return true }
  /** 官方不壓雪的雪道是不是鬆雪。 */
  protected get ungroomed() { return true }
  /** 選好雪道，滑出去。 */
  leave() {
    this.speed = LEAVING
    this.chosen = this.safe.run
  }
  /** 剛出發就改滑另一條，慢慢轉過去；離得太遠轉不過去就回傳 false。 */
  turnTo(run: Run) {
    const there = this.resort.near(this.x, this.z).find((n) => n.run === run)
    if (!there || there.gap > there.width || this.crash > 0 || this.airborne) return false
    this.chosen = run
    this.pivoting = true
    this.devoted = this.travelled + PIVOT_REACH
    return true
  }
  private pivot(dt: number, input: Input) {
    const there = this.resort.near(this.x, this.z).find((n) => n.run === this.chosen)
    // 自己轉向就交給玩家
    if (!there || input.steer) {
      this.pivoting = false
      return
    }
    const p = this.resort.pointOn(there.run, there.along + 14), off = wrap(Math.atan2(p.x - this.x, -(p.z - this.z)) - this.heading)
    this.heading += clamp(off * 5, -PIVOT, PIVOT) * dt
    if (this.speed > PIVOT_SPEED) this.speed = damp(this.speed, PIVOT_SPEED, 4, dt)
    this.pivoting = Math.abs(off) > PIVOTED
  }

  /** 站到最後一次在滑道上的位置，面向下坡；過了終點線則是最近的搭車處。 */
  private place() {
    const p = this.finished ? this.resort.nearestDock(this.x, this.z).dock : this.resort.pointOn(this.safe.run, this.safe.along)
    this.x = p.x
    this.z = p.z
    // 在隧道裡摔倒，就回到隧道裡
    this.below = this.resort.below = !this.finished && !!this.resort.bridges.find((b) => b.under === this.safe.run && b.spot(p.x, p.z).past < 0)
    this.came = { x: p.x, z: p.z }
    this.y = this.resort.heightAt(p.x, p.z)
    this.heading = p.heading
    this.run = this.candidate = this.safe.run
    this.airborne = false
    this.log?.land(0, false)
    this.steer = this.spin = this.flip = this.vy = this.slideVy = 0
    this.tumble = this.struck = null
    this.crash = this.charge = this.slow = this.away = this.clearance = 0
    this.slant = this.swerve = 0
    this.faceForward()
    this.unsettle()
    this.pivoting = false
    this.graze = this.hint = this.grove = this.rhythm = this.spot = this.powder = null
    this.tossed = this.launched = this.playing = this.roaming = this.woods = false
    this.park = this.grind = this.lipIn = null
    this.primed = 0
    this.carrot = 0
    this.coming.clear()
  }

  /** 迷路或卡住時回到滑道。lost 為 true 代表是滑出範圍被帶回來的。 */
  returnToRun(lost = false) {
    this.place()
    this.speed = this.finished ? 0 : 6
    this.invulnerable = 2
    this.events.push({ type: 'return', lost })
  }

  /** 從飯店走出來，站在大門前面向雪山。 */
  leaveHotel() {
    const { x, z, heading } = this.resort.hotel!
    this.x = x + Math.sin(heading) * STEP_OUT
    this.z = z - Math.cos(heading) * STEP_OUT
    this.y = this.resort.heightAt(this.x, this.z)
    this.heading = heading
    this.leaving = true
    this.indoors = this.airborne = this.boosting = this.braking = false
    this.speed = this.steer = this.spin = this.flip = this.vy = this.slideVy = this.slow = this.charge = 0
    this.faceForward()
    this.events = []
  }

  /** 已經過了終點線，正在往纜車站滑。 */
  get finished() { return this.finishTime !== null }
  /** 海拔。 */
  get altitude() { return this.resort.base + this.y }

  protected step(dt: number, input: Input) {
    if (!this.finished) this.time += dt
    this.invulnerable = Math.max(0, this.invulnerable - dt)
    this.addBoost(0.045 * dt)
    this.feel()
    this.came = { x: this.x, z: this.z }
    if (this.crash > 0) this.stepCrashed(dt)
    else {
      if (this.pivoting) this.pivot(dt, input)
      this.stepRiding(dt, input)
    }
    if (this.finished) return
    this.log.update(this)
    if (this.crash > 0) return
    if (this.resort.toFinish(this.x, this.z).gap < FINISH_GAP) {
      this.finishTime = this.time
      this.hint = null
      this.events.push({ type: 'finish' })
    }
  }

  update(dt: number, input: Input) {
    const { resort } = this
    // 別人和動物都在上面那層
    if (dt > 0) resort.level(false, () => this.crowd?.update(dt, this, this))
    resort.below = this.below
    super.update(dt, input)
    if (dt <= 0) return
    this.keepTrack(dt)
    if (this.crowd && !this.finished && !this.below) this.greet(this.crowd)
    const { wildlife } = this
    if (wildlife) resort.level(false, () => this.watch(wildlife, dt))
  }

  /** 是不是在樹林區裡；整理過的滑道優先。 */
  protected explore() {
    const at = this.finished || this.clearance <= 0 ? null : this.resort.groveAt(this.x, this.z)
    if (at && at.grove !== this.grove?.grove) {
      this.entered = { along: at.along, clean: true }
      this.weave = new Weave()
    }
    // 滑出來才算穿過；從旁邊跑掉的不算
    const was = this.grove
    if (was && !at && was.along - this.entered.along > was.grove.length * CROSSED) this.events.push({ type: 'grove', name: was.grove.name, clean: this.entered.clean, best: this.weave.best })
    this.grove = at
    this.seek()
  }

  /** 是不是自己滑出滑道去探索：按著左右往外滑才算，沒按或只是轉彎超出一點點不算。 */
  private wander(steering: boolean) {
    const { clearance } = this
    if (!this.roams || this.finished || this.grove || this.goal || this.turningIn || this.below || clearance <= 0) this.roaming = false
    else if (!this.roaming && steering && !this.airborne) {
      const ahead = this.resort.clearance(this.x + Math.sin(this.heading) * 2, this.z - Math.cos(this.heading) * 2)
      this.roaming = clearance > LEAVE_FAR || (clearance > LEAVE_NEAR && ahead - clearance > 2 * Math.sin(LEAVE_ANGLE))
    }
    const forest = this.roaming ? this.resort.forestAt(this.x, this.z) : 0
    this.woods = forest > WOODED
    if (this.roaming && !steering && !this.woods && this.resort.toFinish(this.x, this.z).gap < HOME_NEAR) this.roaming = false
  }

  /** 要去的樹林區還有多遠；滑進去或滑過頭了就不用再帶。 */
  private seek() {
    const { bound } = this
    if (!bound) return
    const { x, z } = this.resort.pointOn(bound, 0), gap = Math.hypot(x - this.x, z - this.z)
    this.closest = Math.min(this.closest, gap)
    if (this.grove?.grove === bound || this.finished || gap > this.closest + MISSED) {
      this.bound = null
      return
    }
    for (; this.carrot < TURN_IN; this.carrot += 2) {
      const p = this.resort.laneAt(bound, this.carrot)
      if (Math.hypot(p.x - this.x, p.z - this.z) > TURN_LOOK) break
    }
  }
  /** 要去的樹林區入口就在前面，正在轉進去。 */
  protected get turningIn() { return !!this.bound && !this.grove && this.closest < TURN_IN }

  /** 樹林裡的小發現，一趟只算一次。 */
  private search() {
    const find = this.grove?.grove.find
    if (!find || this.found.includes(find.name) || Math.hypot(find.x - this.x, find.z - this.z) > FIND_RANGE) return
    this.found.push(find.name)
    this.events.push({ type: 'found', id: findId(this.resort.id, this.grove!.grove), name: find.name })
  }

  /** 動物看著玩家的新位置行動，所以一定來得及跳開。 */
  private watch(wildlife: Wildlife, dt: number) {
    wildlife.update(dt, this, this, this.crowd?.near)
    for (const { kind, animals } of wildlife.meet()) {
      if (this.finished) continue
      this.events.push({ type: 'animal', kind, count: animals.length, first: !this.met[kind] })
      this.met[kind] += animals.length
    }
  }

  /** 保持距離繞過別人有獎勵，擦得太近則提醒一下。 */
  private greet(crowd: Crowd) {
    for (const p of crowd.passed(this)) {
      if (this.crash > 0 || this.speed < 5) continue
      this.streak = p.nice ? this.streak + 1 : 0
      if (p.nice) {
        this.passed += p.people
        this.addBoost(POLITE_BOOST)
      }
      this.events.push({ type: 'pass', kind: p.kind, streak: this.streak })
    }
  }

  /** 每次更新檢查一次：在哪條滑道上、有沒有迷路或卡住。 */
  protected keepTrack(dt: number) {
    const { dock, gap } = this.resort.nearestDock(this.x, this.z)
    this.dock = gap < BOARD_RANGE && this.crash <= 0 && !this.airborne ? dock : null
    this.goalAge += dt
    if (!this.finished) this.goal = this.dock?.last ? this.dock : null
    else if (!this.goal || this.goalAge > 0.25) {
      this.goal = this.resort.nearestDock(this.x, this.z, true).dock
      this.goalAge = 0
    }
    this.seeHotel()
    this.search()
    this.weave.wait(dt)
    if (this.finished) this.away = gap
    else if (this.run && this.clearance <= 0) {
      const here = this.resort.near(this.x, this.z).find((n) => n.run === this.run)
      if (here) this.safe = { run: here.run, along: Math.min(here.along, here.run.length - 8) }
      this.away = 0
      this.settled = this.candidate === this.run ? this.settled + dt : 0
      this.candidate = this.run
      if (this.settled > SETTLE_TIME && this.run.name && this.visited.at(-1) !== this.run) {
        this.visited.push(this.run)
        this.events.push({ type: 'run', run: this.run })
      }
    } else if (this.grove) {
      const { grove } = this.grove
      this.away = 0
      this.settled = this.candidate === grove ? this.settled + dt : 0
      this.candidate = grove
      if (this.settled > SETTLE_TIME && this.visited.at(-1) !== grove) {
        this.visited.push(grove)
        this.events.push({ type: 'run', run: grove })
      }
    } else {
      this.settled = 0
      const p = this.resort.pointOn(this.safe.run, this.safe.along)
      this.away = this.clearance < Infinity ? 0 : Math.hypot(this.x - p.x, this.z - p.z)
    }
    this.slow = this.speed < 2.2 && this.crash <= 0 && !this.braking && !this.airborne ? this.slow + dt : 0
    this.hint = this.dock || this.atHotel ? null : this.slow > 1.6 ? 'stuck' : this.away > FAR_HINT ? 'far' : null
    if (this.away > (this.roaming ? ROAM_LIMIT : FAR_LIMIT) || this.resort.outside(this.x, this.z) > -25) this.returnToRun(true)
  }

  private seeHotel() {
    const { hotel } = this.resort
    if (!hotel) return
    const gap = Math.hypot(hotel.x - this.x, hotel.z - this.z)
    this.atHotel = gap < HOTEL_RANGE && this.crash <= 0 && !this.airborne
    if (gap > HOTEL_PULL) this.leaving = false
    else if (this.finished && !this.leaving) this.goal = hotel
  }

  /** 選出現在該跟著哪條滑道：離得近、方向一致、前面還有路。 */
  protected follow(steering: boolean): Nearby | null {
    let best: Nearby | null = null, bestScore = Infinity
    // 兩條雪道的開頭疊在一起時，照出發前選的那條走
    if (steering || this.travelled > CHOSEN_REACH) this.chosen = null
    for (const n of this.resort.near(this.x, this.z)) {
      if (n.left < 18 || n.gap > n.width + 20 || this.levelled(n.run)) continue
      const deadEnd = n.run.through - n.along < 22
      const turn = 1 - Math.cos(wrap(this.resort.pointOn(n.run, n.along + 12).heading - this.heading))
      // 轉向時誰的方向比較像就換誰；沒轉向就盡量留在原本的滑道
      const score = n.gap + turn * 26 - (n.run === this.run && !steering ? 9 : 0) - (n.run === this.chosen ? (this.travelled < this.devoted ? 400 : 40) : 0) - (n.run === this.toPark ? 460 : 0) + (deadEnd ? 60 : 0)
      if (score < bestScore) {
        best = n
        bestScore = score
      }
    }
    return best
  }

  /** 在橋上和隧道裡時，另一層的那條滑道碰不到。 */
  private levelled(run: Run) {
    return this.resort.bridges.some((b) => (this.below ? run === b.over : run === b.under && b.covers(this.x, this.z) && b.spot(this.x, this.z).past <= 0))
  }

  /** 經過小橋：決定在哪一層，不穿過隧道的牆和橋邊的網子。 */
  private cross() {
    const { resort } = this, bridge = resort.bridges.find((b) => b.covers(this.x, this.z))
    if (!bridge) {
      this.below = resort.below = false
      return
    }
    this.below = resort.below = bridge.dips(this.below, this, this.y)
    const wall = this.below ? bridge.keep(this.x, this.z, this.heading) : null
    if (wall && this.y > wall.ceiling) {
      this.y = Math.max(wall.ceiling, resort.heightAt(wall.x, wall.z))
      this.vy = Math.min(this.vy, 0)
    }
    const met = wall ?? (this.y < resort.heightAt(this.x, this.z) + NET_TALL ? bridge.brush(this.came, this, this.heading) : null)
    if (!met) return
    this.x = met.x
    this.z = met.z
    if (met.heading === null || this.crash > 0) return
    // 擦著牆滑，撞得愈正慢得愈多
    this.speed *= 1 - 0.35 * Math.abs(Math.sin(wrap(met.heading - this.heading)))
    this.heading += wrap(met.heading - this.heading)
  }

  /** 窄路前方不遠有沒有髮夾彎 0..1；一般的滑道都是 0。 */
  protected hairpin(here: Nearby | null) {
    if (!here || here.width > PATH_HALF) return 0
    const { resort } = this, reach = here.along + 8 + this.speed * 1.8
    let turn = 0
    for (let s = here.along; s <= reach; s += 5) turn = Math.max(turn, Math.abs(wrap(resort.pointOn(here.run, s + BEND / 2).heading - resort.pointOn(here.run, s - BEND / 2).heading)))
    return clamp((turn - HAIRPIN) / HAIRPIN_SPAN, 0, 1)
  }

  /** 放開方向鍵時慢慢轉向的目標與力道；大雪坡上有東西擋著就繞過去。 */
  protected guide(here: Nearby | null) {
    const { heading, pull } = this.course(here)
    const around = this.resort.skirt(this.x, this.z, heading, SKIRT_FROM + this.speed * SKIRT_SECONDS, !this.goal && !this.roaming && (!here || here.gap > here.width))
    return around === heading ? { heading, pull: pull * (1 - clamp(this.swerve / 0.5, 0, 1)) } : { heading: around, pull: Math.max(pull, 2.4) }
  }

  /** 沒有東西擋著時該往哪裡滑。 */
  private course(here: Nearby | null) {
    const { goal } = this
    if (goal) return { heading: Math.atan2(goal.x - this.x, -(goal.z - this.z)), pull: Math.hypot(goal.x - this.x, goal.z - this.z) < 3 ? 0 : 3 }
    if (this.turningIn) {
      const p = this.resort.laneAt(this.bound!, this.carrot)
      return { heading: Math.atan2(p.x - this.x, -(p.z - this.z)), pull: 4 }
    }
    if (this.roaming) {
      // 大致照原本的方向滑，只慢慢偏向下坡
      const { heading } = this.resort.fallLine(this.x, this.z, 16), wide = (Math.abs(wrap(heading - this.heading)) - DRIFT_WIDE) / 0.5
      // 快停下來時也轉快一點，才不會卡在平的地方
      return { heading, pull: lerp(DRIFT_DOWN, DRIFT_BACK, clamp(Math.max(wide, (DRIFT_SLOW - this.speed) / 2), 0, 1)) }
    }
    const strip = here && (this.strip() ?? this.lane(here) ?? this.line(here))
    if (strip) return strip
    if (here) {
      // 髮夾彎要看近一點、轉快一點，才不會切過彎內側的樹林
      const p = this.resort.pointOn(here.run, here.along + lerp(16 + this.speed * 0.45, 5 + this.speed * 0.35, this.tight))
      return { heading: Math.atan2(p.x - this.x, -(p.z - this.z)), pull: lerp(1.9, 4, this.tight) }
    }
    if (this.grove) {
      // 順著樹林裡的小路；彎彎的，所以看近一點
      const p = this.resort.laneAt(this.grove.grove, this.grove.along + 5 + this.speed * 0.3)
      return { heading: Math.atan2(p.x - this.x, -(p.z - this.z)), pull: 2.6 }
    }
    const lead = this.resort.leadIn(this.x, this.z)
    if (lead) return { heading: Math.atan2(lead.x - this.x, -(lead.z - this.z)), pull: 1.9 }
    const line = this.resort.toFinish(this.x, this.z)
    if (line.gap < 130) return { heading: Math.atan2(line.x - this.x, -(line.z - this.z)), pull: 1.2 }
    const fall = this.resort.fallLine(this.x, this.z, 9)
    return { heading: fall.heading, pull: clamp(fall.grade * 5, 0, 1.1) }
  }

  /** 在饅頭道旁邊那條平的上，就順著它滑，不會被帶進雪包；衝過頭了也是回到平的那條。 */
  private strip() {
    const spot = this.resort.mogulsAt(this.x, this.z, 20)
    if (!spot) return null
    const { field, s, u } = spot, edge = field.flat > 0 ? field.right : field.left, out = (u - edge) * field.flat
    if (out < 0 || s > field.length) return null
    return { heading: field.heading + Math.atan2(edge + field.flat * 2.8 - u, 14), pull: 1.9 }
  }

  /** 鬆雪滑道旁邊壓平的那條上，就順著它滑，不會被帶進鬆雪。 */
  private lane(here: Nearby) {
    const { powder } = this
    if (!powder || !onPacked(powder)) return null
    const p = this.resort.pointOn(here.run, here.along + 10 + this.speed * 0.45), out = packedMiddle(powder.flat, powder.half)
    return { heading: Math.atan2(p.x + Math.cos(p.heading) * out - this.x, -(p.z + Math.sin(p.heading) * out - this.z)), pull: 1.9 }
  }

  /** 在 PARK 裡放開方向鍵：選了道具那一邊就對準前面的道具，不然留在旁邊平的那條。 */
  private line(here: Nearby) {
    const { park } = this
    if (!park || here.run !== park.park.run) return null
    const { park: { flat, props }, along, side, half } = park, ahead = 10 + this.speed * 0.45
    let out = flat * (half - LANE_WIDE / 2)
    if (this.playing) {
      out = clamp(side * -flat, LANE_WIDE / 2 - half + 5, half - 4) * -flat
      let near = LINE_UP
      for (const p of props) {
        // 彎道雪牆左右輪流，要換過去；其他的只對準同一排
        const bank = bankOf(p), far = Math.max(0, p.at - along) + (bank ? 0 : Math.abs(p.side - side) * 5)
        if (p.at + p.whole < along + (bank ? ahead * 0.6 : 2) || p.at - along > LINE_UP || far >= near) continue
        near = far
        if (bank || Math.abs(p.side - side) < SAME_ROW) out = p.side + bank * BERM
      }
    }
    const p = this.resort.pointOn(here.run, here.along + ahead)
    return { heading: Math.atan2(p.x + Math.cos(p.heading) * out - this.x, -(p.z + Math.sin(p.heading) * out - this.z)), pull: 2.4 }
  }

  /** 在 PARK 的哪裡，以及想不想玩：轉進有道具的那一邊就算，回到平的那條就不算。 */
  private visit(steering: boolean) {
    const was = this.park
    this.park = this.finished ? null : this.resort.parkAt(this.x, this.z)
    if (!this.park) {
      if (was && was.along > was.park.to - 12 && this.enjoyed.size >= PLAYED) this.events.push({ type: 'park', name: parkTitle(was.park.run), count: this.enjoyed.size })
      if (was) this.enjoyed.clear()
      this.playing = false
      return
    }
    const { park: { run, flat }, side, half } = this.park, on = side * flat > half - LANE_WIDE
    if (run === this.toPark) {
      this.toPark = null
      this.playing = true
    } else if (steering) this.playing = !on
    for (const p of this.airborne ? [] : this.resort.propsAt(this.x, this.z) ?? []) {
      const bank = bankOf(p), { s, u } = onProp(p, this.x, this.z)
      if (!bank || this.enjoyed.has(p) || s < p.long / 2 || s > p.long || Math.abs(u) > p.half) continue
      this.enjoyed.add(p)
      this.addBoost(BERM_BOOST)
    }
  }

  /** 滑過跳台的邊緣，順著翹起來的方向飛出去；太慢就只是滑下去。回傳往上多快。 */
  private lip(dt: number) {
    const near = this.resort.propsAt(this.x, this.z)
    if (!near || this.speed < LAUNCH) return null
    const sin = Math.sin(this.heading), cos = Math.cos(this.heading), step = this.speed * dt, from = { x: this.x - sin * step, z: this.z + cos * step }
    const prop = near.find((p) => overLip(p, from, this))
    if (!prop) return null
    const at = (back: number) => this.resort.slopeHeight(from.x - sin * back, from.z + cos * back)
    this.enjoyed.add(prop)
    this.y = Math.max(this.resort.heightAt(this.x, this.z), at(0.05))
    return ((at(0.05) - at(0.75)) / 0.7) * this.speed
  }

  /** 滑上或落在箱子、鐵桿上。 */
  private mount(falling: boolean) {
    for (const prop of this.resort.propsAt(this.x, this.z) ?? []) {
      const at = onDeck(prop, this.x, this.z, falling)
      if (!at || Math.abs(wrap(this.heading - prop.heading)) > AIMED) continue
      const deck = this.resort.slopeHeight(this.x, this.z) + prop.tall
      if (falling && (this.vy > 0 || this.y > deck || this.y < deck - 0.6)) continue
      if (falling) this.land(deck)
      if (this.crash > 0) return true
      this.grind = { prop, s: at.s, u: at.u, from: at.s, across: Math.abs(this.slant) }
      this.enjoyed.add(prop)
      this.events.push({ type: 'grind', kind: prop.kind as 'box' | 'rail' })
      return true
    }
    return false
  }

  /** 在檯面上：自己會站穩，按左右把板子橫過來，放開就轉回來；按跳可以提早下來。 */
  private stepGrind(dt: number, input: Input, grind: NonNullable<FreeRide['grind']>) {
    const { prop } = grind, grade = this.resort.gradeAlong(this.x, this.z, prop.heading)
    this.clearance = this.resort.clearance(this.x, this.z)
    this.speed = Math.max(GLIDE, this.speed + (grade * 6 - 1.2 * Math.abs(Math.sin(this.slant)) - 0.6) * dt)
    this.slant = damp(this.slant, input.steer * ACROSS, input.steer ? 9 : 7, dt)
    grind.across = Math.max(grind.across, Math.abs(this.slant))
    grind.u = damp(grind.u, 0, 9, dt)
    grind.s += this.speed * dt
    this.travelled += this.speed * dt
    this.heading += wrap(prop.heading - this.heading) * (1 - Math.exp(-10 * dt))
    Object.assign(this, spotOf(prop, grind.s, grind.u))
    this.y = this.resort.slopeHeight(this.x, this.z) + prop.tall
    this.slideVy = -grade * this.speed
    const { slant } = this, done = grind.s >= prop.whole
    if (done) this.takeOff(this.slideVy + 0.8, input)
    else this.tryJump(dt, input, this.slideVy)
    this.jumpHeld = input.jump
    if (!this.airborne) return
    this.unwind(slant)
    this.grind = null
    if (grind.s - grind.from < RODE) return
    this.tricks++
    this.addBoost(0.15)
    this.events.push({ type: 'trick', name: grind.across > 1 ? (prop.kind === 'box' ? say.tricks.boxAcross : say.tricks.railAcross) : prop.kind === 'box' ? say.tricks.box : say.tricks.rail, points: 0 })
  }

  /** 還有幾秒到跳台的邊緣。 */
  private seeLip() {
    let soon: number | null = null
    for (const p of this.resort.propsAt(this.x, this.z) ?? []) {
      const t = untilLip(p, this.x, this.z, this.heading, this.speed)
      if (t !== null && (soon === null || t < soon)) soon = t
    }
    return this.speed < LAUNCH ? null : soon
  }
  /** 正在跳台、波浪或小雪坡上；這時不靠地形的彎度起飛。 */
  private get mounded() {
    return !!this.resort.propsAt(this.x, this.z)?.some((p) => {
      const { s, u } = onProp(p, this.x, this.z)
      return s > -8 && s < p.long && Math.abs(u) < p.half + 2
    })
  }
  protected get hang() { return this.launched ? lerp(HANG, 1, clamp((Math.abs(this.vy) - 1) / 4, 0, 1)) : 1 }
  protected get late() { return this.launched ? POP * this.pop : super.late }

  /** 在雪包裡的位置；滑進去、滑出來時記下來。 */
  private feel() {
    const spot = this.finished ? null : this.resort.mogulsAt(this.x, this.z)
    if (spot && !this.rhythm) {
      this.rhythm = new Rhythm(spot)
      this.began = spot.s
    } else if (!spot && this.rhythm) {
      const out = this.resort.mogulsAt(this.x, this.z, 3)
      if (out && out.s > out.field.length && out.s - this.began > out.field.length * THROUGH) this.events.push({ type: 'moguls', best: this.rhythm.best })
      this.rhythm = null
    }
    this.spot = spot
    this.powder = this.finished ? null : this.resort.powderAt(this.x, this.z)
  }

  /** 過一排雪包：跟上節奏，或直直衝被彈起來。 */
  private beat(beat: Guidance['beat'], input: Input) {
    if (beat === 'clean') this.events.push({ type: 'mogul', streak: this.rhythm!.streak })
    if (beat !== 'jolt') return
    this.speed *= KEPT
    this.takeOff(this.slideVy + KICK, input)
    this.tossed = true
    this.events.push({ type: 'jolt' })
  }

  get arrived() { return this.finished }
  /** 雪包、樹林和山腳照原本的，左右才換得快。 */
  protected get weighted() { return !this.spot && !this.grove && !this.woods && !this.finished }
  /** 斜著落地後還有多久不幫忙轉回滑道（秒），才真的會往那個方向滑出去；前面有東西擋著時照樣繞開 */
  private swerve = 0
  protected straighten(dt: number) {
    this.swerve = Math.max(0, this.swerve - dt)
    super.straighten(dt)
  }
  /** 照現在的速度飛下去，還有幾秒碰到雪面 */
  protected get airLeft() {
    const sin = Math.sin(this.heading) * this.speed, cos = Math.cos(this.heading) * this.speed
    for (let t = 0.05; t < 3; t += 0.05) if (this.y + this.vy * t - (GRAVITY * t * t) / 2 <= this.resort.heightAt(this.x + sin * t, this.z - cos * t)) return t
    return 3
  }
  protected stepRiding(dt: number, input: Input) {
    const { resort } = this
    this.readControls(dt, input)
    if (this.grind) {
      this.stepGrind(dt, input, this.grind)
      return
    }
    this.clearance = resort.clearance(this.x, this.z)
    const steering = Math.abs(input.steer) > 0.1
    this.explore()
    this.visit(steering && !this.airborne)
    this.wander(steering)
    const here = this.finished || this.grove || this.roaming ? null : this.follow(steering)
    this.run = here?.run ?? null
    this.tight = this.hairpin(here)
    const { spot, rhythm } = this

    const nimble = lerp(2.5, 1.5, clamp(this.speed / 32, 0, 1)) * (this.braking ? 1.45 : 1) * (this.grove || this.woods ? GROVE_NIMBLE : 1)
    if (this.airborne) {
      if (!this.spinning) this.heading += this.steer * (this.jumpMode === 'instant' ? 0.95 : 0.45) * dt
      if (spot) rhythm!.skip(spot)
    } else {
      const lead = spot && rhythm!.step(dt, spot, input.steer, this.steer, this.speed, input.up)
      if (lead) this.x += spot.field.cos * lead.shift * dt
      if (lead) this.z += spot.field.sin * lead.shift * dt
      const { heading, pull } = this.guide(here)
      const off = wrap(heading - this.heading)
      // 已經快橫過來時越轉越慢，按住不放會變成斜滑，而不是原地打轉
      const across = this.finished ? 0 : clamp((-off * Math.sign(this.steer) - 0.85) / 0.55, 0, 1)
      if (this.grove || this.woods) this.heading += this.shy(steering) * dt
      if (lead && lead.heading !== null) this.heading += clamp(wrap(lead.heading - this.heading) * HOP, -HOP_RATE, HOP_RATE) * dt
      else this.heading += this.steer * nimble * lerp(1, this.braking ? 0.5 : 0.14, across) * dt
      if (!steering && !lead) this.heading += clamp(off * pull, -1.5 - this.tight, 1.5 + this.tight) * (1 - Math.min(1, Math.abs(this.steer))) * dt
      this.accelerate(dt, steering, lead ? lead.cap : steering ? Infinity : Math.min(this.brace(), this.turningIn ? TURN_PACE + this.closest * TURN_EASE : Infinity))
      if (lead) this.beat(lead.beat, input)
    }

    const before = resort.slopeHeight(this.x, this.z)
    this.move(dt)
    this.contour(dt, input, before)
  }

  /** 往前移動之後，依雪面起伏決定是貼著滑、飛出去還是落地。before 是移動前的雪面高度，不算雪包：膝蓋會吸收。 */
  protected contour(dt: number, input: Input, before: number) {
    this.cross()
    const ground = this.resort.heightAt(this.x, this.z)
    const groundVy = (this.resort.slopeHeight(this.x, this.z) - before) / dt
    const kick = this.airborne ? null : this.lip(dt)
    if (this.airborne) {
      this.fly(dt, this.tossed ? { ...input, steer: 0, up: false, down: false } : input)
      if (this.mount(true)) {
        this.jumpHeld = input.jump
        return
      }
      if (this.y <= ground) this.land(ground)
    } else if (kick !== null) {
      const hop = this.primed > 0
      this.takeOff(kick + (hop ? POP * this.pop : 0), input)
      this.launched = true
      this.events.push({ type: 'ramp' })
      // 晚一點點才按也算
      if (hop) this.events.push({ type: 'jump', power: 1 })
      else this.coyote = 0.12
      this.fly(dt, input)
    } else if (this.mount(false)) {
      this.slant = 0
    } else if (this.crestAhead()) {
      this.takeOff(this.slideVy, input)
      this.fly(dt, input)
    } else {
      this.y = ground
      this.straighten(dt)
      this.slideVy = damp(this.slideVy, groundVy, 18, dt)
      const turned = wrap(this.heading - this.faced)
      this.turning = damp(this.turning, turned / dt, 10, dt)
      this.stream(dt, input, turned, !this.finished && !this.spot && !this.grove && this.clearance < 1)
      this.faced = this.heading
      // 快到邊緣才按跳：留到邊緣再彈起來，才不會在半路就跳掉
      this.lipIn = this.seeLip()
      this.primed = Math.max(0, this.primed - dt)
      if (this.lipIn !== null && this.lipIn < EARLY && this.jumpMode === 'instant') {
        if (this.jumpBuffer > 0) this.primed = EARLY + 0.05
        this.jumpBuffer = 0
      } else this.tryJump(dt, input, groundVy)
      const out = this.airborne ? null : this.resort.propsAt(this.x, this.z)?.map((p) => besideDeck(p, this.x, this.z)).find(Boolean)
      if (out) Object.assign(this, out)
    }
    this.jumpHeld = input.jump
    this.collide(dt)
  }

  /** 放開方向鍵滑向雪包時，先慢下來。 */
  private brace() {
    const spot = this.resort.mogulsAt(this.x, this.z, BRACE)
    return spot && spot.s < 0 && spot.u > spot.field.left && spot.u < spot.field.right ? BRACED - spot.s * BRACE_RATE : Infinity
  }

  /** cap 是最快多快，在饅頭道上和快到的時候才有。 */
  private accelerate(dt: number, steering: boolean, cap = Infinity) {
    const { resort } = this
    // 跳台很短，衝上去只慢一點
    const grade = resort.propsAt(this.x, this.z) ? lerp(resort.bareGrade(this.x, this.z, this.heading), resort.gradeAlong(this.x, this.z, this.heading), CLIMB) : resort.gradeAlong(this.x, this.z, this.heading)
    // 滑道外的雪比較深，樹林裡更深
    const deep = clamp(this.clearance / 7, 0, 1) * (this.grove ? GROVE_DRAG : lerp(0.24, 0.5, this.resort.forestAt(this.x, this.z)))
    const fluffy = FLUFFY * (this.powder?.depth ?? 0)
    let target = clamp(SKATING + SPEED_PER_GRADE * grade, grade > -0.3 ? 3 : 0, MAX_SPEED) * (1 - Math.max(deep, fluffy))
    if (steering) target *= 0.94
    const { goal } = this
    if (this.finished) target = Math.min(target, FOOT_SPEED)
    const easing = steering ? 0 : this.tight
    if (easing) target = Math.min(target, lerp(MAX_SPEED, HAIRPIN_SPEED, easing))
    // 到了搭車處就停下來等，按著方向鍵或加速則繼續滑
    if (goal && !steering) target = Math.min(target, Math.max(0, Math.hypot(goal.x - this.x, goal.z - this.z) - 2) * 0.9)
    if (this.boosting) target = target * 1.25 + 6
    target = Math.min(target, cap)
    const surge = this.surge
    const rushing = this.grove ? Math.min(this.pace + (this.boosting ? GROVE_RUSH : 0) + Math.max(0, surge) * SWOOP_SPARE, Math.max(SWOOP_FASTEST, this.pace + GROVE_RUSH)) : Infinity
    target = Math.min(target, rushing)
    if (this.braking) target *= 0.12
    const losing = this.braking ? 2.3 : cap < Infinity ? SOAK : this.speed > rushing ? GROVE_SOAK : goal && !steering ? 2 : 0.42 + easing * 1.6 + (this.finished ? 0.7 : 0) + deep * 2.2 + Math.max(0, -grade) * 4
    this.speed = damp(this.speed, target, target > this.speed ? (this.boosting ? 2.4 : 0.85) : losing, dt)
    // 煞車時不加速，才停得下來
    if (surge && !(this.braking && surge > 0) && (surge > 0 || this.speed > SWOOP_SLOWEST)) this.speed = surge > 0 ? Math.max(this.speed, Math.min(this.speed + surge * GRAVITY * SWOOP * dt, SWOOP_FASTEST + (this.boosting ? 1.5 : 0))) : this.speed + surge * GRAVITY * SWOOP * dt
  }

  /** 在樹林裡最快多快；浮得起來的雪板快一點。 */
  protected get pace() { return GROVE_PACE }
  /** 在樹林的大起伏上，比整段坡度更陡（正）或更平（負）多少；沒有大起伏的地方是 0。 */
  get surge() {
    if (!this.grove?.grove.relief || this.airborne) return 0
    return this.resort.gradeAlong(this.x, this.z, this.heading) - this.resort.gradeAlong(this.x, this.z, this.heading, 16)
  }

  private move(dt: number) {
    this.x += Math.sin(this.heading) * this.speed * dt
    this.z -= Math.cos(this.heading) * this.speed * dt
    this.travelled += Math.abs(this.speed) * dt
  }

  protected takeOff(vy: number, input: Input) {
    super.takeOff(vy, input)
    this.swerve = this.primed = 0
    this.launched = false
    this.lipIn = null
  }

  private faced = 0
  /** 前方雪面突然變陡，照原本的方向會離開雪面一段高度，就順勢飛出去。 */
  private crestAhead() {
    if (this.speed < 14 || this.mounded) return false
    const t = 0.34, reach = this.speed * t
    const ahead = this.resort.slopeHeight(this.x + Math.sin(this.heading) * reach, this.z - Math.cos(this.heading) * reach)
    return this.resort.slopeHeight(this.x, this.z) + this.slideVy * t - (GRAVITY * t * t) / 2 - ahead > 0.7
  }

  private land(ground: number) {
    this.y = ground
    this.tossed = false
    const { slant, clumsy, impact, spins, flips, name } = this.touchDown()
    const leap = this.log.land(this.airTime, !clumsy)
    this.slideVy = -this.resort.gradeAlong(this.x, this.z, this.heading) * this.speed
    if (clumsy) {
      this.doCrash('landing')
      return
    }
    this.slant = slant
    this.swerve = SWERVE * Math.min(1, Math.abs(slant) / 0.6)
    this.events.push({ type: 'land', impact })
    if (!this.finished && !this.grove && !this.spot) {
      // 看腳下前面幾公尺，才不會被小起伏騙了
      const { x, z, heading, resort } = this
      this.settle(slant, (resort.slopeHeight(x, z) - resort.slopeHeight(x + Math.sin(heading) * 5, z - Math.cos(heading) * 5)) / 5, !!name)
    }
    if (leap && leap.seconds > LEAP_TIME) this.events.push({ type: 'leap', leap })
    if (!name) return
    this.tricks += spins + flips
    this.addBoost(0.3 * (spins + flips))
    this.events.push({ type: 'trick', name, points: 0 })
  }

  private collide(dt: number) {
    const { resort, x, z } = this
    if (this.invulnerable > 0) {
      if (this.struck) this.shove(dt)
      return
    }
    this.struck = null
    const above = this.y - resort.heightAt(x, z)
    let beside: number | null = null
    const i = Math.floor(x / TREE_CELL), j = Math.floor(z / TREE_CELL)
    for (let a = i - 1; a <= i + 1; a++) {
      for (let b = j - 1; b <= j + 1; b++) {
        const tree = resort.treeAt(a, b)
        if (!tree || above > 4.4 * tree.scale * tree.tall) continue
        const out = Math.hypot(tree.x - x, tree.z - z), gap = out - 0.5 * tree.scale - 0.35
        if (this.grove) {
          if (this.thread(tree, out, dt)) return
          continue
        }
        if (gap < 0) {
          if (this.speed < NUDGE && !this.airborne) this.shove(dt)
          else this.strike(tree, 0.5 * tree.scale + 0.35)
          return
        }
        if (gap < 1.05 && this.speed > 13) beside = tree.key
        this.weigh(tree, gap)
      }
    }
    if (this.graze !== null && beside === null) {
      this.addBoost(0.07)
      this.events.push({ type: 'near', points: 0 })
    }
    this.graze = beside
    const post = resort.postAt(x, z, 0.35)
    if (post && above < post.height) this.doCrash('tower')
    else if (above < 12 && resort.buildingAt(x, z)) this.touchBuilding()
    else if (!this.finished) {
      const knock = this.below ? null : this.crowd?.hit(this, above)
      if (knock) this.runInto(knock)
    }
  }

  /** 貼著樹滑過去的那一刻，樹上的雪會掉下來；在樹林區裡，和另一邊的樹湊成一道縫。 */
  private weigh(tree: Tree, gap: number) {
    const { coming, heading } = this, dx = tree.x - this.x, dz = tree.z - this.z, across = dx * Math.cos(heading) + dz * Math.sin(heading), side = across < 0 ? -1 : 1
    if (gap > (this.grove ? ABREAST : BESIDE)) coming.delete(tree.key)
    else if (dx * Math.sin(heading) - dz * Math.cos(heading) > 0) coming.add(tree.key)
    else if (coming.delete(tree.key) && this.speed > BRISK) {
      if (gap < BESIDE && this.rustled !== tree.key) this.rustle(tree, side, false)
      if (this.grove && this.weave.pass(side, Math.abs(across), this.travelled)) this.events.push({ type: 'gap', streak: this.weave.streak, neat: this.weave.neat })
    }
  }
  private rustle({ x, z, scale, tall }: Tree, side: number, brush: boolean) { this.events.push({ type: 'tree', x, z, scale, tall, side, brush }) }

  /** 前面最近的一棵樹快要正面撞上時，往旁邊讓一點；只幫一點忙，要過哪道縫還是自己轉。 */
  private shy(steering: boolean) {
    const sin = Math.sin(this.heading), cos = Math.cos(this.heading)
    const [push, wide] = this.grove || steering ? [SHY, SHY_WIDE] : [SHY_WOODS * clamp((this.speed - 2) / 4, 0, 1), SHY_WOODS_WIDE]
    let near = SHY_FAR, turn = 0
    const i = Math.floor((this.x + sin * 4) / TREE_CELL), j = Math.floor((this.z - cos * 4) / TREE_CELL)
    for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) {
      const tree = this.resort.treeAt(a, b)
      if (!tree) continue
      const dx = tree.x - this.x, dz = tree.z - this.z, ahead = dx * sin - dz * cos, across = dx * cos + dz * sin
      if (ahead < 0 || ahead > near || Math.abs(across) > wide) continue
      near = ahead
      turn = across > 0 ? -push : push
    }
    return turn
  }

  /** 樹林區裡的一棵樹：擦到樹枝只會慢一點，從旁邊碰到樹幹會滑開，正面撞上才摔。回傳是不是摔了。 */
  private thread(tree: Tree, out: number, dt: number) {
    const { heading } = this, trunk = TRUNK * tree.scale + 0.35, dx = tree.x - this.x, dz = tree.z - this.z
    const across = dx * Math.cos(heading) + dz * Math.sin(heading), ahead = dx * Math.sin(heading) - dz * Math.cos(heading), side = across < 0 ? -1 : 1
    if (out < trunk && ahead > 0 && Math.abs(across) < trunk * SQUARE) {
      if (this.speed < NUDGE && !this.airborne) this.shove(dt)
      else this.strike(tree, trunk)
      return true
    }
    if (out < trunk + TWIGS && this.rustled !== tree.key) {
      this.rustled = tree.key
      this.speed *= out < trunk ? GLANCED : RUSTLED
      this.rustle(tree, side, true)
    } else if (out > trunk + TWIGS && this.rustled === tree.key) this.rustled = null
    if (out < trunk) {
      this.x = tree.x - (dx / Math.max(out, 0.01)) * trunk
      this.z = tree.z - (dz / Math.max(out, 0.01)) * trunk
    }
    this.weigh(tree, out - 0.5 * tree.scale - 0.35)
    return false
  }

  /** 撞到樹：不翻也不停，雪板順著樹幹滑向比較空的那一邊。 */
  private strike(tree: Tree, thick: number) {
    const { heading, speed } = this, sin = Math.sin(heading), cos = Math.cos(heading), dx = tree.x - this.x, dz = tree.z - this.z, across = dx * cos + dz * sin
    // 幾乎正中間時，看哪一邊沒有別的東西
    const room = (side: number) => [2.4, 4].filter((far) => !this.resort.solidAt(this.x + cos * side * 2.2 + sin * far, this.z + sin * side * 2.2 - cos * far)).length
    let side = across > 0 ? -1 : 1
    const off = wrap(this.guide(this.follow(false)).heading - heading)
    if (Math.abs(across) < thick * 0.5 && room(-side) > room(side)) side = -side
    // 滑進滑道外面的樹林時，盡量往滑道那一邊滑開，不會愈滑愈裡面
    else if (!this.grove && Math.abs(across) < thick * 0.8 && Math.abs(off) > VEER_LEAST && room(Math.sign(off))) side = Math.sign(off)
    const hard = speed > HARDEST || this.airborne || (speed > HARD && Math.abs(across) < thick * SQUARE)
    this.doCrash('tree')
    const { keep, least, most } = hard ? SEATED : BUMPED
    // 轉到對著路就好，不要橫過去，也不要背對著路
    this.struck = { side, hard, heading: heading + side * (this.grove && off * side <= 0 ? VEER : clamp(off * side, VEER_LEAST, VEER)) }
    this.crash = this.down = hard ? SIT_TIME : BUMP_TIME
    this.speed = clamp(speed * keep, least, most)
    this.vy = 0
    this.events[this.events.length - 1] = { type: 'crash', kind: 'tree', tree: { x: tree.x, z: tree.z, scale: tree.scale, tall: tree.tall, side: -side, hard } }
  }

  /** 被樹擋著：推到樹幹外面，順便轉開，不會卡在樹上，也不會穿過去。 */
  private shove(dt: number) {
    const i = Math.floor(this.x / TREE_CELL), j = Math.floor(this.z / TREE_CELL)
    for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) {
      const tree = this.resort.treeAt(a, b)
      if (!tree || this.y - this.resort.heightAt(this.x, this.z) > 4.4 * tree.scale * tree.tall) continue
      const thick = this.grove ? TRUNK * tree.scale + 0.35 : 0.5 * tree.scale + 0.35, dx = tree.x - this.x, dz = tree.z - this.z, out = Math.hypot(dx, dz)
      if (out > thick) continue
      const sin = Math.sin(this.heading), cos = Math.cos(this.heading), across = dx * cos + dz * sin
      this.x = tree.x - (dx / Math.max(out, 0.01)) * thick
      this.z = tree.z - (dz / Math.max(out, 0.01)) * thick
      if (dx * sin - dz * cos <= 0) continue
      const side = this.struck && Math.abs(across) < thick * SQUARE ? this.struck.side : across > 0 ? -1 : 1
      this.heading += side * VEER_OFF * dt
      if (this.struck) this.struck.heading += side * VEER_OFF * dt
    }
    // 推開以後腳下的雪面不一樣高
    const ground = this.resort.heightAt(this.x, this.z)
    this.y = this.airborne ? Math.max(this.y, ground) : this.crash > 0 ? this.y : ground
  }

  /** 撞到人：帶著剩下的速度往前滑，撞得愈快愈久才爬起來。 */
  private runInto({ blow, me }: Knock) {
    this.bumps++
    this.streak = 0
    this.doCrash('person')
    this.events[this.events.length - 1] = { type: 'crash', kind: 'person', blow }
    this.crash = LIE_TIME[blow]
    this.tumble = new Tumble(blow, me)
    this.speed = this.tumble.speed
    if (this.speed > 0.5) this.heading = this.tumble.way
  }

  /** 對準飯店大門就是走進去，其他地方是撞牆。 */
  private touchBuilding() {
    const door = this.resort.hotel?.door
    if (!door || Math.hypot(door.x - this.x, door.z - this.z) > DOOR_HALF) {
      this.doCrash('building')
      return
    }
    this.speed = 0
    this.indoors = true
  }

  protected doCrash(kind: CrashKind) {
    this.unsettle()
    this.entered.clean = this.tossed = this.launched = false
    this.grind = this.lipIn = null
    this.slant = this.swerve = 0
    this.crash = this.down = CRASH_TIME
    this.fell = kind
    this.tumble = this.struck = null
    // 滑倒的人會順著原本的方向再滑一段，不像撞到東西會彈回來
    this.speed *= kind === 'slip' ? 0.7 : kind === 'landing' ? 0.25 : -0.24
    this.vy = kind === 'slip' ? 0 : 5
    this.airborne = false
    this.boosting = this.braking = false
    this.charge = this.jumpBuffer = 0
    this.graze = null
    this.coming.clear()
    this.weave.drop()
    this.events.push({ type: 'crash', kind })
  }

  /** 撞到人以後往前飛、往前滑。碰到樹或房子就停住；滑到終點線也停住，爬起來再過線。 */
  private fling(tumble: Tumble, dt: number) {
    const { x, z } = tumble.step(dt)
    if (this.resort.solidAt(this.x + x, this.z + z)) tumble.stop()
    else {
      this.x += x
      this.z += z
      this.travelled += Math.hypot(x, z)
      if (!this.finished && this.resort.toFinish(this.x, this.z).gap < FINISH_GAP) tumble.stop()
    }
    this.speed = tumble.speed
  }

  /** 從樹旁邊滑開：方向慢慢轉過去，結束時接著滑，不會跳到別的方向。 */
  private slideOff({ heading }: { heading: number }, dt: number) {
    this.crash -= dt
    this.heading += clamp(wrap(heading - this.heading) * 8, -VEER_RATE, VEER_RATE) * dt
    const { x, z } = this
    this.move(dt)
    this.shove(dt)
    if (this.resort.postAt(this.x, this.z, 0.35) || this.resort.buildingAt(this.x, this.z)) [this.x, this.z] = [x, z]
    this.cross()
    for (const k of ['steer', 'spin', 'flip'] as const) this[k] = damp(this[k], 0, 9, dt)
    const ground = this.resort.heightAt(this.x, this.z)
    this.vy -= GRAVITY * dt
    this.y = Math.max(ground, this.y + this.vy * dt)
    // 貼著雪面往下滑，不算離開地面
    if (this.y - ground < 0.25) {
      this.y = ground
      this.vy = 0
    }
    // 在空中撞到的，落地才站起來
    if (this.crash <= 0 && this.y > ground) this.crash = 1e-6
    if (this.crash > 0) return
    this.crash = this.spin = this.flip = 0
    this.slideVy = -this.resort.gradeAlong(this.x, this.z, this.heading) * this.speed
    this.invulnerable = BRUISED
    this.events.push({ type: 'recover' })
  }

  protected stepCrashed(dt: number) {
    if (this.struck) {
      this.slideOff(this.struck, dt)
      return
    }
    this.crash -= dt
    if (this.tumble) this.fling(this.tumble, dt)
    else {
      this.speed = damp(this.speed, 0, 3.5, dt)
      this.move(dt)
    }
    this.cross()
    const ground = this.resort.heightAt(this.x, this.z)
    if (this.tumble) this.y = ground + this.tumble.height
    else {
      this.vy -= GRAVITY * dt
      this.y = Math.max(ground, this.y + this.vy * dt)
      if (this.y === ground) this.vy = 0
    }
    if (this.crash > 0) return
    this.crash = 0
    this.tumble = null
    this.y = ground
    this.spin = this.flip = this.steer = this.slideVy = 0
    this.faceForward()
    // 爬起來時面向該去的方向，不會對著同一棵樹
    this.heading = this.guide(this.follow(false)).heading
    this.speed = 7
    this.invulnerable = 2
    this.events.push({ type: 'recover' })
  }
}
