/** 畫質的一級。 */
export interface Quality {
  /** 視窗的每個像素最多畫幾個點 */
  ratio: number
  /** 陰影畫到玩家周圍多遠（公尺） */
  shade: number
  /** 遠處的樹少畫一半 */
  sparse: boolean
}

/** 從最好看排到最省力。 */
const LEVELS: Quality[] = [
  { ratio: 2, shade: 44, sparse: false },
  { ratio: 1.5, shade: 44, sparse: false },
  { ratio: 1, shade: 44, sparse: false },
  { ratio: 1, shade: 16, sparse: true },
  { ratio: 0.75, shade: 16, sparse: true },
  { ratio: 0.5, shade: 16, sparse: true },
]
/** 這個螢幕分得出差別的幾級。density 是螢幕的像素密度。 */
export const levelsFor = (density: number) => LEVELS.map((q) => ({ ...q, ratio: Math.min(q.ratio, density) }))
  .filter((q, i, all) => !i || q.ratio !== all[i - 1].ratio || q.sparse !== all[i - 1].sparse)

/** 每這麼多幀看一次平均，連續這麼多次太慢才降一級 */
const WINDOW = 24
const PATIENCE = 2
/** 平均一幀超過這麼久就是太慢，大約每秒 45 張 */
const SLOW = 1 / 45
/** 剛換畫面時的幾幀不算，那是在準備東西 */
const SETTLE = 20
/** 連降兩級還快不到一成，問題就不在畫質 */
const WORTH = 0.9
/** 順了這麼多次以後，可以再試試好一點的畫質 */
const RECOVERED = 25

/** 看每一幀花多久，決定畫質要降到第幾級。0 是最好看的一級。 */
export class Pace {
  level = 0
  private readonly last: number
  private skip = SETTLE
  private frames = 0
  private spent = 0
  private slow = 0
  private smooth = 0
  /** 每次降級以前，平均一幀花多久 */
  private readonly before: number[] = []
  /** 試過更好的又退回來，就不再試比這一級好的 */
  private best = 0
  private trying = false
  /** 降了也沒有變快，不再調整 */
  private capped = false

  constructor(levels: number) { this.last = levels - 1 }

  /** 換到新的畫面時呼叫；前面一直很順的話，趁這時候試試好一級的畫質。回傳畫質有沒有變。 */
  restart() {
    const better = !this.capped && this.smooth >= RECOVERED && this.level > this.best
    if (better) {
      this.level--
      this.before.pop()
      this.trying = true
    }
    this.skip = SETTLE
    this.frames = this.spent = this.slow = this.smooth = 0
    return better
  }

  /** 每一幀呼叫一次，回傳畫質有沒有變。 */
  update(seconds: number) {
    // 切到別的視窗再回來，會有一幀特別久
    if (this.capped || seconds > 0.25) return false
    if (this.skip) {
      this.skip--
      return false
    }
    this.spent += seconds
    if (++this.frames < WINDOW) return false
    const mean = this.spent / this.frames
    this.frames = this.spent = 0
    if (mean <= SLOW) {
      this.slow = 0
      this.smooth++
      return false
    }
    this.smooth = 0
    if (++this.slow < PATIENCE) return false
    this.slow = 0
    // 有些螢幕和省電模式固定每秒只給 30 張，這時降畫質只會變難看
    if (this.before.length > 1 && mean > this.before.at(-2)! * WORTH) {
      this.level -= 2
      this.capped = true
      return true
    }
    if (this.level === this.last) return false
    this.before.push(mean)
    this.level++
    if (this.trying) this.best = this.level
    this.trying = false
    return true
  }
}
