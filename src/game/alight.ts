import { onLift, type Dock, type Resort, type Way } from './resort'
import { clamp, lerp } from './terrain'
import { onTrail, type Trail } from './terminal'

/**
 * 下車：從車上站起來，滑到雪道的入口。全部自己動，不用操作，也不會摔倒。
 * 纜椅是站起來直接滑下去；纜車和蓋在房子裡的車站，是扛著雪板走出來，穿上再滑。
 */

/** 坐著的時候，腳底在纜繩下面多少公尺 */
export const SEAT = { chair: 3.36, gondola: 3.86 }
/** 從座位站到雪上花多久 */
const DROP = 0.5
/** 扛著雪板走幾公尺、走多快，以及花幾秒穿上雪板 */
const WALK = { chair: 0, gondola: 7.5 }, STROLL = 4, FIT = 0.6
/** 滑過去的速度：下車時、路上最慢和最快，以及停在入口前 */
const START = 4.2, SLOWEST = 6.5, FASTEST = 10, STOP = 1.2
/** 路愈長滑得愈快，大約都是這麼多秒滑完 */
const GLIDING = 4.8
/** 抓準時機站起來，滑過去快這麼多倍 */
const SPRY = 1.25
/** 雪道的入口超過 FAR 公尺時，只滑 GLIDE 公尺，剩下的跳接過去 */
const FAR = 55, GLIDE = 34

export class Alight {
  readonly dock: Dock
  readonly way: Way
  /** 站起來的時機抓得很準 */
  readonly timely: boolean
  x = 0
  y = 0
  z = 0
  heading = 0
  speed = 0
  /** 往哪邊轉，-1 到 1 */
  steer = 0
  /** 扛著雪板走路、停下來穿雪板，還是已經在滑 */
  gait: 'walk' | 'fit' | 'ski' = 'ski'
  /** 走了幾步 */
  stride = 0
  time = 0
  done = false
  /** 一路滑到了入口；太遠或按了跳過就不是，畫面要跳接 */
  arrived = false
  private along = 0
  private fitting = 0
  private readonly resort: Resort
  private readonly path: Trail
  private readonly walk: number
  private readonly cruise: number
  /** 看得到的路有多長 */
  private readonly stretch: number
  private readonly seat: number
  private readonly rolling: boolean

  /** rolling 代表到了入口直接滑下去，不用停下來選雪道。 */
  constructor(resort: Resort, dock: Dock, way: Way, timely: boolean, rolling: boolean) {
    this.resort = resort
    this.dock = dock
    this.way = way
    this.timely = timely
    this.rolling = rolling
    this.path = resort.leadOut(dock, way)
    this.stretch = this.path.length > FAR ? GLIDE : this.path.length
    this.cruise = clamp(this.stretch / GLIDING, SLOWEST, FASTEST)
    const { lift, door, to } = dock
    this.walk = door ? WALK.gondola * 0.6 : WALK[lift.kind]
    this.seat = door ? -Infinity : onLift(lift, to).y - SEAT[lift.kind]
    this.speed = this.walk ? 0 : START
    this.place()
  }

  update(dt: number) {
    if (this.done) return
    this.time += dt
    const { walk, path } = this
    if (this.along < walk) {
      this.gait = 'walk'
      this.speed = STROLL * clamp(this.time / 0.4, 0.2, 1)
      this.stride += (this.speed * dt) / 0.8
    } else if (walk && this.fitting < FIT) {
      this.gait = 'fit'
      this.fitting += dt
      this.speed = 0
    } else {
      this.gait = 'ski'
      const left = path.length - this.along, quick = this.timely ? SPRY : 1
      // 要停下來選雪道的，最後幾公尺慢下來
      const goal = this.rolling ? this.cruise : Math.min(this.cruise, Math.sqrt(STOP * STOP + 9 * left))
      this.speed += clamp(goal * quick - this.speed, -9 * dt, 6 * quick * dt)
    }
    this.along += this.speed * dt
    this.arrived = this.along >= path.length - 0.05
    if (this.arrived || this.along >= this.stretch) this.done = true
    this.place()
  }

  /** 不想等，直接站到入口。 */
  skip() { this.done = true }

  /** 走了幾成，0..1。 */
  get progress() { return clamp(this.along / this.stretch, 0, 1) }

  private place() {
    const { path, along, resort } = this, p = onTrail(path, along), ahead = onTrail(path, along + 2.5)
    this.x = p.x
    this.z = p.z
    const turn = Math.atan2(Math.sin(ahead.heading - p.heading), Math.cos(ahead.heading - p.heading))
    this.heading = p.heading + turn * 0.5
    this.steer = this.gait === 'ski' ? clamp(turn * 1.6, -1, 1) : 0
    const snow = resort.heightAt(p.x, p.z), stood = clamp(this.time / DROP, 0, 1)
    this.y = lerp(Math.max(snow, this.seat), snow, stood * stood)
  }
}
