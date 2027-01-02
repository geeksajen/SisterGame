import * as THREE from 'three'
import { Alight } from './alight'
import { Ascent } from './ascent'
import type { BoardId } from './carve'
import type { Challenge } from './challenge'
import type { Gear } from './duel'
import { finaleOf } from './finale'
import { Crowd, type CrowdLevel } from './crowd'
import { FreeRide } from './freeride'
import { rehearse } from './entrance'
import { actOf, leadRoute, lineOf } from './host'
import { NING } from './outfits'
import { Lesson } from './lesson'
import { Lobby } from './lobby'
import { boardingOf, indoorsOf, MountainRider, type RideState, type Rival } from './mountain-rider'
import type { Route } from './ghost'
import type { Shade } from './view/ghost'
import { LEVEL_RANK, type Dock, type Entry, type Level, type Resort, type Run, type Start, type Way } from './resort'
import type { Outfit } from './outfits'
import type { Leap, Spot } from './ride-log'
import type { Door } from './rooms'
import type { Rider, Stage } from './rider'
import type { JumpMode, Stance } from './skater'
import { clamp, lerp } from './terrain'
import { lanternsOf, lookOf, nightOf, type ThemeId } from './themes'
import { rideCoins } from './wages'
import type { Atmosphere } from './view/atmosphere'
import type { Snowfall } from './view/effects'
import { FinaleView } from './view/finale'
import type { Frame } from './view/podium'
import { LobbyView } from './view/lobby'
import { MountainView } from './view/mountain'
import { Wildlife, type Species } from './wildlife'

export interface RideResult {
  startId: string
  start: string
  /** 賺到幾枚金幣 */
  coins: number
  time: number
  best: number
  isBest: boolean
  /** 時速（公里） */
  topSpeed: number
  distance: number
  runs: string[]
  tricks: number
  /** 平均時速（公里） */
  average: number
  /** 沿路的海拔與速度 */
  track: readonly Spot[]
  topSpeedAt: number
  /** 最陡的地方（度） */
  steepest: { degrees: number; at: number }
  farthest: Leap | null
  /** 在每種難度上滑了幾公尺 */
  share: Readonly<Record<Level | 'off', number>>
  /** 分段時間，最後一項是抵達終點的時間 */
  trace: number[]
  /** 有禮貌地繞過幾個人、撞到幾次；清場時為 null */
  manners: { passed: number; bumps: number } | null
  /** 遇到幾隻動物 */
  animals: Readonly<Record<Species, number>>
  /** 在樹林裡找到的小發現 */
  found: readonly string[]
  /** 這一趟在和哪位朋友比；沒有的話是 null */
  rival: Challenge | null
  /** 從雪道中途出發的，不算最佳時間 */
  midway: boolean
}

/** 地圖鏡頭往下看的斜度：每退一公尺升高多少 */
const MAP_TILT = 0.58
/** 又長又平的山從側面看會擠成一條，要從更高的地方往下看 */
const FLAT_MAP_TILT = 1.3
/** 落差不到南北長度的這個比例，就算又長又平 */
const FLAT = 0.2
/** 地圖四周至少留多少像素，編號才不會貼邊 */
const MAP_MARGIN = 44
/** 看地圖時，至少看得到多遠（公尺） */
const MAP_FAR = 16000
const TURN_LIMIT = 1.15
/** 地圖靠近一個起點時，至少退這麼遠（公尺），短的滑道旁邊才看得到山；以及每秒飛過去幾成 */
const MAP_NEAR = 1100
const MAP_FLY = 4.5
/** 靠近看時上下留多少像素，剛好放得下選好的編號 */
const SHOT_MARGIN = 28

/** 雪道的牌子從離下車處多遠（公尺）開始看得到，以及出發後留幾秒：下車的路上已經看過了，就短一點 */
const FORESEE = 45
const LINGER = 5
const LINGERED = 2
/** 離入口這麼近（公尺）才換雪道，就先滑到入口再轉過去 */
const CLOSE = 12
/** 一趟的前幾秒滑到哪一條，就記得是那一條 */
const SETTLED = 10
/** 下車的時機抓得準，出發時多給的速度（公尺／秒） */
const SPRING = 3
/** 下車後這麼短的時間內按的，不算是要跳過（秒） */
const LATE = 0.4
/** 搭車離山上還有這麼遠時，先請站在雪道入口的人讓開；等看得到才讓，人會憑空不見 */
const AFAR = 95

/** 首頁的開場，離滑過的地方多近的人要讓開（公尺） */
const MARGIN = 14

/** 小甯說話的泡泡有多高（像素） */
const BUBBLE = 48

/** 真實雪場：立體地圖選起點，自由滑到山腳，再搭纜車上山接著滑。 */
export class ResortMode {
  readonly resort: Resort
  readonly rider: MountainRider
  sky: ThemeId = 'ice'
  /** 正在坐的纜車；在滑雪時為 null */
  ascent: Ascent | null = null
  /** 剛下車，正滑去雪道的入口；其他時候為 null */
  alight: Alight | null = null
  /** 正在飯店裡走路；在外面時為 null */
  lobby: Lobby | null = null
  /** 雪場裡的其他人；清場時為 null。搭車上山後還是同一群人 */
  crowd: Crowd | null = null
  /** 山上的動物；不管人潮選哪一種都有 */
  wildlife: Wildlife | null = null
  /** 第一趟的教學，到山上再出發就結束；沒有在教的時候為 null */
  lesson: Lesson | null = null
  private lastResult: RideResult | null = null
  private cut = 0
  /** 雪道的牌子：現在要滑哪一條、左右是不是還按著，以及出發後還留幾秒。只是提示，遊戲不會停下來 */
  private fork: { ways: Way[]; at: number; steer: number; left: number } | null = null
  /** 坐車時選好的雪道 */
  private wish: Run | null = null
  /** 要跟朋友比的那一趟怎麼滑的；沒選過雪道就先帶去同一條 */
  lead: Route | null = null
  /** 指定要站在哪一條的入口，朋友分享的雪道就是；平常是 null */
  entry: Entry | null = null
  /** 剛下車時，入口已經先讓開了 */
  private get berth() { return this.landed ? 14 : 45 }
  /** 搭著哪一班車上來的，以及出發時要多給多少速度 */
  private landed: Ascent | null = null
  private spring = 0
  /** 每個起點上次滑了哪一條，再來時就先帶去那裡 */
  private readonly favourites = new Map<Start, Run>()
  /** 畫面剛跳到別的地方，周圍的細節要立刻補齊 */
  private jumped = false
  private readonly view: MountainView
  private readonly stage: Stage
  /** 飯店裡面；沒有飯店的雪場為 null */
  private readonly room: LobbyView | null
  /** 滑完一趟，轉過來揮手的人；這時滑行停在原地，其他人和動物先收起來，才不會擋在前面 */
  finale: FinaleView | null = null
  private offstage: { crowd: Crowd | null; wildlife: Wildlife | null } | null = null
  private frame: Frame | null = null
  /** 滑完時要上場的人：自己，以及一起滑的朋友；出發時決定 */
  cast: { me: Gear; mate: Gear | null } | null = null
  /** 剛走進飯店，要先畫一次窗外的山 */
  private peek = false
  private readonly camera = new THREE.PerspectiveCamera(32, 1, 20, MAP_FAR)
  /** 地圖轉到哪個角度，0 是從山腳正面看 */
  private turn = 0
  private turnTo = 0
  /** 地圖上一定要看得到的點：起點和每條雪道 */
  private readonly framed: THREE.Vector3[]
  /** 整座山的中央，地圖鏡頭對著這裡 */
  private readonly centre: THREE.Vector3
  private readonly tilt: number
  /** 地圖正靠近看哪裡：要放進畫面的點、中央，以及從哪個方向看（從山腳往上看）；看整座山時是 null */
  private shot: { spots: THREE.Vector3[]; centre: THREE.Vector3; facing: number } | null = null
  /** 地圖鏡頭上一幀在哪裡；flying 時慢慢移過去，其他時候（電腦選起點、剛打開大地圖）直接到位 */
  private readonly last = { at: new THREE.Vector3(), back: 0, facing: 0 }
  private flying = false
  private readonly at = new THREE.Vector3()

  /** 剛建立時只有空殼，要把 grow() 做完才有山。 */
  constructor(stage: Stage, resort: Resort) {
    this.resort = resort
    this.stage = stage
    const stand = (x: number, z: number) => new THREE.Vector3(x, resort.heightAt(x, z), z)
    this.framed = [...resort.starts.map((s) => stand(s.x, s.z)), ...resort.runs.flatMap((run) => run.path.map(([x, z]) => stand(x, z)))]
    const box = new THREE.Box3().setFromPoints(this.framed), size = box.getSize(new THREE.Vector3())
    this.centre = box.getCenter(new THREE.Vector3())
    this.tilt = size.y < size.z * FLAT ? FLAT_MAP_TILT : MAP_TILT
    this.view = new MountainView(stage.scene, stage.materials, resort)
    this.room = resort.hotel && new LobbyView(stage.materials, resort.hotel.name)
    this.rider = new MountainRider(stage, resort, new FreeRide(resort, resort.starts[0], 'instant'))
    this.hide()
  }

  /** 給比較慢的電腦：遠處的樹少畫一些。 */
  set sparse(v: boolean) { this.view.sparse = v }

  /** 分段把整座山蓋出來。 */
  grow() { return this.view.grow() }
  compile(renderer: THREE.WebGLRenderer, scene: THREE.Scene) {
    const { view, room, camera, stage: { ghost, host } } = this
    return Promise.all([view.compile(renderer, scene, camera), ghost.compile(renderer, scene, camera), host.compile(renderer, scene, camera), room?.compile(renderer)])
  }
  /** board 是玩家選的雪板：滑單板時的樣子，以及飯店架子上放的那一塊。 */
  wear(outfit: Outfit, board: BoardId) {
    this.rider.wear(outfit)
    this.rider.deck = board
    this.room?.wear(outfit, board)
  }

  hide() {
    this.dropFinale()
    this.lobby = null
    this.view.visible = false
    this.view.focus(null)
    this.rider.hide()
    this.partWays()
  }

  /** 不再留著這座雪場時呼叫。 */
  dispose() {
    this.dropFinale()
    this.view.dispose()
    this.room?.dispose()
    this.rider.dispose()
  }

  /** 顯示整座山，準備選起點。 */
  showMap() {
    this.dropFinale()
    this.lobby = null
    this.view.visible = this.view.mapped = true
    this.view.focus(null)
    this.rider.hide()
    this.partWays()
    this.shot = null
    this.flying = false
  }

  /** stance 是滑單板時哪隻腳在前，雙板是 null。rival 是拿來比較快慢的一趟，ghost 是要一起滑的影子；從地圖出發時 fresh 為 true，換一批新的人。 */
  begin(start: Start, stance: Stance | null, jumpMode: JumpMode, crowd: CrowdLevel, fresh: boolean, rival: Rival | null = null, ghost: Shade | null = null) {
    this.dropFinale()
    this.view.visible = true
    this.view.mapped = false
    this.view.greet(null)
    this.ascent = this.alight = this.lobby = this.lesson = this.lastResult = this.fork = null
    this.spring = 0
    const sim = new FreeRide(this.resort, start, jumpMode)
    sim.stance = stance
    if (crowd === 'empty') this.crowd = null
    else if (fresh || this.crowd?.level !== crowd) this.crowd = new Crowd(this.resort, crowd, (Math.random() * 2 ** 31) | 0)
    this.crowd?.clear(sim.x, sim.z, this.berth)
    sim.crowd = this.crowd
    if (fresh || !this.wildlife) this.wildlife = new Wildlife(this.resort, (Math.random() * 2 ** 31) | 0)
    if (!this.landed) this.wildlife.clear(sim.x, sim.z)
    sim.wildlife = this.wildlife
    // 從地圖或首頁出發的，直接站在要滑的那條
    const ways = this.landed ? [] : this.resort.waysFrom(start)
    if (this.entry) {
      sim.standAt(this.entry.way)
      sim.leave()
      sim.midway = this.entry.midway ? this.entry.way.run : null
      const { into } = this.entry
      sim.bound = this.resort.groves.find((g) => g === into) ?? null
      sim.toPark = this.resort.parks.find((p) => p.run === into)?.run ?? null
      this.crowd?.clear(sim.x, sim.z, this.berth)
      this.wildlife.clear(sim.x, sim.z)
    } else if (ways.length > 1) {
      sim.standAt(this.usual(ways, start))
      sim.leave()
    }
    this.rider.reset(sim, rival)
    this.partWays()
    this.stage.ghost.begin(ghost)
    this.jump()
  }

  /** 影子和小甯都不跟了。 */
  private partWays() {
    this.stage.ghost.begin(null)
    this.stage.host.begin(null)
    this.led = null
  }
  /** 小甯要帶的路，在首頁就先準備好；guiding 是一路帶到山腳，moved 是跟著玩家換過雪道，不用再招呼一次 */
  private led: { route: Route | null; guiding: boolean; run: Run; since: number; moved?: boolean } | null = null
  /** 小甯照準備好的路滑出去；from 是她現在站的地方。 */
  private sendHost(route: Route, from: { x: number; z: number; turned: number }) {
    const { sim: { stance }, deck } = this.rider, { host } = this.stage
    host.begin({ name: '', outfit: NING, board: stance ? deck : null, stance, route, together: true, halts: true, guides: true })
    host.depart(from)
  }
  /** 教學時玩家滑到旁邊另一條雪道，小甯也跟過去，才不會把人丟下。 */
  private followAlong(dt: number) {
    const { led, rider: { sim: { safe, finished } }, stage: { host } } = this, { friend } = host
    if (!led?.guiding || !friend || finished) return
    led.since = safe.run === led.run ? 0 : led.since + dt
    if (led.since < 1) return
    Object.assign(led, { run: safe.run, since: 0, moved: true })
    const route = leadRoute(this.resort, safe, true)
    if (route) this.sendHost(route, { x: friend.now.x, z: friend.now.z, turned: 0 })
  }
  /** 小甯現在說哪一句話，以及放在畫面上哪裡。 */
  get spoken() {
    const { rider: { camera }, finale, stage: { host } } = this
    if (!this.led?.guiding || this.lobby) return null
    const line = finale ? 'bye' : this.led.moved ? null : host.lineOf(lineOf), at = line && (finale ? finale.over(camera) : host.tag(camera))
    // 畫面小的時候頭上放不下泡泡，會蓋到標題，就只揮手
    if (finale && at && this.frame && at.y - BUBBLE < this.frame.top) return null
    return line && at ? { line, x: at.x, y: at.y } : null
  }

  /** 站在起點等著，當首頁的背景；setOff 之後直接從這裡出發。hosted 是由小甯站在那裡邀請。要先 begin。 */
  wait(lesson: boolean, hosted = false) {
    this.lesson = lesson ? new Lesson() : null
    // 第一次玩的人還在學轉彎，滑出去了就帶回來
    this.rider.sim.roams = !lesson
    this.rider.wait(!lesson, hosted)
    // 自己就是小甯的話，平常不用再請一個出來送
    if (hosted && (lesson || this.rider.wearing !== NING)) this.led = { route: leadRoute(this.resort, this.rider.sim.safe, lesson), guiding: lesson, run: this.rider.sim.safe.run, since: 0 }
    // 出發時鏡頭是接著轉過去的，不用閃白
    this.cut = 0
  }
  /** 首頁的開場：人先壓彎滑過，再滑進起點。要先 wait。 */
  enter() {
    const { rider, rider: { sim }, resort, crowd } = this, { heading } = resort.pointOn(sim.safe.run, sim.safe.along)
    const shot = rehearse(resort, { ...sim.safe, heading }, sim.start, sim.stance)
    for (const { x, z } of shot?.passes ?? []) crowd?.clear(x, z, MARGIN)
    resort.below = sim.below
    rider.enter(shot?.stunt ?? null)
  }
  /** 從朋友分享的連結來：不站著等，直接滑出去，路邊立著朋友的牌子。要先 begin。 */
  slideIn(name: string) {
    const { run, along } = this.rider.sim.safe
    this.view.greet(name, run, along)
    this.cut = 0
  }
  /** 還沒選過板子的人從朋友分享的連結來：滑雙板和滑單板的兩個人站在入口，等玩家選。要先 begin。 */
  line(name: string, stance: Stance) {
    this.slideIn(name)
    this.rider.line(stance)
  }
  setOff() {
    const { led } = this, from = this.rider.setOff(!!led?.route)
    if (led?.route && from) this.sendHost(led.route, from)
    if (!this.lesson) this.offer()
  }
  /** 從車上下來，滑到雪道的入口；沒有剛下車就直接出發。要先 begin。 */
  dismount() {
    const { landed, rider, resort } = this, { start } = rider.sim
    this.landed = null
    if (!landed) {
      this.offer()
      return
    }
    const ways = resort.waysFrom(start), several = ways.length > 1
    const way = several ? ways.find(({ run }) => run === this.wish) ?? this.usual(ways, start, landed.dock) : { run: start.run, along: start.along, heading: 0 }
    this.wish = null
    this.alight = new Alight(resort, landed.dock, way, !!landed.timed)
    if (several) this.show(ways, way)
    this.spring = landed.timed ? SPRING : 0
    this.cut--
    this.jumped = false
    if (landed.dock.door) this.jump()
    rider.dismount(this.alight)
  }
  /** 沒有選的時候滑哪一條：朋友滑的、上次滑的，不然就是最簡單的，一樣簡單就挑近的。 */
  private usual(ways: Way[], start: Start, dock?: Dock) {
    const { lead, resort } = this, last = this.favourites.get(start)
    if (lead) {
      const i = Math.max(0, lead.x.findIndex((x, k) => Math.hypot(x - lead.x[0], lead.z[k] - lead.z[0]) > 70))
      const off = ({ run, along }: Way) => Math.min(...Array.from({ length: 30 }, (_, k) => resort.pointOn(run, along + k * 5)).map((p) => Math.hypot(p.x - lead.x[i], p.z - lead.z[i])))
      return ways.reduce((a, b) => (off(b) < off(a) ? b : a))
    }
    const cost = (way: Way) => LEVEL_RANK[way.run.level] * 1000 + (dock ? resort.leadOut(dock, way).length : way.run === start.run ? 0 : 1)
    return ways.find(({ run }) => run === last) ?? ways.reduce((a, b) => (cost(b) < cost(a) ? b : a))
  }
  /** 下車的路上：其他人和動物照常活動，按一下就不等了。 */
  private descend(alight: Alight, dt: number, time: number) {
    const { rider } = this
    // 剛站起來那一下，可能只是按得慢了一點
    if (rider.jumpTapped && alight.time > LATE) alight.skip()
    rider.jumpTapped = false
    this.pick()
    alight.update(dt)
    if (!alight.done) {
      rider.follow(alight)
      this.idle(dt, time)
      return
    }
    this.alight = null
    const { sim } = rider, { x, z } = sim, { way } = alight
    rider.follow(null)
    sim.standAt(way)
    if (!alight.arrived || Math.hypot(sim.x - x, sim.z - z) > 2) {
      rider.settle()
      this.jump()
    }
    this.go()
    if (this.fork) {
      this.fork.left = LINGERED
      // 到了入口前面才換的
      if (this.fork.ways[this.fork.at] !== way) this.swing(this.fork.ways[this.fork.at])
    }
    rider.toastsChanged = true
    rider.animate(dt, time, lookOf(this.sky))
  }
  /** 滑出去；下車的時機抓得準就快一點。 */
  private go() {
    const { sim } = this.rider
    sim.leave()
    sim.speed += this.spring
    this.spring = 0
  }
  /** 讓開一個起點的每個入口，出發時前面才沒有人。 */
  private makeRoom(start: Start) {
    for (const { run, along } of this.resort.waysFrom(start)) {
      const { x, z } = this.resort.pointOn(run, along)
      this.crowd?.clear(x, z)
      this.wildlife?.clear(x, z)
    }
  }
  /** 出發了：有兩條以上的雪道，就讓牌子留幾秒，可以改滑別條。要先 begin。 */
  offer() {
    const { rider: { sim }, resort } = this, ways = resort.waysFrom(sim.start), way = ways.find(({ run }) => run === sim.safe.run)
    // 已經說好要去哪片樹林或 PARK 了，就不用再選
    if (ways.length < 2 || !way || sim.bound || sim.toPark) return
    this.makeRoom(sim.start)
    this.show(ways, way)
    sim.leave()
  }
  private show(ways: Way[], way: Way) {
    // 還按著的不算，要重新按
    this.fork = { ways, at: ways.indexOf(way), steer: this.rider.readInput().steer, left: LINGER }
    this.rider.toastsChanged = true
  }
  /** 改滑第 at 條；沒有牌子的話回傳 false。 */
  choose(at: number) {
    const { fork, alight } = this, way = fork?.ways[at]
    if (!fork || !way) return false
    this.rider.toastsChanged = true
    if (at === fork.at && (alight || this.ascent)) return true
    fork.at = at
    if (alight) {
      const { x, z } = this.resort.pointOn(way.run, way.along + 8)
      if (alight.left > CLOSE || Math.hypot(alight.x - x, alight.z - z) > CLOSE * 1.5) alight.turnTo(way)
    } else if (!this.ascent) this.swing(way)
    return true
  }
  /** 已經滑出去了才換：轉得過去就轉，入口離得遠就跳接過去重新出發。 */
  private swing(way: Way) {
    const { rider, rider: { sim } } = this
    if (sim.turnTo(way.run)) return
    sim.standAt(way)
    sim.leave()
    rider.settle()
    this.jump()
  }
  /** 還沒出發時，左右也可以換一條。 */
  private pick() {
    const { fork } = this, { steer } = this.rider.readInput()
    if (!fork) return
    if (steer && steer !== fork.steer) this.choose(clamp(fork.at + steer, 0, fork.ways.length - 1))
    fork.steer = steer
  }
  /** 滑出去以後：亮著的是腳下那條，過幾秒牌子就收起來；記得實際滑了哪一條。 */
  private settleIn(dt: number) {
    const { fork, rider, rider: { sim } } = this
    if (sim.time < SETTLED && sim.run && sim.run !== this.favourites.get(sim.start) && this.resort.waysFrom(sim.start).some(({ run }) => run === sim.run)) this.favourites.set(sim.start, sim.run)
    if (!fork) return
    fork.left -= dt
    const at = fork.ways.findIndex(({ run }) => run === sim.run)
    if (at >= 0 && at !== fork.at) {
      fork.at = at
      rider.toastsChanged = true
    }
    if (fork.left > 0 && !sim.crash) return
    this.fork = null
    rider.toastsChanged = true
  }
  /** 等待出發時，其他人和動物照常活動。 */
  idle(dt: number, time: number) {
    const { rider, crowd, wildlife } = this
    crowd?.update(dt, rider.sim)
    wildlife?.update(dt, rider.sim, null, crowd?.near)
    rider.animate(dt, time, lookOf(this.sky))
  }

  /** 把山借給競速練習：清場，也沒有動物。 */
  lend() {
    this.dropFinale()
    this.view.visible = true
    this.view.mapped = false
    this.ascent = this.alight = this.lobby = this.crowd = this.wildlife = null
    this.rider.hide()
    this.jumped = true
  }

  /** 滑到一半打開或收起大地圖；滑道線只在地圖上顯示。 */
  unfold(open: boolean) {
    this.view.mapped = open
    if (open) {
      this.turn = this.turnTo = 0
      this.shot = null
      this.flying = false
    }
  }

  /** 滑完一趟，過了歡呼的時間：鏡頭跳到坡下，看人轉過來揮手。收起來以後回到原本的地方。 */
  private present() {
    const { rider, rider: { sim }, resort, stage, cast } = this
    if (!cast) return
    const spot = finaleOf(resort, sim.x, sim.z, sim.run ?? sim.visited.at(-1) ?? null)
    this.finale = new FinaleView(stage.scene, stage.materials, resort, spot, cast.me, cast.mate ?? (this.led?.guiding ? { ...cast.me, name: '', outfit: NING } : null), !!this.led?.guiding)
    this.offstage = { crowd: this.crowd, wildlife: this.wildlife }
    this.crowd = this.wildlife = null
    rider.release()
    rider.skier.root.visible = false
    stage.ghost.hide()
    stage.host.hide()
    stage.spray.clear()
    this.film()
    this.jump()
  }
  /** 收起來，留在山腳自己滑。 */
  fold(folded: boolean) {
    this.rider.folded = folded
    if (!folded || !this.finale) return
    this.dropFinale()
    this.rider.skier.root.visible = true
    this.rider.settle()
    this.jump()
  }
  private dropFinale() {
    if (!this.finale) return
    this.finale.dispose()
    this.finale = null
    Object.assign(this, this.offstage)
    this.offstage = null
    this.rider.camera.clearViewOffset()
  }
  /** 介面量好標題和票中間剩下哪裡以後呼叫。 */
  frameFinale(frame: Frame) {
    this.frame = frame
    this.film()
  }
  private film() {
    const { frame } = this, fits = frame?.width === innerWidth && frame.height === innerHeight
    this.finale?.film(this.rider.camera, fits ? frame : { left: 0, right: innerWidth, top: innerHeight * 0.2, bottom: innerHeight * 0.6, width: innerWidth, height: innerHeight })
  }

  /** 坐上旁邊的纜車；滑完一趟以後離得遠也直接帶過去。 */
  board() {
    const dock = this.rider.exit ?? this.rider.sim.dock
    if (this.ascent || this.alight || this.lobby || !dock) return false
    this.dropFinale()
    this.fork = null
    this.ascent = new Ascent(dock)
    this.rider.board()
    this.partWays()
    this.jump()
    return true
  }

  /** 走進旁邊的飯店；已經在飯店裡就用旁邊的東西：過門、坐下、躺下、睡覺、泡溫泉。沒有事可做時回傳 false。 */
  visit() {
    const { rider, lobby, stage: { audio } } = this
    if (this.ascent || this.alight) return false
    if (!lobby) {
      if (!rider.sim.atHotel) return false
      this.lobby = new Lobby()
      this.peek = true
      rider.hide()
      this.stage.ghost.hide()
      this.stage.host.hide()
      this.room!.enter(this.lobby)
      this.crossed()
      return true
    }
    const offer = lobby.act()
    if (!offer) return false
    if (offer.do === 'door') this.pass(lobby, offer.door)
    else {
      // 按著方向鍵走過來的，要重新按才算起身
      rider.release()
      if (offer.do === 'sleep') audio.lullaby()
      else if (offer.perch.how === 'soak') audio.splash()
      else audio.rustle()
    }
    return true
  }
  /** 走過飯店裡的一扇門；大門通到外面。 */
  private pass(lobby: Lobby, { to }: Door) {
    if (to === 'outside') {
      this.lobby = null
      this.rider.sim.leaveHotel()
      this.rider.settle()
    } else {
      lobby.enter(to)
      this.room!.enter(lobby)
    }
    this.crossed()
  }
  private crossed() {
    // 按著的方向鍵在門的另一邊意思不同，要重新按
    this.rider.release()
    this.stage.audio.door()
    this.jump()
  }

  /** 前進一幀；纜車到站時回傳要從哪裡接著滑。 */
  advance(dt: number, time: number): Start | null {
    const { rider, ascent } = this
    const look = lookOf(this.sky)
    if (this.lobby) {
      this.stroll(this.lobby, dt, time)
      return null
    }
    if (this.alight) {
      this.descend(this.alight, dt, time)
      return null
    }
    if (this.finale) {
      rider.jumpTapped = false
      this.finale.update(dt, nightOf(look))
      this.film()
      return null
    }
    if (!ascent) {
      const input = rider.readInput()
      rider.sim.update(dt, input)
      if (!rider.sim.finished && this.lesson?.update(dt, input, rider.sim)) this.stage.audio.polite()
      rider.jumpTapped = false
      this.settleIn(dt)
      rider.handleEvents()
      rider.animate(dt, time, look)
      this.stage.ghost.lanterns = this.stage.host.lanterns = lanternsOf(look)
      this.stage.ghost.update(dt, time, this.resort, rider.sim, nightOf(look))
      this.followAlong(dt)
      const { host } = this.stage
      host.show(this.led ? actOf(this.led.guiding ? this.lesson?.state ?? null : null, this.led.guiding ? host.friend : null, rider.sim.finished) : null)
      host.update(dt, time, this.resort, rider.sim, nightOf(look))
      if (rider.sim.indoors) this.visit()
      else if (rider.exit && !rider.folded) this.present()
      return null
    }
    const { shot, left } = ascent
    if (rider.jumpTapped) ascent.press()
    rider.jumpTapped = false
    ascent.update(dt)
    if (left > AFAR && ascent.left <= AFAR) this.makeRoom(ascent.dock.start)
    // 快到站了，先看看有哪些雪道
    if (!this.fork && ascent.left < FORESEE) {
      const { start } = ascent.dock, ways = this.resort.waysFrom(start)
      if (ways.length > 1) this.show(ways, this.usual(ways, start, ascent.dock))
    }
    this.pick()
    this.crowd?.update(dt, ascent.car)
    this.wildlife?.update(dt, ascent.car, null, this.crowd?.near)
    if (ascent.done) {
      this.landed = ascent
      this.wish = this.fork && this.fork.ways[this.fork.at].run
      return ascent.dock.start
    }
    if (ascent.shot !== shot) this.jump()
    rider.animateAscent(ascent, dt, time, look)
    return null
  }

  /** 在飯店裡走路和休息。 */
  private stroll(lobby: Lobby, dt: number, time: number) {
    const { rider, room, stage: { audio } } = this
    const before = Math.floor(lobby.stride), grounded = lobby.y === 0
    lobby.update(dt, rider.readInput())
    rider.jumpTapped = false
    if (Math.floor(lobby.stride) !== before) audio.step()
    if (grounded && lobby.y > 0) audio.jump()
    // 每個地方有自己的聲音：壁爐偶爾劈啪一聲、小鳥叫、溫泉的水滴
    const { id } = lobby.room
    if (id === 'lobby' && Math.random() < dt * 2.4) audio.crackle()
    if (id === 'bird' && !lobby.asleep && Math.random() < dt * 0.3) audio.chirp()
    if (id === 'onsen' && Math.random() < dt * 5) audio.drip()
    room!.animate(lobby, dt, time, rider.held.has('look'))
    if (lobby.passed) this.pass(lobby, lobby.passed)
  }

  /** 畫面跳接到新的地方。 */
  private jump() {
    this.cut++
    this.jumped = true
    this.rider.toastsChanged = true
  }

  /** 玩家在哪裡、面向哪邊，給小地圖用。 */
  get whereabouts() { return this.ascent?.car ?? this.rider.sim }

  snapshot(): RideState {
    const { ascent, rider } = this
    const state = rider.snapshot()
    return {
      ...state, cut: this.cut, result: this.lastResult,
      beginner: !!this.lesson, teaching: !!this.lesson && !this.lesson.over && !rider.sim.finished, lesson: rider.sim.finished ? null : this.lesson?.state ?? null,
      altitude: ascent ? Math.round(this.resort.base + ascent.car.y) : state.altitude,
      fork: this.fork && { ways: this.fork.ways.map(({ run }) => ({ name: run.name, level: run.level })), at: this.fork.at },
      ascent: ascent && { ...boardingOf(ascent.dock), progress: ascent.progress, cue: !ascent.near ? null : ascent.timed !== null || ascent.dock.lift.kind === 'gondola' ? 'done' : ascent.now ? 'now' : 'ready' },
      onward: ascent || this.alight || this.lobby ? null : state.onward,
      alighting: !!this.alight,
      lobby: this.lobby && indoorsOf(this.lobby, this.resort.hotel!.name),
    }
  }

  /** 地圖飛到一個起點前面，看得到從那裡一路滑到山腳；null 是退回去看整座山。 */
  aimMap(start: Start | null) {
    this.turnTo = 0
    if (!start) {
      this.shot = null
      return
    }
    const stand = (x: number, z: number) => new THREE.Vector3(x, this.resort.heightAt(x, z), z)
    this.flying = true
    const legs = this.resort.routesFrom(start), spots = [stand(start.x, start.z), ...legs.flatMap((l) => l.path.map(([x, z]) => stand(x, z)))]
    const low = spots.reduce((a, b) => (b.y < a.y ? b : a))
    this.shot = { spots, centre: new THREE.Box3().setFromPoints(spots).getCenter(new THREE.Vector3()), facing: Math.atan2(low.z - start.z, low.x - start.x) }
  }

  /** 大地圖靠近看一段路，路的起點在上面；whole 是改看整座山。fly 是 false 就直接到位。 */
  aimPath(path: { x: number; z: number }[], whole: boolean, fly: boolean) {
    this.turnTo = 0
    if (!fly) this.turn = 0
    this.flying = fly
    const spots = whole ? this.framed : path.map(({ x, z }) => new THREE.Vector3(x, this.resort.heightAt(x, z), z))
    const centre = new THREE.Box3().setFromPoints(spots).getCenter(new THREE.Vector3()), a = path[0], b = path[path.length - 1]
    this.shot = { spots, centre, facing: whole ? this.roomiest(centre, b.x - a.x, b.z - a.z) : Math.atan2(b.z - a.z, b.x - a.x) }
  }
  /** 直的畫面裡，從哪個方向看整座山最窄，才放得最大；兩頭一樣窄，選這一趟（往 dx、dz）在畫面上往下滑的那一頭。橫的畫面照原本的方向。 */
  private roomiest(centre: THREE.Vector3, dx: number, dz: number) {
    if (innerWidth >= innerHeight) return 0
    let best = 0, least = Infinity
    for (let i = 0; i < 18; i++) {
      const angle = (i * Math.PI) / 18
      let low = Infinity, high = -Infinity
      for (const s of this.framed) {
        const across = (s.z - centre.z) * Math.cos(angle) - (s.x - centre.x) * Math.sin(angle)
        low = Math.min(low, across)
        high = Math.max(high, across)
      }
      if (high - low < least) [best, least] = [angle, high - low]
    }
    return dx * Math.cos(best) + dz * Math.sin(best) < 0 ? best + Math.PI : best
  }

  /** 拖曳地圖時左右轉動。 */
  turnMap(amount: number) { this.turnTo = clamp(this.turnTo + amount, -TURN_LIMIT, TURN_LIMIT) }

  /** 雪地上某個位置在地圖畫面上的哪裡，單位是像素。 */
  project({ x, z }: { x: number; z: number }) {
    this.at.set(x, this.resort.heightAt(x, z) + 12, z).project(this.camera)
    return { x: ((this.at.x + 1) / 2) * innerWidth, y: ((1 - this.at.y) / 2) * innerHeight }
  }

  /** 剛過終點線時結算一次；best 是這個起點之前的最佳時間，rival 是正在比的朋友。 */
  settle(best: number | undefined, rival: Challenge | null): RideResult | null {
    const { sim } = this.rider
    if (sim.finishTime === null || this.lastResult) return null
    const time = sim.finishTime, { log } = sim
    this.lastResult = {
      startId: sim.start.id, coins: rideCoins(log.track[0].altitude - log.track.at(-1)!.altitude), start: sim.midway?.name ?? sim.start.name, time, best: Math.min(best ?? Infinity, time), isBest: !sim.midway && (best === undefined || time < best), midway: !!sim.midway,
      topSpeed: Math.round(log.fastest.speed * 3.6), topSpeedAt: log.fastest.at, average: Math.round((sim.travelled / time) * 3.6), distance: Math.round(sim.travelled),
      runs: [...new Set(sim.visited.map((r) => r.name))], tricks: sim.tricks, track: log.track,
      steepest: { degrees: Math.round(THREE.MathUtils.radToDeg(Math.atan(log.steepest.grade))), at: log.steepest.at },
      farthest: log.farthest, share: log.share, manners: sim.crowd && { passed: sim.passed, bumps: sim.bumps }, animals: { ...sim.met }, found: [...sim.found],
      rival, trace: [...log.marks, time].map((t) => Math.round(t * 10) / 10),
    }
    return this.lastResult
  }

  /** cover 是面板和瀏海在四邊佔掉的像素，整座山會放進剩下的空間。 */
  drawMap(renderer: THREE.WebGLRenderer, scene: THREE.Scene, atmosphere: Atmosphere, time: number, dt: number, cover: { left: number; right: number; bottom: number; top: number }) {
    this.turn += (this.turnTo - this.turn) * (1 - Math.exp(-10 * dt))
    const { camera } = this
    camera.aspect = innerWidth / Math.max(1, innerHeight)
    const { spots, centre, facing } = this.shot ?? { spots: this.framed, centre: this.centre, facing: 0 }
    const { last } = this, near = this.flying ? 1 - Math.exp(-MAP_FLY * dt) : 1
    // 轉比較近的那一邊
    last.facing += Math.atan2(Math.sin(facing - last.facing), Math.cos(facing - last.facing)) * near
    const angle = last.facing + this.turn
    const outward = new THREE.Vector3(Math.cos(angle), this.tilt, Math.sin(angle)).normalize()
    this.at.copy(centre)
    camera.position.copy(this.at).add(outward)
    camera.lookAt(this.at)
    const far = Math.max(this.shot ? MAP_NEAR : 0, this.fit(spots, innerWidth - cover.left - cover.right, innerHeight - cover.bottom - cover.top, this.shot ? SHOT_MARGIN : MAP_MARGIN))
    const back = last.back = lerp(last.back, far, near)
    this.at.copy(last.at.lerp(centre, near))
    camera.position.copy(this.at).addScaledVector(outward, back)
    // 直拿手機時留給山的空間小，鏡頭會退得更遠；山後面 9 公里以外全是霧，不用畫
    camera.far = Math.max(MAP_FAR, back + 9000)
    camera.setViewOffset(innerWidth, innerHeight, (cover.right - cover.left) / 2, (cover.bottom - cover.top) / 2, innerWidth, innerHeight)
    atmosphere.haze = back * 0.95
    atmosphere.mist = 0
    this.paint(renderer, scene, atmosphere, camera, this.at, time)
  }

  /** 鏡頭照目前的方向要退多遠，這些點才放得進這麼大的空間；margin 是上下留的像素。 */
  private fit(spots: THREE.Vector3[], width: number, height: number, margin: number) {
    const pixel = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) / (Math.max(1, innerHeight) / 2)
    const wide = pixel * Math.max(40, width / 2 - MAP_MARGIN), tall = pixel * Math.max(40, height / 2 - margin)
    const facing = this.camera.quaternion.clone().invert(), p = new THREE.Vector3()
    return spots.reduce((back, spot) => {
      p.copy(spot).sub(this.at).applyQuaternion(facing)
      return Math.max(back, p.z + Math.max(Math.abs(p.x) / wide, Math.abs(p.y) / tall))
    }, 0)
  }

  drawRide(renderer: THREE.WebGLRenderer, scene: THREE.Scene, atmosphere: Atmosphere, snowfall: Snowfall, time: number) {
    if (this.lobby) {
      this.drawLobby(renderer, scene, atmosphere, time)
      return
    }
    this.shoot(renderer, scene, atmosphere, snowfall, this.rider, this.finale?.focus ?? this.whereabouts, time)
  }

  /** 鏡頭要跳到很遠的地方：下一次畫的時候，附近的細節一次補齊。 */
  leap() { this.jumped = true }
  /** 從這位玩家的鏡頭看出去；me 是要畫得最仔細的地方，size 是畫多大，平常是整個視窗。 */
  shoot(renderer: THREE.WebGLRenderer, scene: THREE.Scene, atmosphere: Atmosphere, snowfall: Snowfall, rider: Rider, me: { x: number; y: number; z: number }, time: number, size = { width: innerWidth, height: innerHeight }) {
    const { camera } = rider
    rider.setAspect(size.width / Math.max(1, size.height))
    this.view.focus(me, this.jumped)
    this.jumped = false
    atmosphere.haze = 260
    atmosphere.mist = rider.mist
    snowfall.update(time, camera, renderer.domElement.height, this.rider.roofed)
    this.paint(renderer, scene, atmosphere, camera, this.at.set(me.x, me.y, me.z), time, size)
  }

  /** 飯店裡面是另一個場景。窗外是走進來那一刻，從飯店看出去的雪場。 */
  private drawLobby(renderer: THREE.WebGLRenderer, scene: THREE.Scene, atmosphere: Atmosphere, time: number) {
    const room = this.room!, look = lookOf(this.sky)
    if (this.peek) {
      this.peek = false
      const { x, z, heading } = this.resort.hotel!
      this.at.set(x, this.resort.heightAt(x, z), z)
      atmosphere.haze = 260
      atmosphere.mist = 0
      room.photograph(renderer, this.at, heading, (camera) => this.paint(renderer, scene, atmosphere, camera, this.at, time))
    }
    room.draw(renderer, look)
  }

  private paint(renderer: THREE.WebGLRenderer, scene: THREE.Scene, atmosphere: Atmosphere, camera: THREE.PerspectiveCamera, focus: THREE.Vector3, time: number, { width, height } = { width: innerWidth, height: innerHeight }) {
    const look = lookOf(this.sky)
    atmosphere.update(look, focus, camera, time)
    this.view.update(time, atmosphere, nightOf(look), focus, this, this.ascent && { lift: this.ascent.dock.lift, along: this.ascent.along })
    renderer.setViewport(0, 0, width, height)
    renderer.setScissorTest(false)
    renderer.render(scene, camera)
  }
}
