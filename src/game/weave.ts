/** 在樹林區裡連續貼著樹滑過幾棵。只是好玩，不影響速度和成績。 */

/** 離樹幹這麼近（公尺）滑過才算；樹林中間那條沒有樹的路上，兩旁的樹都比這遠 */
export const BESIDE = 1.9
/** 這麼久（秒）沒有再滑過下一棵，就重新數 */
export const PATIENCE = 4

export class Weave {
  streak = 0
  best = 0
  private idle = 0

  /** 滑過一棵；回傳連續第幾棵。 */
  pass() {
    this.idle = 0
    this.best = Math.max(this.best, ++this.streak)
    return this.streak
  }
  wait(dt: number) {
    this.idle += dt
    if (this.idle > PATIENCE) this.streak = 0
  }
  /** 撞到東西，從頭數。 */
  drop() { this.streak = 0 }
}
