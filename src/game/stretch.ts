import { GAP, LEAP, type Recorder, type Route } from './ghost'
import type { Run } from './resort'

/**
 * 剛剛那一段：滑行中一直記著最近滑完的一條雪道、一片樹林區，或自己鑽過去的一片樹林，滑完馬上可以揪朋友來滑。
 * 只記是路線的第幾點到第幾點，要分享時才剪下來。
 */

/** 一秒記幾點 */
const SECOND = Math.round(1 / GAP)
/** 太短的不算一段（秒） */
const LEAST = 10
/** 自己鑽樹林鑽了這麼久才算，只是切過彎角的不算（秒） */
const WILD = 6
/** 在新的雪道上待這麼久才算換過去，只是橫越的不算（秒） */
const HOLD = 2
/** 鑽樹林的那一段，從離開雪道前幾秒開始，朋友才是先站在雪道上 */
const LEAD = 3
/** 最多傳幾秒，太長不好玩 */
export const LONGEST = 180
/** 剛滑完的那一段留多久；又滑了這麼久，就換成現在這一段（秒） */
export const FRESH = 30

/** from 到 to 是路線的第幾點。names 是雪道的名稱；wild 是從前一條鑽樹林到後一條，鑽回同一條時只有一個。 */
export interface Stretch { names: string[]; wild: boolean; from: number; to: number }

interface Rider {
  x: number; z: number; clearance: number
  run: Run | null
  grove: { grove: Run } | null
  roaming: boolean
  safe: { run: Run }
}

export class Stretches {
  /** 最近滑完的一段 */
  last: Stretch | null = null
  private run: Run | null = null
  private from = 0
  private to = 0
  /** 正在樹林裡探索：從第幾點開始、最後一點 */
  private woods: { since: number; to: number } | null = null
  /** 剛踏上的雪道，還不確定是不是換過去了 */
  private next: { run: Run; at: number } | null = null
  private at = 0
  private was: { x: number; z: number } | null = null

  /** 路線多了一點就呼叫一次；at 是最後一點。 */
  update(at: number, r: Rider) {
    const { was } = this
    if (at === this.at && was) return
    // 被帶回滑道，前後接不起來：從這裡重新算
    if (was && Math.hypot(r.x - was.x, r.z - was.z) > LEAP * GAP * Math.max(1, at - this.at)) {
      this.woods = this.next = null
      this.from = this.to = at
    }
    this.at = at
    this.was = { x: r.x, z: r.z }
    const here = r.grove ? r.grove.grove : r.clearance <= 0 ? r.run ?? r.safe.run : null
    if (!here?.ja) {
      if (r.roaming && this.run) {
        this.woods ??= { since: at, to: at }
        this.woods.to = at
        this.next = null
      }
      return
    }
    if (!this.run) {
      this.run = here
      this.from = at
    }
    const same = here.ja === this.run.ja
    if (same && !this.woods) {
      this.to = at
      this.next = null
      return
    }
    if (this.next?.run.ja !== here.ja) this.next = { run: here, at }
    if (at - this.next.at < HOLD * SECOND) return
    const { woods, next } = this
    this.woods = this.next = null
    if (woods && woods.to - woods.since >= WILD * SECOND) this.last = { names: same ? [here.name] : [this.run.name, here.name], wild: true, from: Math.max(this.from, woods.since - LEAD * SECOND), to: at }
    else if (same) {
      this.to = at
      return
    } else if (this.to - this.from >= LEAST * SECOND) this.last = this.riding
    this.run = here
    this.from = next.at
    this.to = at
  }

  private get riding(): Stretch { return { names: [this.run!.name], wild: false, from: this.from, to: this.to } }
  /** 剛滑完沒多久的那一段；已經在下一段滑了一陣子是 null。 */
  get done() { return this.last && this.at - this.last.to < FRESH * SECOND ? this.last : null }
  /** 現在最值得分享的一段：剛滑完的，不然就是正在滑的；都太短是 null。 */
  get recent(): Stretch | null {
    if (this.done) return this.done
    return this.run && this.to - this.from >= LEAST * SECOND ? this.riding : this.last
  }
}

/**
 * 剪下一段路線，最長 LONGEST 秒。雪道留最後面的；鑽樹林的留前面的，才是從雪道上開始。
 * stands 是朋友能不能從那裡出發，不行就晚一點開始。
 */
export function cut(recorder: Recorder, { from, to, wild }: Stretch, stands: (route: Route) => boolean): Route | null {
  const most = LONGEST * SECOND, end = wild ? Math.min(to, from + most) : to
  for (let start = Math.max(from, end - most); end - start >= LEAST * SECOND / 2; start += SECOND) {
    const route = recorder.slice(start, end)
    if (route && stands(route)) return route
  }
  return null
}
