/** 在樹林區裡連續穿過幾道縫：從左右兩棵樹的中間過去就算，不用貼著樹。只是好玩，不影響速度和成績。 */

/** 兩棵樹最多離這麼開（公尺），中間才算一道縫 */
export const GAP = 9.5
/** 離中間不到縫寬的這個比例，就是漂亮穿過 */
const MIDDLE = 0.13
/** 左右兩棵樹前後可以差多遠（公尺） */
const PAIR = 6
/** 這麼久（秒）沒有再穿過下一道，就重新數 */
export const PATIENCE = 4

export class Weave {
  streak = 0
  best = 0
  /** 最近一道是從正中間過去的 */
  neat = false
  private idle = 0
  /** 左、右最近滑過、還沒湊成一道縫的樹：離多遠，以及滑過時已經滑了多長 */
  private left: { out: number; at: number } | null = null
  private right: { out: number; at: number } | null = null

  /** 滑過一棵樹。side 是樹在哪一邊（1 右、-1 左），out 是離樹幹中心多遠，at 是一共滑了多長。湊成一道縫就回傳 true。 */
  pass(side: number, out: number, at: number) {
    if (side > 0) this.right = { out, at }
    else this.left = { out, at }
    const { left, right } = this
    if (!left || !right || Math.abs(left.at - right.at) > PAIR || left.out + right.out > GAP) return false
    // 每棵樹只算一次，不然一棵樹會變成好幾道縫
    this.left = this.right = null
    this.idle = 0
    this.neat = Math.abs(left.out - right.out) / 2 < (left.out + right.out) * MIDDLE
    this.best = Math.max(this.best, ++this.streak)
    return true
  }
  wait(dt: number) {
    this.idle += dt
    if (this.idle > PATIENCE) this.streak = 0
  }
  /** 撞到東西，從頭數。 */
  drop() {
    this.streak = 0
    this.left = this.right = null
  }
}
