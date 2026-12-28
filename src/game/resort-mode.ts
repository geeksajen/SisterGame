import * as THREE from 'three'
import { Alight } from './alight'
import { Ascent } from './ascent'
import type { BoardId } from './carve'
import { CarveRide } from './carve-ride'
import type { Challenge } from './challenge'
import { Crowd, type CrowdLevel } from './crowd'
import { FreeRide } from './freeride'
import { Lesson } from './lesson'
import { Lobby } from './lobby'
import { boardingOf, indoorsOf, MountainRider, type RideState, type Rival } from './mountain-rider'
import type { Level, Resort, Run, Start, Way } from './resort'
import type { Outfit } from './outfits'
import type { Leap, Spot } from './ride-log'
import type { Door } from './rooms'
import type { Rider, Stage } from './rider'
import type { JumpMode, Stance } from './skater'
import { clamp, lerp } from './terrain'
import { lookOf, nightOf, type ThemeId } from './themes'
import type { Atmosphere } from './view/atmosphere'
import type { Snowfall } from './view/effects'
import { LobbyView } from './view/lobby'
import { MountainView } from './view/mountain'
import { Wildlife, type Species } from './wildlife'

export interface RideResult {
  startId: string
  start: string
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
  /** 競速操控時用的雪板，以及轉彎時有多少是乾淨的刻滑 0..1；輕鬆操控時是 null */
  carve: { board: BoardId; clean: number } | null
  /** 這一趟在和哪位朋友比；沒有的話是 null */
  rival: Challenge | null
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

/** 換雪道時移動超過這麼遠（公尺），畫面就跳接 */
const STRIDE = 14
/** 下車的時機抓得準，出發時多給的速度（公尺／秒） */
const SPRING = 3
/** 下車後這麼短的時間內按的，不算是要跳過（秒） */
const LATE = 0.4
/** 搭車離山上還有這麼遠時，先請站在雪道入口的人讓開；等看得到才讓，人會憑空不見 */
const AFAR = 95
/** 上次選的雪道比最近的遠這麼多，下車就先滑到最近的 */
const DETOUR = 14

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
  /** 站在起點選雪道：現在面向哪一條，以及左右和上是不是還按著 */
  private fork: { ways: Way[]; at: number; steer: number; up: boolean } | null = null
  /** 剛下車時，入口已經先讓開了 */
  private get berth() { return this.landed ? 14 : 45 }
  /** 搭著哪一班車上來的，以及出發時要多給多少速度 */
  private landed: Ascent | null = null
  private spring = 0
  /** 每個起點上次選了哪一條，再來時先面向它 */
  private readonly favourites = new Map<Start, Run>()
  /** 畫面剛跳到別的地方，周圍的細節要立刻補齊 */
  private jumped = false
  private readonly view: MountainView
  private readonly stage: Stage
  /** 飯店裡面；沒有飯店的雪場為 null */
  private readonly room: LobbyView | null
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
  /** 地圖鏡頭上一幀在哪裡；flying 時慢慢移過去，其他時候（電腦、滑到一半的大地圖）直接到位 */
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
    const { view, room, camera, stage: { ghost } } = this
    return Promise.all([view.compile(renderer, scene, camera), ghost.compile(renderer, scene, camera), room?.compile(renderer)])
  }
  /** board 是玩家選的雪板：輕鬆操控滑單板時的樣子，以及飯店架子上放的那一塊。 */
  wear(outfit: Outfit, board: BoardId) {
    this.rider.wear(outfit)
    this.rider.deck = board
    this.room?.wear(outfit, board)
  }

  hide() {
    this.lobby = null
    this.view.visible = false
    this.view.focus(null)
    this.rider.hide()
    this.stage.ghost.begin(null)
  }

  /** 不再留著這座雪場時呼叫。 */
  dispose() {
    this.view.dispose()
    this.room?.dispose()
    this.rider.dispose()
  }

  /** 顯示整座山，準備選起點。 */
  showMap() {
    this.lobby = null
    this.view.visible = this.view.mapped = true
    this.view.focus(null)
    this.rider.hide()
    this.stage.ghost.begin(null)
    this.shot = null
    this.flying = false
  }

  /** board 是競速操控用的雪板，輕鬆操控則是 null。stance 是滑單板時哪隻腳在前，雙板是 null。rival 是拿來比較快慢的一趟，ghost 是要一起滑的影子；從地圖出發時 fresh 為 true，換一批新的人。 */
  begin(start: Start, board: BoardId | null, stance: Stance | null, jumpMode: JumpMode, crowd: CrowdLevel, fresh: boolean, rival: Rival | null = null, ghost: Challenge | null = null) {
    this.view.visible = true
    this.view.mapped = false
    this.ascent = this.alight = this.lobby = this.lesson = this.lastResult = this.fork = null
    this.spring = 0
    const sim = board ? new CarveRide(this.resort, start, board, jumpMode) : new FreeRide(this.resort, start, jumpMode)
    sim.stance = stance
    if (crowd === 'empty') this.crowd = null
    else if (fresh || this.crowd?.level !== crowd) this.crowd = new Crowd(this.resort, crowd, (Math.random() * 2 ** 31) | 0)
    this.crowd?.clear(sim.x, sim.z, this.berth)
    sim.crowd = this.crowd
    if (fresh || !this.wildlife) this.wildlife = new Wildlife(this.resort, (Math.random() * 2 ** 31) | 0)
    if (!this.landed) this.wildlife.clear(sim.x, sim.z)
    sim.wildlife = this.wildlife
    this.rider.reset(sim, rival)
    this.stage.ghost.begin(ghost)
    this.jump()
  }

  /** 站在起點等著，當首頁的背景；setOff 之後直接從這裡出發。要先 begin。 */
  wait(lesson: boolean) {
    this.lesson = lesson ? new Lesson() : null
    this.rider.wait()
    // 出發時鏡頭是接著轉過去的，不用閃白
    this.cut = 0
  }
  setOff() {
    this.rider.setOff()
    if (!this.lesson) this.offer()
  }
  /** 從車上下來，滑到雪道的入口；沒有剛下車就直接讓玩家選雪道。要先 begin。 */
  dismount() {
    const { landed, rider, resort } = this, { start } = rider.sim
    this.landed = null
    if (!landed) {
      this.offer()
      return
    }
    const ways = resort.waysFrom(start), several = ways.length > 1, last = this.favourites.get(start) ?? start.run
    // 上次選的不順路，就先滑到最近的那條
    const near = (several ? ways : [{ run: start.run, along: start.along, heading: 0 }]).map((way) => ({ way, far: resort.leadOut(landed.dock, way).length })).sort((a, b) => a.far - b.far)
    const { way } = near.find(({ way: { run }, far }) => run === last && far < near[0].far + DETOUR) ?? near[0]
    this.alight = new Alight(resort, landed.dock, way, !!landed.timed, !several)
    this.spring = landed.timed ? SPRING : 0
    this.cut--
    this.jumped = false
    if (landed.dock.door) this.jump()
    rider.dismount(this.alight)
  }
  /** 下車的路上：其他人和動物照常活動，按一下就不等了。 */
  private descend(alight: Alight, dt: number, time: number) {
    const { rider } = this
    // 剛站起來那一下，可能只是按得慢了一點
    if (rider.jumpTapped && alight.time > LATE) alight.skip()
    rider.jumpTapped = false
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
    this.offer(way.run)
    if (!this.fork) this.go()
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
  /** 站在起點讓玩家選雪道；只有一條可以滑就直接出發。reached 是剛下車滑到的那條。 */
  offer(reached?: Run) {
    const { rider, resort } = this, { start } = rider.sim
    const ways = resort.waysFrom(start), last = reached ?? this.favourites.get(start) ?? start.run
    if (ways.length < 2) return
    if (!reached) this.makeRoom(start)
    // 搭車時還按著的不算，要重新按
    const { steer, up } = rider.readInput()
    this.fork = { ways, at: 0, steer, up }
    this.face(Math.max(0, ways.findIndex((w) => w.run === last)))
  }
  /** 轉向第 at 條雪道，站到它的入口。 */
  private face(at: number) {
    const { fork, rider: { sim } } = this, { x, z } = sim
    fork!.at = at
    sim.standAt(fork!.ways[at])
    // 入口離得遠就跳接過去，很近的話鏡頭自己轉
    if (Math.hypot(sim.x - x, sim.z - z) > STRIDE) {
      this.rider.settle()
      this.jump()
    }
    this.rider.toastsChanged = true
  }
  /** 從現在面向的雪道出發，或直接指定第幾條；不是正在選的話回傳 false。 */
  leave(at = this.fork?.at) {
    if (!this.fork || at === undefined) return false
    if (at !== this.fork.at) this.face(at)
    this.favourites.set(this.rider.sim.start, this.fork.ways[at].run)
    this.fork = null
    this.go()
    this.rider.toastsChanged = true
    return true
  }
  /** 選雪道時：左右換一條，上出發。其他人和動物照常活動。 */
  private ponder(dt: number, time: number) {
    const fork = this.fork!, { rider } = this, { steer, up } = rider.readInput()
    if (steer && steer !== fork.steer) this.face(clamp(fork.at + steer, 0, fork.ways.length - 1))
    const go = up && !fork.up
    fork.steer = steer
    fork.up = up
    rider.jumpTapped = false
    this.idle(dt, time)
    if (go) this.leave()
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

  /** 坐上旁邊的纜車；滑完一趟以後是第 at 個選擇，離得遠也直接帶過去。 */
  board(at = 0) {
    const dock = this.rider.exits[at] ?? (at ? null : this.rider.sim.dock)
    if (this.ascent || this.alight || this.lobby || !dock) return false
    this.ascent = new Ascent(dock)
    this.rider.board()
    this.stage.ghost.begin(null)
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
    if (this.fork) {
      this.ponder(dt, time)
      return null
    }
    if (!ascent) {
      const input = rider.readInput()
      rider.sim.update(dt, input)
      if (!rider.sim.finished && this.lesson?.update(dt, input, rider.sim)) this.stage.audio.polite()
      rider.jumpTapped = false
      rider.handleEvents()
      rider.animate(dt, time, look)
      this.stage.ghost.update(dt, time, this.resort, rider.sim, nightOf(look))
      if (rider.sim.indoors) this.visit()
      return null
    }
    const { shot, left } = ascent
    if (rider.jumpTapped) ascent.press()
    rider.jumpTapped = false
    ascent.update(dt)
    if (left > AFAR && ascent.left <= AFAR) this.makeRoom(ascent.dock.start)
    this.crowd?.update(dt, ascent.car)
    this.wildlife?.update(dt, ascent.car, null, this.crowd?.near)
    if (ascent.done) {
      this.landed = ascent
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
      beginner: !!this.lesson, lesson: rider.sim.finished ? null : this.lesson?.state ?? null,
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
      startId: sim.start.id, start: sim.start.name, time, best: Math.min(best ?? Infinity, time), isBest: best === undefined || time < best,
      topSpeed: Math.round(log.fastest.speed * 3.6), topSpeedAt: log.fastest.at, average: Math.round((sim.travelled / time) * 3.6), distance: Math.round(sim.travelled),
      runs: [...new Set(sim.visited.map((r) => r.name))], tricks: sim.tricks, track: log.track,
      steepest: { degrees: Math.round(THREE.MathUtils.radToDeg(Math.atan(log.steepest.grade))), at: log.steepest.at },
      farthest: log.farthest, share: log.share, manners: sim.crowd && { passed: sim.passed, bumps: sim.bumps }, animals: { ...sim.met }, found: [...sim.found],
      carve: sim instanceof CarveRide ? { board: sim.board.id, clean: sim.clean } : null, rival, trace: [...log.marks, time].map((t) => Math.round(t * 10) / 10),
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
    this.shoot(renderer, scene, atmosphere, snowfall, this.rider, this.whereabouts, time)
  }

  /** 從這位玩家的鏡頭看出去；me 是要畫得最仔細的地方。 */
  shoot(renderer: THREE.WebGLRenderer, scene: THREE.Scene, atmosphere: Atmosphere, snowfall: Snowfall, rider: Rider, me: { x: number; y: number; z: number }, time: number) {
    const { camera } = rider
    rider.setAspect(innerWidth / Math.max(1, innerHeight))
    this.view.focus(me, this.jumped)
    this.jumped = false
    atmosphere.haze = 260
    snowfall.update(time, camera, renderer.domElement.height)
    this.paint(renderer, scene, atmosphere, camera, this.at.set(me.x, me.y, me.z), time)
  }

  /** 飯店裡面是另一個場景。窗外是走進來那一刻，從飯店看出去的雪場。 */
  private drawLobby(renderer: THREE.WebGLRenderer, scene: THREE.Scene, atmosphere: Atmosphere, time: number) {
    const room = this.room!, look = lookOf(this.sky)
    if (this.peek) {
      this.peek = false
      const { x, z, heading } = this.resort.hotel!
      this.at.set(x, this.resort.heightAt(x, z), z)
      atmosphere.haze = 260
      room.photograph(renderer, this.at, heading, (camera) => this.paint(renderer, scene, atmosphere, camera, this.at, time))
    }
    room.draw(renderer, look)
  }

  private paint(renderer: THREE.WebGLRenderer, scene: THREE.Scene, atmosphere: Atmosphere, camera: THREE.PerspectiveCamera, focus: THREE.Vector3, time: number) {
    const look = lookOf(this.sky)
    atmosphere.update(look, focus, camera, time)
    this.view.update(time, atmosphere.lamps, nightOf(look), focus, this, this.ascent && { lift: this.ascent.dock.lift, along: this.ascent.along })
    renderer.setViewport(0, 0, innerWidth, innerHeight)
    renderer.setScissorTest(false)
    renderer.render(scene, camera)
  }
}
