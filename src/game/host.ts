import type { Company } from './company'
import { GAP, type Route } from './ghost'
import type { LessonState } from './lesson'
import type { Resort, Run } from './resort'

/**
 * 小甯在首頁揮手邀請，按「開始滑」以後先滑出去。第一趟一路帶到山腳，每教一招就先做一次；
 * 平常只送一小段，停在路邊揮手。她沿著雪道中間左右轉著滑，怎麼等人、怎麼讓開用 Company。
 */

/** 滑多快（公尺／秒），以及幾秒加速到那麼快 */
const PACE = 27
const SPEED_UP = 3
/** 離中線最多幾公尺、幾秒左右各轉一次；離雪道邊緣至少留幾公尺 */
const SWAY = 1.6
const PERIOD = 3
const MARGIN = 3
/** 平常送幾公尺就停 */
const SEND_OFF = 130
/** 雪道盡頭離終點線不到幾公尺就直接滑過去，停在線前幾公尺 */
const LAST_LEG = 80
const SHORT = 5

/** 沿著 run 從 along 開始的路；all 是一路到這條雪道的盡頭。剩下的路太短就是 null。 */
export function leadRoute(resort: Resort, { run, along }: { run: Run; along: number }, all: boolean): Route | null {
  const end = Math.min(run.through, all ? Infinity : along + SEND_OFF)
  if (end - along < 40) return null
  const x: number[] = [], z: number[] = []
  for (let t = 0, at = along; at < end; t += GAP) {
    const p = resort.pointOn(run, at), side = Math.sin((t / PERIOD) * Math.PI * 2) * Math.max(0, Math.min(SWAY, resort.widthAt(run, at) - MARGIN)) * Math.min(1, t / SPEED_UP)
    x.push(p.x + Math.cos(p.heading) * side)
    z.push(p.z + Math.sin(p.heading) * side)
    at += GAP * PACE * Math.min(1, 0.4 + t / SPEED_UP)
  }
  // 雪道的盡頭離終點還有一段時，直直滑到終點線前
  const [ex, ez] = [x[x.length - 1], z[z.length - 1]], goal = resort.toFinish(ex, ez)
  if (all && goal.gap < LAST_LEG) for (let s = GAP * PACE; s < goal.gap - SHORT; s += GAP * PACE) {
    x.push(ex + (goal.x - ex) * (s / goal.gap))
    z.push(ez + (goal.z - ez) * (s / goal.gap))
  }
  return { gap: GAP, x, z, lift: x.map(() => 0) }
}

/** 正在示範哪一招；cheer 是到山腳了，舉手歡呼。 */
export type Act = 'turn' | 'brake' | 'jump' | 'cheer' | null
export function actOf(lesson: LessonState | null, mate: Pick<Company, 'done'> | null, finished = false): Act {
  if (!mate) return null
  if (mate.done || finished) return 'cheer'
  return !lesson || lesson.praised || lesson.step === 'free' ? null : lesson.step
}

/** 示範跳躍：每隔幾秒跳一次，離地幾公尺 */
const HOP = { every: 2.4, lasts: 0.75, high: 1 }
export function hopAt(time: number) {
  const u = (time % HOP.every) / HOP.lasts
  return u < 1 ? HOP.high * 4 * u * (1 - u) : 0
}

/** 她說什麼：剛出發的時候招呼一聲，滑完說再見；其他時候不說話，教學的卡片就是她在說。 */
export type Line = 'follow' | 'bye' | null
/** 剛出發的那句話留幾秒；教學的卡片出來以前就要說完 */
const SPOKEN = 1.8
export const lineOf = (clock: number): Line => (clock < SPOKEN ? 'follow' : null)
