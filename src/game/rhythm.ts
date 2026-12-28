import { laneNear, LANE, rowOf, weaveAt, type MogulSpot } from './moguls'
import { clamp } from './terrain'

/**
 * 在饅頭道上怎麼滑：每過一排雪包換一次邊，跟上節奏就愈滑愈快；一直按著加速直直衝會被彈起來。
 * 放開左右鍵一陣子，就自己慢慢繞著雪包滑下去。兩種操控、每塊板都一樣。
 */

/** 放開左右鍵這麼久以後自己滑 */
const LET_GO = 0.8
/** 按住同一邊超過這麼久就是想橫著滑出去，不再幫忙 */
const HOLD = 0.8
/** 換邊時離下坡方向轉開多少（弧度） */
const SWING = 0.6
/** 自己滑、自己控制時的速度，連續每多一顆快多少、最多快多少，以及按著加速再快多少 */
const EASY = 6.5
const BASE = 8.5
const FASTER = 0.35
const MOST = 3.5
const PUSH = 4.5
/** 沒換邊又比這還快，就會被雪包彈起來；按著加速直直衝時比較容易 */
const JOLT = 13
const JOLT_PUSH = 9
/** 往旁邊滑進雪包之間的力道，以及每秒最多幾公尺 */
const PULL = 2.5
const SLIDE = 1.4
/** 自己滑時看多遠 */
const AHEAD = 3.2

/** 這一步要怎麼滑：heading 是要轉向哪裡（null 是完全自己控制），shift 是往旁邊滑多快，cap 是最快多快。 */
export interface Guidance { heading: number | null; shift: number; cap: number; beat: 'clean' | 'jolt' | null }

export class Rhythm {
  /** 連續跟上了幾顆，以及這一趟最多幾顆 */
  streak = 0
  best = 0
  /** 正在自己滑 */
  auto = true
  /** 最後一次往哪邊轉；0 是還沒轉過 */
  side = 0
  private lane: number
  private row: number
  private turned = false
  private missed = 0
  private held = 0
  private loose = LET_GO

  constructor({ field, s, u }: MogulSpot) {
    this.row = rowOf(s)
    this.lane = laneNear(field, u)
  }

  step(dt: number, { field, s, u }: MogulSpot, steer: number, lean: number, speed: number, pushing: boolean): Guidance {
    const way = Math.sign(steer)
    this.loose = way || pushing ? 0 : this.loose + dt
    if (way && way !== this.side) {
      this.side = way
      this.turned = true
      this.held = 0
    } else this.held = way ? this.held + dt : 0
    const auto = this.loose >= LET_GO
    if (auto && !this.auto) {
      this.lane = laneNear(field, u)
      this.side = this.streak = 0
    }
    this.auto = auto

    let beat: Guidance['beat'] = null
    if (rowOf(s) > this.row) {
      this.row = rowOf(s)
      if (!auto) beat = this.pass({ field, s, u }, speed > (pushing ? JOLT_PUSH : JOLT))
      this.turned = false
    }

    const free = this.held > HOLD
    // 沒有跟著節奏時完全自己控制，不要往旁邊拉
    const shift = auto || this.streak > 0 && !free ? clamp((weaveAt(this.lane, s) - u) * PULL, -SLIDE, SLIDE) : 0
    if (auto) return { heading: field.heading + Math.atan2(weaveAt(this.lane, s + AHEAD) - u, AHEAD), shift, cap: EASY, beat }
    return { heading: free ? null : field.heading + lean * SWING, shift, cap: BASE + Math.min(MOST, this.streak * FASTER) + (pushing ? PUSH : 0), beat }
  }

  /** 過了一排雪包。慢慢換邊、隔一排才換一次也可以，連續兩排沒換才算斷掉。 */
  private pass({ field, u }: MogulSpot, hard: boolean): Guidance['beat'] {
    if (this.turned) {
      this.missed = 0
      this.best = Math.max(this.best, ++this.streak)
      const lane = laneNear(field, u, this.row, this.side)
      // 換到旁邊那條路就好，不要一下拉太遠
      if (Math.abs((lane + 0.5) * LANE - u) < LANE * 1.2) this.lane = lane
      return 'clean'
    }
    if (++this.missed < 2 && this.streak) return null
    this.streak = 0
    return hard ? 'jolt' : null
  }

  /** 跳在空中時，底下的雪包不算。 */
  skip({ s }: MogulSpot) {
    this.row = Math.max(this.row, rowOf(s))
    this.turned = false
  }
}
