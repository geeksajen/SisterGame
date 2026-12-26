import { CHUNK } from './course'
import { avalanchePace, MAX_GAP, Sim, START_GAP } from './sim'
import type { Input, JumpMode } from './skater'
import { clamp, groundHeight } from './terrain'

/** 兩人比賽的規則：同一條賽道、同一場雪崩，先到終點的人贏。 */

export const RACE_DISTANCE = 2000
export const COUNTDOWN = 3
/** 起點兩人各往左右站開的距離 */
const SIDE = 1.5
/** 過終點後各往左右停開的距離 */
const PARK = 2.6
/** 第一名抵達後，最多再等另一位多久 */
const WAIT_FOR_SECOND = 10
/** 兩人都抵達後，留一點時間慶祝 */
const CELEBRATE = 2.5
/** 落後超過 FROM 公尺開始補償，到 FULL 公尺時補到最多 */
const CATCH_UP_FROM = 10
const CATCH_UP_FULL = 90

export class Race {
  /** 左、右兩位玩家。各有一份相同的賽道，所以金幣和投遞圈不用搶 */
  readonly sims: [Sim, Sim]
  countdown = COUNTDOWN
  over = false
  private avalanche = -START_GAP
  private sinceFirst = 0
  private sinceBoth = 0

  constructor(seed: number, jumpMode: JumpMode, distance = RACE_DISTANCE) {
    this.sims = [new Sim(seed, jumpMode, distance), new Sim(seed, jumpMode, distance)]
    this.sims.forEach((s, i) => {
      s.x += i ? SIDE : -SIDE
      s.y = groundHeight(s.x, s.z)
      s.parkOffset = i ? PARK : -PARK
      // 終點後面清出停下的空間，也不會有東西擋住慶祝的鏡頭
      const last = Math.floor(distance / CHUNK)
      for (const c of [0, 1, 2].map((n) => s.course.chunk(last + n))) {
        c.coins = c.coins.filter((coin) => -coin.z < distance)
        c.obstacles = c.obstacles.filter((o) => -o.z < distance || Math.abs(o.x - s.course.lane(o.z)) > PARK + 4)
      }
    })
  }

  /** 先抵達的玩家；還沒有人抵達或完全同時則為 null。 */
  get winner(): 0 | 1 | null {
    const [a, b] = this.sims.map((s) => s.finishTime ?? Infinity)
    return a === b ? null : a < b ? 0 : 1
  }

  update(dt: number, inputs: readonly Input[]) {
    if (this.countdown > 0) {
      this.countdown = Math.max(0, this.countdown - dt)
      return
    }
    const [a, b] = this.sims
    const behind = (lead: number) => clamp((lead - CATCH_UP_FROM) / (CATCH_UP_FULL - CATCH_UP_FROM), 0, 1)
    a.catchUp = behind(b.distance - a.distance)
    b.catchUp = behind(a.distance - b.distance)

    const digging = this.sims.map((s) => s.buried > 0)
    this.sims.forEach((s, i) => s.update(dt, inputs[i]))
    const dugOut = this.sims.some((s, i) => digging[i] && s.buried === 0)
    this.moveAvalanche(dt, dugOut)

    const finished = this.sims.filter((s) => s.finishTime !== null).length
    if (finished > 0) this.sinceFirst += dt
    if (finished > 1) this.sinceBoth += dt
    if (!this.over && (this.sinceBoth > CELEBRATE || this.sinceFirst > WAIT_FOR_SECOND)) {
      this.over = true
      for (const s of this.sims) if (!s.coasting) s.retire()
    }
  }

  /** 雪崩追著落後的人；有人被埋住時停下來等，爬出來後退回起始距離。 */
  private moveAvalanche(dt: number, dugOut: boolean) {
    const racing = this.sims.filter((s) => !s.coasting)
    if (racing.length && !racing.some((s) => s.buried > 0)) {
      const last = Math.min(...racing.map((s) => s.distance))
      this.avalanche += avalanchePace(last, last - this.avalanche) * dt
      this.avalanche = dugOut ? last - START_GAP : Math.max(this.avalanche, last - MAX_GAP)
      for (const s of racing) if (s.distance <= this.avalanche) s.bury()
    }
    for (const s of this.sims) s.avalanche = this.avalanche
  }
}
