import { Recorder, type Route } from './ghost'
import type { Level, Resort, Run } from './resort'
import { Stretches } from './stretch'
import { clamp } from './terrain'

/** 一趟滑行的紀錄：成績單的曲線、和最佳時間比較用的分段時間、最遠的一跳。 */

/** 每滑這麼遠記一次 */
const TRACK_GAP = 10
/** 每下降這麼多公尺記一次時間 */
export const MARK_DROP = 10

export interface Spot { x: number; z: number; altitude: number; speed: number; at: number }
/** 一次跳躍。at 是起跳時已經滑了多遠。 */
export interface Leap { seconds: number; distance: number; height: number; at: number }

/** 從影子的路線算出分段時間，寫法和 RideLog.marks 一樣，最後一項是抵達終點的時間。 */
export function traceOf({ gap, x, z, lift }: Route, time: number, resort: Resort) {
  let below = false
  const marks = [0], heights = x.map((_, i) => {
    const high = () => resort.heightAt(x[i], z[i]) + lift[i]
    below = resort.dips(below, x[i], z[i], resort.level(below, high))
    return resort.level(below, high)
  })
  heights.forEach((y, i) => {
    while (heights[0] - y >= marks.length * MARK_DROP) {
      const above = heights[i - 1], goal = heights[0] - marks.length * MARK_DROP
      marks.push((i - 1 + clamp((above - goal) / (above - y), 0, 1)) * gap)
    }
  })
  return [...marks, time]
}

/** 紀錄需要知道的滑行狀態。 */
interface Rider {
  x: number; y: number; z: number; heading: number; speed: number
  time: number; travelled: number; airborne: boolean; crash: number
  clearance: number
  run: Run | null
  /** 最後一次好好待在哪條滑道上；在大雪坡上、離每條滑道都遠時，難度照這條算 */
  safe: { run: Run }
  grove: { grove: Run } | null
  roaming: boolean
}

export class RideLog {
  readonly track: Spot[] = []
  /** 第 i 項是比出發點低 i × MARK_DROP 公尺時花了幾秒。路線不同也能比，因為比的是高度 */
  readonly marks: number[] = [0]
  /** 在每種難度的滑道上滑了幾公尺；off 是滑道外 */
  readonly share: Record<Level | 'off', number> = { easy: 0, intermediate: 0, advanced: 0, off: 0 }
  fastest = { speed: 0, at: 0 }
  steepest = { grade: 0, at: 0 }
  farthest: Leap | null = null
  /** 正在跳的這一下，還沒落地 */
  current: Leap | null = null
  /** 每一刻在哪裡，之後可以重播成影子 */
  readonly recorder = new Recorder()
  /** 剛剛滑完的是哪一段 */
  readonly stretches = new Stretches()

  private readonly resort: Resort
  private readonly top: number
  private last: number

  constructor(resort: Resort, rider: Rider) {
    this.resort = resort
    this.top = rider.y
    this.last = rider.travelled
    this.mark(rider)
    this.recorder.add(rider.time, rider.x, rider.z, 0)
  }

  private mark(r: Rider) {
    this.track.push({ x: r.x, z: r.z, altitude: this.resort.base + r.y, speed: Math.abs(r.speed), at: r.travelled })
  }

  update(r: Rider) {
    if (r.crash <= 0 && r.speed > this.fastest.speed) this.fastest = { speed: r.speed, at: r.travelled }
    while (this.top - r.y >= this.marks.length * MARK_DROP) this.marks.push(r.time)
    let lift = 0
    if (r.airborne) {
      lift = r.y - this.resort.heightAt(r.x, r.z)
      this.current ??= { seconds: 0, distance: 0, height: 0, at: r.travelled }
      this.current.distance = r.travelled - this.current.at
      this.current.height = Math.max(this.current.height, lift)
    }
    this.recorder.add(r.time, r.x, r.z, lift)
    this.stretches.update(this.recorder.count - 1, r)
    const moved = r.travelled - this.last
    if (moved < TRACK_GAP) return
    this.last = r.travelled
    this.mark(r)
    const run = r.run ?? r.safe.run, on = run.stages && this.resort.near(r.x, r.z).find((n) => n.run === run)
    this.share[r.clearance > 0 ? 'off' : on ? this.resort.levelAt(run, on.along) : run.level] += moved
    if (r.airborne || r.crash > 0) return
    const grade = this.resort.gradeAlong(r.x, r.z, r.heading, 5)
    if (grade > this.steepest.grade) this.steepest = { grade, at: r.travelled }
  }

  /** 落地時結束這一跳；摔倒的不算。 */
  land(seconds: number, clean: boolean): Leap | null {
    const leap = this.current
    this.current = null
    if (!leap || !clean) return null
    leap.seconds = seconds
    if (leap.distance > (this.farthest?.distance ?? 0)) this.farthest = leap
    return leap
  }

  /** 和另一趟的分段時間比，正值代表比較慢；還比不出來時是 null。 */
  behind(rival: readonly number[] | null) {
    const i = this.marks.length - 1
    // 最後一項是抵達終點的時間，不是高度
    return rival && i >= 1 && i < rival.length - 1 ? this.marks[i] - rival[i] : null
  }
}
