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

/** 小地圖最多提醒幾趟；打開過大地圖也算滿，就不再提醒 */
export const MAP_HINTS = 3
/** 坐上纜車後幾秒才提醒，以及停留幾秒；和 index.css 的 .map-cue 一起改 */
const SETTLE = 2.5
export const LINGER = 6

/** 還沒打開過大地圖的人，坐纜車時提醒小地圖可以點。坐一趟只提醒一次。 */
export class MapCue {
  private time = 0

  /** 打開大地圖了，這一趟不用再提醒。 */
  stop() { this.time = Infinity }

  /** riding 是坐在纜車上、還沒快到站；free 是畫面上沒有別的東西擋著；seen 是以前提醒過幾趟。回傳提醒有沒有出現。 */
  update(dt: number, riding: boolean, free: boolean, seen: number) {
    if (!riding) {
      this.time = 0
      return false
    }
    // 已經出現的那一次要讓它停滿
    if (!free || (this.time < SETTLE && seen >= MAP_HINTS)) return false
    this.time += dt
    return this.time >= SETTLE && this.time < SETTLE + LINGER
  }
}
