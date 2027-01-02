import type * as THREE from 'three'
import type { BoardId } from './carve'
import type { Challenge } from './challenge'
import { GateRide } from './gate-ride'
import { GateRider, type GateState } from './gate-rider'
import { layTrack, type RaceEvent, type Track } from './gates'
import type { ResortMode } from './resort-mode'
import type { Stage } from './rider'
import type { Live } from './live'
import type { Gear } from './duel'
import { podiumOf } from './podium'
import type { Story } from './report'
import type { RaceRecord } from './save'
import type { JumpMode, Stance } from './skater'
import { lanternsOf, lookOf, nightOf } from './themes'
import { gateCoins } from './wages'
import type { Atmosphere } from './view/atmosphere'
import type { Snowfall } from './view/effects'
import { GatesView } from './view/gates'
import { PodiumView, type Frame, type Places } from './view/podium'

/** 滑完一趟的成績。 */
export interface GateResult {
  record: RaceRecord
  /** 用同一塊雪板之前最快的一趟，第一次滑是 null */
  before: RaceRecord | null
  isBest: boolean
  /** 賺到幾枚金幣 */
  coins: number
  topSpeed: number
  /** 轉彎時有多少是乾淨的刻滑 0..1，以及打滑了幾秒 */
  clean: number
  skidded: number
  /** 打滑太久，滑倒幾次 */
  falls: number
}

/** 這一趟要跟誰比：自己用這塊雪板的最佳成績、正在挑戰的朋友，以及自己的影子。沒有的都是 null。對戰時只看 duel。 */
export interface Against { best: RaceRecord | null; rival: Challenge | null; shadow: Challenge | null; duel?: Opponent | null; /** 影子的名牌要寫別的，例如第幾名 */ tag?: string }
/** 正在對戰的朋友：樣子、即時的位置，以及到目前為止過每一門的時間。 */
export type Opponent = Gear & { live: Live; splits: () => readonly number[] }

/** 過終點後先停下來歡呼一下，幾秒後才跳出成績 */
const ADMIRE = 2.7
/** 成績算到百分之一秒 */
const hundredths = (t: number) => Math.round(t * 100) / 100

/** 競速練習的流程：站上起點選雪板、倒數、滑完、結算。山和天空借用那座雪場的。 */
export class GateMode {
  readonly track: Track
  readonly rider: GateRider
  private readonly place: ResortMode
  private readonly stage: Stage
  private readonly view: GatesView
  private against: Against = { best: null, rival: null, shadow: null }
  /** 剛滑完那一趟的成績，重新出發後清掉 */
  lastResult: GateResult | null = null
  private rest = 0
  private cut = 0
  /** 對戰比完的頒獎台；沒有在頒獎是 null */
  private podium: PodiumView | null = null
  /** 介面空出來放頒獎台的地方 */
  private frame: Frame | null = null

  constructor(stage: Stage, place: ResortMode, event: RaceEvent) {
    this.place = place
    this.stage = stage
    this.track = layTrack(place.resort, event)
    this.view = new GatesView(stage.scene, stage.materials, this.track)
    this.rider = new GateRider(stage, this.track, this.view, new GateRide(this.track, 'gs', 'instant'))
  }

  dispose() {
    this.clearStage()
    this.rider.dispose()
    this.view.dispose()
    this.stage.ghost.begin(null)
  }

  /** 站上起點。go 為 true 就是重來，直接快快倒數，否則先等玩家選雪板。 */
  lineUp(board: BoardId, stance: Stance, jumpMode: JumpMode, against: Against, go: boolean) {
    const ride = new GateRide(this.track, board, jumpMode)
    ride.equip(board, stance)
    this.clearStage()
    this.lastResult = null
    this.rest = 0
    this.cut++
    this.place.lend()
    this.rider.reset(ride, !go)
    this.face(against)
    if (go) ride.go(true)
  }
  /** 還站在起點時換一塊雪板，或換一個對手。 */
  equip(board: BoardId, stance: Stance, against: Against) {
    this.rider.sim.equip(board, stance)
    this.face(against)
  }
  private face(against: Against) {
    this.against = against
    this.rider.accompanied = !!against.rival
    const shade = against.duel ?? against.rival ?? against.shadow
    this.stage.ghost.begin(shade && against.tag ? { ...shade, name: against.tag } : shade)
  }
  go() { this.rider.sim.go() }

  // ---- 頒獎台：和朋友對戰，或挑戰朋友的紀錄 ----
  get awarding() { return !!this.podium }
  /** 開始頒獎。story 是 null 就是另一個人棄權，只有贏的人上台。me 是兩個人裡的自己。 */
  award(winner: Gear, loser: Gear, story: Story | null, me: Gear) {
    const { stage, track, rider } = this
    this.clearStage()
    this.podium = new PodiumView(stage.scene, stage.materials, track.resort, stage.spray, podiumOf(track), winner, story && loser, story && story.sulk)
    this.me = me
    rider.offstage = true
    rider.skier.root.visible = false
    stage.ghost.begin(null)
    stage.audio.podium()
    this.film()
  }
  /** 群組一週的頒獎：前三名一起上台，照名次排。還站在起點就先頒。 */
  crown(top: Gear[]) {
    const { stage, track, rider } = this
    this.clearStage()
    this.podium = new PodiumView(stage.scene, stage.materials, track.resort, stage.spray, podiumOf(track), top[0], null, null, top.slice(1, 3))
    this.me = null
    rider.offstage = true
    rider.skier.root.visible = false
    stage.ghost.begin(null)
    stage.audio.podium()
    this.film()
  }
  private me: Gear | null = null
  /** 自己在台上換一套衣服；trying 是還在試穿。 */
  dress(outfit: string, trying: boolean) { if (this.me) this.podium?.dress(this.me, outfit, trying) }
  private clearStage() {
    this.podium?.dispose()
    this.podium = null
    this.rider.offstage = false
    this.rider.camera.clearViewOffset()
  }
  /** 介面量好按鈕以外剩下哪裡以後呼叫。回傳兩個人在畫面上的哪裡。 */
  frameStage(frame: Frame) {
    this.frame = frame
    return this.film()
  }
  private film(): Places | null {
    const frame = this.frame?.width === innerWidth && this.frame.height === innerHeight ? this.frame : { left: 0, right: innerWidth, top: innerHeight * 0.22, bottom: innerHeight * 0.74, width: innerWidth, height: innerHeight }
    return this.podium?.film(this.rider.camera, frame) ?? null
  }
  /** 拍一張頒獎照，畫在 renderer 的畫布上；畫布多大由呼叫的人先調好。 */
  photograph(renderer: THREE.WebGLRenderer, scene: THREE.Scene, atmosphere: Atmosphere, snowfall: Snowfall, frame: Frame) {
    const { podium, place, rider } = this
    if (!podium) return null
    podium.strike(nightOf(lookOf(place.sky)))
    const places = podium.film(rider.camera, frame)
    place.shoot(renderer, scene, atmosphere, snowfall, rider, podium.focus, 1, frame)
    this.film()
    return places
  }

  /** 拍剛剛那一趟最帥的一門，畫在 renderer 的畫布上；角色和鏡頭拍完就換回來。還沒過門是 false。 */
  snap(renderer: THREE.WebGLRenderer, scene: THREE.Scene, atmosphere: Atmosphere, snowfall: Snowfall, size: { width: number; height: number }) {
    const { rider, place, stage } = this, night = nightOf(lookOf(place.sky)), spot = rider.strike(night)
    if (!spot) return false
    place.leap()
    place.shoot(renderer, scene, atmosphere, snowfall, rider, spot, spot.time, size)
    rider.relax(night)
    stage.spray.clear()
    stage.spray.update(0)
    place.leap()
    return true
  }

  /** 前進一幀。 */
  advance(dt: number, time: number) {
    const { rider, place, against: { rival } } = this, { sim } = rider
    sim.update(dt, rider.readInput())
    rider.jumpTapped = false
    rider.handleEvents()
    rider.animate(dt, time, lookOf(place.sky))
    // 影子和自己同時出發，自己到終點以後也繼續滑完
    const night = nightOf(lookOf(place.sky))
    this.stage.ghost.lanterns = lanternsOf(lookOf(place.sky))
    if (!sim.waiting && !sim.countdown) this.stage.ghost.update(dt, time, place.resort, sim, night)
    else if (rival) {
      // 要挑戰的朋友站在旁邊等
      const { place: spot, turned } = rider.beside(rival.board!, rival.stance)
      this.stage.ghost.wait(dt, time, place.resort, spot, turned, night)
    }
    if (sim.finished) this.rest += dt
    if (this.podium) {
      this.podium.update(dt, nightOf(lookOf(place.sky)))
      this.film()
    }
  }

  /** 過終點後看夠了，可以顯示成績。 */
  get over() { return this.rest > ADMIRE }

  /** 剛過終點線時結算一次。 */
  settle(): GateResult | null {
    const { rider: { sim }, against: { best } } = this
    if (!sim.finished || this.lastResult) return null
    const splits = sim.splits.map(hundredths), time = splits.at(-1)!
    this.lastResult = {
      record: { time, missed: sim.missed, splits, marks: sim.marks }, before: best, isBest: !best || time < best.time, coins: gateCoins(sim.marks),
      topSpeed: Math.round(sim.log.fastest.speed * 3.6), clean: sim.clean, skidded: sim.skidded, falls: sim.falls,
    }
    return this.lastResult
  }

  snapshot(): GateState {
    const { against: { best, rival, duel }, cut, track, rider } = this, { splits } = rider.sim, last = splits.length - 1
    if (duel) {
      // 對方還沒過的門不知道會差多少，所以比兩個人都過了的最後一門
      const live = duel.splits(), both = Math.min(splits.length, live.length) - 1
      return { ...rider.snapshot(), behind: both >= 0 ? hundredths(splits[both]) - live[both] : null, cut }
    }
    const theirs = (rival ?? best)?.splits
    // 旗門數改過的舊紀錄對不起來，就不比
    const same = theirs && last >= 0 && theirs.length === track.gates.length + 1
    return { ...rider.snapshot(), behind: same ? splits[last] - theirs[last] : null, cut }
  }

  draw(renderer: THREE.WebGLRenderer, scene: THREE.Scene, atmosphere: Atmosphere, snowfall: Snowfall, time: number) {
    this.place.shoot(renderer, scene, atmosphere, snowfall, this.rider, this.podium?.focus ?? this.rider.sim, time)
  }
}
