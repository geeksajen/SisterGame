/** 提醒可以分享雪道：一到新的雪道，路牌就出現幾秒。每條雪道在這次打開遊戲只提醒一次。 */

/** 暫停選單打開幾次以後，紅點就不再出現 */
export const GLANCES = 3

/** 到了雪道、而且畫面下方沒有別的東西，再過幾秒才出現 */
const DELAY = 0.5
/** 出現幾秒，最後半秒在淡出；和 index.css 的 .snow-sign 一起改 */
export const STAY = 3.5

export class ShareSign {
  private readonly done = new Set<string>()
  private at: string | null = null
  private waited = 0

  /** 這條雪道不用提醒：剛分享過，或是朋友分享來的。 */
  skip(run: string) { this.done.add(run) }

  /** run 是正在滑的雪道，沒空看路牌時是 null。回傳路牌有沒有出現。 */
  update(dt: number, run: string | null) {
    if (run !== this.at) {
      // 才剛出現就被打斷的，等一下再提醒一次
      if (this.at !== null && this.waited > DELAY + STAY / 2) this.done.add(this.at)
      this.at = run
      this.waited = 0
    }
    if (run === null || this.done.has(run)) return false
    this.waited += dt
    if (this.waited >= DELAY + STAY) this.done.add(run)
    return this.waited >= DELAY && this.waited < DELAY + STAY
  }
}
