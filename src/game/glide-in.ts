import { clamp, damp } from './terrain'

/** 一開始時間走多慢，像人才剛推出去；多久以後恢復正常（秒） */
const SLOW = 0.2
const EASE = 8
/** 碰到畫面以後，多快恢復正常 */
const WAKE = 3
/** 滑行畫面的東西從什麼時候開始一樣一樣出現：碰到以後很快，一直沒碰就晚一點；每樣隔多久（秒） */
const SOON = 0.8
const LATE = 5
const APART = 0.7
/** 這麼久都沒碰，才出現手指影子（秒） */
const PUZZLED = 6

/** 滑行畫面分幾次出現：暫停、時速、時間、小地圖，最後是其他的 */
export const PARTS = 5

/** 給介面的：已經出現幾樣，以及要不要提示怎麼操作 */
export interface Arriving { shown: number; hint: boolean }

/**
 * 從朋友分享的連結進來：人已經在往下滑，沒有「出發」這個按鈕。
 * 只是讓時間慢慢變快，滑的路線、速度和成績都和平常一樣；不用文字教，玩家自己碰碰看。
 */
export class GlideIn {
  private time = 0
  private pace = SLOW
  private woken: number | null = null
  private steered = false

  /** 碰了畫面或按了鍵。works 是 false 代表那樣碰沒有用，例如用滑鼠點，這時馬上提示。 */
  touch(works = true) {
    this.woken ??= this.time
    this.steered ||= works
  }
  /** 前進 dt 秒，回傳遊戲要走幾秒。 */
  update(dt: number) {
    this.time += dt
    const t = clamp(this.time / EASE, 0, 1), calm = SLOW + (1 - SLOW) * t * t
    this.pace = this.woken === null ? calm : Math.max(calm, damp(this.pace, 1, WAKE, dt))
    return dt * this.pace
  }
  private get shown() {
    const from = Math.min(LATE, this.woken === null ? LATE : this.woken + SOON)
    return clamp(Math.floor((this.time - from) / APART) + 1, 0, PARTS)
  }
  get state(): Arriving { return { shown: this.shown, hint: !this.steered && (this.woken !== null || this.time >= PUZZLED) } }
  /** 都出現了，玩家也會操作了。 */
  get done() { return this.steered && this.shown === PARTS && this.pace > 0.98 }
}
