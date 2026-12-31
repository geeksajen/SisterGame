import { clamp, damp } from './terrain'

/**
 * 雪場的空中動作：想轉幾度就轉幾度，轉到了就停住。
 * 手指滑多遠就轉多少；按鈕和鍵盤一次 45 度。身體有重量，慢慢加速，快到時再慢下來。
 */

/**
 * reach 是手指滑幾像素轉 90 度，far 是滑超過幾像素就一直轉；
 * cruise 轉小角度、whirl 轉大角度時最快多快（弧度／秒），heavy 是多快加到那個速度（愈小身體愈重）；
 * flip 是空翻一圈幾秒，hurry 是滯空不夠久時最多加快幾倍
 */
export interface Flair { reach: number; far: number; cruise: number; whirl: number; heavy: number; flip: number; hurry: number }
export const FLAIR: Flair = { reach: 85, far: 150, cruise: 4.6, whirl: 7.2, heavy: 34, flip: 0.8, hurry: 1.9 }
/** 正在轉的一個方向：轉到 goal 為止，滯空夠久才會開始 */
export interface Whirl { at: number; rate: number; goal: number }
/** 落地前留多少時間站穩（秒） */
const STAND = 0.12
/** 轉到不到這麼多就放開，會轉回來；超過就轉完 */
const COMMIT = 0.25
/** 推進一步。want 是想往哪邊轉，unit 是轉多少站得穩，lap 是轉一圈幾秒，left 是還有幾秒落地。 */
export function whirl(w: Whirl, want: number, unit: number, lap: number, hurry: number, left: number, dt: number): Whirl {
  const base = (Math.PI * 2) / lap
  let { goal } = w
  const gap = goal - w.at, way = Math.sign(gap)
  // 快轉完還按著，時間也夠，就接著再轉一次，中間不會停
  if (want && (!way || (way === want && Math.abs(gap) < base * 0.12)) && left > (unit + Math.abs(gap)) / (base * hurry) + STAND + 0.03) goal += want * unit
  else if (!want && way && unit - Math.abs(gap) < unit * COMMIT) goal -= way * unit
  const far = goal - w.at
  if (Math.abs(far) < 0.02) return { at: goal, rate: 0, goal }
  const quick = clamp(Math.abs(far) / Math.max(0.05, left - STAND), base, base * hurry)
  const rate = damp(w.rate, Math.sign(far) * Math.min(quick, Math.abs(far) * 14 + 0.8), 24, dt), at = w.at + rate * dt
  return (goal - at) * far <= 0 ? { at: goal, rate: 0, goal } : { at, rate, goal }
}

/** 雙板落地時最多可以偏這麼多（弧度），再多就要轉完一圈；想轉超過 OVER 才算要轉一圈 */
const BROADSIDE = Math.PI / 2
const OVER = 2.3
const LAP = Math.PI * 2
/** 趕著落地時最快轉多快（弧度／秒） */
const RUSH = 12
/** 按鈕和鍵盤：一次轉 45 度，按著時在 45、90 度各停多久（秒），之後每隔多久再加 45 度 */
export const NOTCH = Math.PI / 4
export const PAUSES = [0.36, 0.3, 0.12]
/** 手指移動這麼少不算（像素） */
export const STEADY = 8
/** 左右轉：身體有重量，慢慢加速轉向 aim，快到時再慢下來。bound 是雙板轉過頭以後要轉到的整圈。 */
export interface Swivel { at: number; rate: number; aim: number; bound: number | null }
export function swivel({ at, rate, aim, bound }: Swivel, whole: boolean, tucked: boolean, { cruise, whirl: quick, heavy }: Flair, left: number, dt: number): Swivel {
  let goal = aim
  if (whole) {
    // 雙板不能倒著落地：時間夠就轉完一圈，不夠就停在側面
    const lap = Math.round(at / LAP) * LAP, over = aim - lap, way = Math.sign(over)
    if (bound === null && Math.abs(over) > OVER && left > (LAP - (at - lap) * way) / RUSH + STAND + 0.06) bound = lap + way * LAP
    if (bound !== null && Math.abs(bound - at) < 0.3) {
      if ((aim - bound) * Math.sign(rate) < OVER) aim = Math.abs(aim - bound) > BROADSIDE ? bound : aim
      bound = null
    }
    goal = bound ?? lap + clamp(aim - lap, -BROADSIDE, BROADSIDE)
  }
  const far = goal - at
  // 縮起來抓板轉得比較快；快落地了就趕一點
  const cap = Math.max((Math.abs(far) > 1.7 ? quick : cruise) * (tucked ? 1.25 : 1), Math.min(RUSH, Math.abs(far) / Math.max(0.05, left - STAND)))
  const push = heavy * (cap > quick ? 2.2 : 1)
  rate += clamp((clamp(far * 7, -cap, cap) - rate) * 16, -push, push) * dt
  return { at: at + rate * dt, rate, aim, bound }
}
