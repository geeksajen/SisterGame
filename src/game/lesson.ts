import { resortOf, type Challenge } from './challenge'
import { dailyEvent, type Day } from './daily'
import { EVENTS, type RaceEvent } from './gates'
import type { ResortId } from './resorts'
import { hasCarved, type SaveData } from './save'
import type { Input } from './skater'

/** 第一次玩的人從這裡開始，會玩但還沒選過起點的人也是：正對著苗場王子的中級道，又寬又直，放著不動也會滑到山腳，大約 30 秒。 */
export const LESSON: { resort: ResortId; start: string } = { resort: 'naeba', start: 'naeba-第8高速リフト' }
/** 首頁是哪一座雪場：有人挑戰時是比賽的那座，還沒教過的從教學那座開始，之後是上次去的。 */
export const homeOf = (save: SaveData, challenge: Challenge | null) => (challenge ? resortOf(challenge) : save.taught ? save.resort : LESSON.resort)

/** 進「即時對戰」先站在哪條賽道：用競速滑過的人是今天的每日賽道，第一次來的是固定的那條。 */
export const courseOf = (save: SaveData, today: Day): RaceEvent => (hasCarved(save) ? dailyEvent(today) : EVENTS[0])
/** 「即時對戰」的專用網址，貼在宣傳的訊息裡：打開就直接站上起點，不用先在首頁按按鈕。 */
export const DUEL_PAGE = '#duel'
export const isDuelPage = (hash: string) => hash.toLowerCase() === DUEL_PAGE

/** 依序教的三招；free 是都學會了，可以自己滑。 */
export type LessonStep = 'turn' | 'brake' | 'jump' | 'free'
const ORDER: LessonStep[] = ['turn', 'brake', 'jump', 'free']

/** 出發後先看一下風景再開始教 */
const LOOK_AROUND = 1.9
/** 左、右各按住這麼久才算會轉彎；煞車也一樣 */
const TURNED = 0.3
const BRAKED = 0.4
/** 學會一招後稱讚多久，才教下一招 */
const PRAISE = 1.2
/** 都學會以後，最後一句話留多久 */
const FAREWELL = 2.6
/** 按下跳躍後多久內離地，才算是自己跳的 */
const TAKE_OFF = 0.5

/** 介面要顯示的：正在教哪一招、第幾招，以及是不是剛學會。 */
export interface LessonState { step: LessonStep; at: number; praised: boolean }

/**
 * 第一趟邊滑邊教。只看玩家按了什麼、有沒有跳起來，不會停下遊戲，也不會擋住玩家；
 * 沒照著做就一直提醒，滑到山腳就算上完課。
 */
export class Lesson {
  step: LessonStep = 'turn'
  private wait = LOOK_AROUND
  private praise = 0
  private left = 0
  private right = 0
  private braked = 0
  /** 按下跳躍後還有多久可以算是自己跳的 */
  private pressed = 0
  private leapt = false
  private shown = 0

  /** 前進一步；剛學會一招時回傳 true。 */
  update(dt: number, input: Input, { airborne, crash }: { airborne: boolean; crash: number }) {
    this.wait = Math.max(0, this.wait - dt)
    if (this.wait) return false
    if (this.praise) {
      this.praise = Math.max(0, this.praise - dt)
      if (!this.praise) this.step = ORDER[ORDER.indexOf(this.step) + 1]
      return false
    }
    if (this.step === 'free') this.shown += dt
    else if (this.learned(dt, input, airborne, crash)) {
      this.praise = PRAISE
      return true
    }
    return false
  }

  private learned(dt: number, input: Input, airborne: boolean, crash: number) {
    if (this.step === 'turn') {
      if (input.steer < 0) this.left += dt
      if (input.steer > 0) this.right += dt
      return this.left >= TURNED && this.right >= TURNED
    }
    if (this.step === 'brake') {
      if (input.down) this.braked += dt
      return this.braked >= BRAKED
    }
    this.pressed = input.jump ? TAKE_OFF : Math.max(0, this.pressed - dt)
    if (crash > 0) this.leapt = false
    else if (airborne) this.leapt ||= this.pressed > 0
    // 站穩了才算會跳
    else if (this.leapt) return true
    return false
  }

  /** 最後一句話也說完了。在這之前畫面上只留教學，慶祝、地圖和儀表都先等一等。 */
  get over() { return this.shown > FAREWELL }
  /** 還沒開始教、或最後一句話也說完了，就是 null。 */
  get state(): LessonState | null {
    if (this.wait || this.over) return null
    return { step: this.step, at: ORDER.indexOf(this.step), praised: this.praise > 0 }
  }
}
