import type * as THREE from 'three'
import type { BoardId } from './carve'
import { GateRide } from './gate-ride'
import { GateRider, type GateState } from './gate-rider'
import { layTrack, type RaceEvent, type Track } from './gates'
import type { ResortMode } from './resort-mode'
import type { Stage } from './rider'
import type { RaceRecord } from './save'
import type { JumpMode } from './skater'
import { lookOf } from './themes'
import type { Atmosphere } from './view/atmosphere'
import type { Snowfall } from './view/effects'
import { GatesView } from './view/gates'

/** 滑完一趟的成績。 */
export interface GateResult {
  record: RaceRecord
  /** 用同一塊雪板之前最快的一趟，第一次滑是 null */
  before: RaceRecord | null
  isBest: boolean
  topSpeed: number
  /** 轉彎時有多少是乾淨的刻滑 0..1，以及打滑了幾秒 */
  clean: number
  skidded: number
}

/** 過終點後先停下來歡呼一下，幾秒後才跳出成績 */
const ADMIRE = 2.7
/** 成績算到百分之一秒 */
const hundredths = (t: number) => Math.round(t * 100) / 100

/** 競速練習的流程：站上起點選雪板、倒數、滑完、結算。山和天空借用那座雪場的。 */
export class GateMode {
  readonly track: Track
  readonly rider: GateRider
  private readonly place: ResortMode
  private readonly view: GatesView
  private best: RaceRecord | null = null
  /** 剛滑完那一趟的成績，重新出發後清掉 */
  lastResult: GateResult | null = null
  private rest = 0
  private cut = 0

  constructor(stage: Stage, place: ResortMode, event: RaceEvent) {
    this.place = place
    this.track = layTrack(place.resort, event)
    this.view = new GatesView(stage.scene, stage.materials, this.track)
    this.rider = new GateRider(stage, this.track, this.view, new GateRide(this.track, 'gs', 'instant'))
  }

  dispose() {
    this.rider.dispose()
    this.view.dispose()
  }

  /** 站上起點。best 是這塊雪板的最佳成績；go 為 true 就直接倒數，否則先等玩家選雪板。 */
  lineUp(board: BoardId, jumpMode: JumpMode, best: RaceRecord | null, go: boolean) {
    const ride = new GateRide(this.track, board, jumpMode)
    this.best = best
    this.lastResult = null
    this.rest = 0
    this.cut++
    this.place.lend()
    this.rider.reset(ride, !go)
    if (go) ride.go()
  }
  /** 還站在起點時換一塊雪板。 */
  equip(board: BoardId, best: RaceRecord | null) {
    this.rider.sim.equip(board)
    this.best = best
  }
  go() { this.rider.sim.go() }

  /** 前進一幀。 */
  advance(dt: number, time: number) {
    const { rider } = this
    rider.sim.update(dt, rider.readInput())
    rider.jumpTapped = false
    rider.handleEvents()
    rider.animate(dt, time, lookOf(this.place.sky))
    if (rider.sim.finished) this.rest += dt
  }

  /** 過終點後看夠了，可以顯示成績。 */
  get over() { return this.rest > ADMIRE }

  /** 剛過終點線時結算一次。 */
  settle(): GateResult | null {
    const { sim } = this.rider
    if (!sim.finished || this.lastResult) return null
    const splits = sim.splits.map(hundredths), time = splits.at(-1)!
    this.lastResult = {
      record: { time, missed: sim.missed, splits }, before: this.best, isBest: !this.best || time < this.best.time,
      topSpeed: Math.round(sim.log.fastest.speed * 3.6), clean: sim.carved / Math.max(0.1, sim.carved + sim.skidded), skidded: sim.skidded,
    }
    return this.lastResult
  }

  snapshot(): GateState {
    const { best, cut, track, rider } = this, { splits } = rider.sim, last = splits.length - 1
    // 旗門數改過的舊紀錄對不起來，就不比
    const same = best && last >= 0 && best.splits.length === track.gates.length + 1
    return { ...rider.snapshot(), behind: same ? splits[last] - best.splits[last] : null, cut }
  }

  draw(renderer: THREE.WebGLRenderer, scene: THREE.Scene, atmosphere: Atmosphere, snowfall: Snowfall, time: number) {
    this.place.shoot(renderer, scene, atmosphere, snowfall, this.rider, this.rider.sim, time)
  }
}
