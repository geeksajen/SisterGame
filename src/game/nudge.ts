/** 提醒可以分享雪道：路牌什麼時候出現。滑得順的時候一次，坐上纜車再一次，每次打開遊戲各最多一次。 */

/** 打開遊戲幾次以後就不再提醒；暫停選單打開幾次以後，紅點就不再出現 */
export const HINTS = 3
export const GLANCES = 3

export type Lull = 'ride' | 'lift'
/** 要連續空閒幾秒才出現，以及出現幾秒 */
const DELAY: Record<Lull, number> = { ride: 6, lift: 1.5 }
export const STAY: Record<Lull, number> = { ride: 4.6, lift: 7 }

export class ShareSign {
  private readonly done = new Set<Lull>()
  private at: Lull | null = null
  private waited = 0
  private left = 0

  /** lull 是現在有空看的地方，正在忙是 null。回傳路牌有沒有出現。 */
  update(dt: number, lull: Lull | null) {
    if (lull !== this.at) {
      this.at = lull
      this.waited = this.left = 0
    }
    if (!lull) return false
    this.waited += dt
    if (this.left > 0) this.left -= dt
    else if (!this.done.has(lull) && this.waited >= DELAY[lull]) {
      this.done.add(lull)
      this.left = STAY[lull]
    }
    return this.left > 0
  }
}
