/** 把整數寫成網址能用的字，愈靠近 0 的數字用愈少的字。挑戰連結靠它才不會太長。 */

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
/** 每個字裝幾個位元 */
const EACH = 6
/** 一列數字的寫法：先寫 v 除以 2 的 k 次方的商（幾個 1 再一個 0），再寫餘數。商到 STEEP 就改用 WHOLE 個位元直接寫 */
const STEEP = 16
const WHOLE = 26
const KINDS = 4

/** 有正負的整數換成 0、1、2…，愈靠近 0 愈小。 */
const fold = (v: number) => (v < 0 ? -2 * v - 1 : 2 * v)
const unfold = (n: number) => (n % 2 ? -(n + 1) / 2 : n / 2)

export class BitWriter {
  private readonly bits: number[] = []

  /** 固定用 count 個位元寫一個 0 以上的整數。 */
  raw(value: number, count: number) {
    if (!Number.isInteger(value) || value < 0 || value >= 2 ** count) throw new RangeError(`${value} 放不進 ${count} 個位元`)
    for (let i = count - 1; i >= 0; i--) this.bits.push(Math.floor(value / 2 ** i) % 2)
  }

  /** 一列整數，挑最省的寫法。有幾個要另外寫，讀的時候才知道。 */
  series(values: readonly number[]) {
    const list = values.map(fold)
    const cost = (k: number) => list.reduce((sum, v) => sum + (v >> k < STEEP ? (v >> k) + 1 + k : STEEP + WHOLE), 0)
    let best = 0
    for (let k = 1; k < 2 ** KINDS; k++) if (cost(k) < cost(best)) best = k
    this.raw(best, KINDS)
    for (const v of list) {
      const times = Math.min(STEEP, v >> best)
      for (let i = 0; i < times; i++) this.bits.push(1)
      if (times === STEEP) this.raw(v, WHOLE)
      else {
        this.bits.push(0)
        this.raw(v % 2 ** best, best)
      }
    }
  }

  toString() {
    let text = ''
    for (let i = 0; i < this.bits.length; i += EACH) {
      let n = 0
      for (let j = 0; j < EACH; j++) n = n * 2 + (this.bits[i + j] ?? 0)
      text += LETTERS[n]
    }
    return text
  }
}

/** 照寫的順序讀回來；內容不夠長或有奇怪的字時丟出 RangeError。 */
export class BitReader {
  private readonly text: string
  private at = 0

  constructor(text: string) { this.text = text }

  /** 已經讀掉幾個字。 */
  get length() { return Math.ceil(this.at / EACH) }

  private bit() {
    const n = LETTERS.indexOf(this.text[Math.floor(this.at / EACH)] ?? '?')
    if (n < 0) throw new RangeError('內容不完整')
    return (n >> (EACH - 1 - (this.at++ % EACH))) & 1
  }

  raw(count: number) {
    let n = 0
    for (let i = 0; i < count; i++) n = n * 2 + this.bit()
    return n
  }

  series(count: number) {
    const k = this.raw(KINDS), list: number[] = []
    for (let i = 0; i < count; i++) {
      let times = 0
      while (times < STEEP && this.bit()) times++
      list.push(unfold(times === STEEP ? this.raw(WHOLE) : times * 2 ** k + this.raw(k)))
    }
    return list
  }
}
