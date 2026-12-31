import { opening } from './text/opening'

/** 等雪山時走了多少。不碰畫面，所以可以測試；畫面在 climb.ts。 */

/** 遊戲下載好以前最多走到哪裡，剩下的留給準備雪山 */
export const DOWNLOAD = 0.35
/** 下載大約要幾秒 */
const TYPICAL = 3

/** 不知道真正的進度時照時間慢慢往前，愈走愈慢，永遠到不了 1。typical 是大約要幾秒。 */
export const creep = (seconds: number, typical: number) => 1 - Math.exp(-Math.max(0, seconds) / typical)

/** 從山腳到山頂的一趟。只會往前，不會倒退。 */
export class Climb {
  shown = 0
  /** 開始準備雪山時已經走了多少；還在下載遊戲是 null */
  private from: number | null = null

  /** 遊戲下載了幾秒。 */
  download(seconds: number) {
    if (this.from === null) this.shown = Math.max(this.shown, creep(seconds, TYPICAL) * DOWNLOAD)
  }
  /** 雪山準備到哪裡（0 到 1）。 */
  prepare(progress: number) {
    this.from ??= this.shown
    this.shown = Math.max(this.shown, this.from + (1 - this.from) * Math.min(1, progress))
  }
}

/** 現在在做什麼。progress 是雪山準備到哪裡，還在下載遊戲是 null。 */
export const wordOf = (progress: number | null) => (progress === null ? opening.steps.download : progress < 0.45 ? opening.steps.snow : progress < 0.85 ? opening.steps.trees : opening.steps.soon)
