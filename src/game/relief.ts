import { clamp } from './terrain'

/**
 * 樹林區裡看得到也滑得到的高低差：一波一波的大起伏，和兩側高、中間低的溪溝。
 * 直接加在地形的高度格子上，所以坡度、速度和起跳都跟著變；和 drift.ts 只有樣子的小起伏不同。
 */
export interface ReliefData {
  /** 大起伏從谷底到頂上多高（公尺） */
  swell: number
  /** 溪溝：從樹林裡幾公尺到幾公尺，左側和右側的岸各加高多少；斜著下坡的地方，低的那一側要加得多 */
  gully?: { from: number; to: number; banks: [left: number, right: number] }
}

/** 平均多長一波，長短差多少（弧度）、多長變一次，以及往旁邊每公尺差多少，頂才不會是一條直線 */
const WAVE = 32, UNEVEN = 1.1, UNEVEN_LENGTH = 74, SKEW = 0.045
/** 高度格子每 8 公尺一點又拉順過，短的起伏會變矮，先放大補回來 */
const SOFTENED = 1.5
/** 頭尾和兩側這麼寬慢慢變平 */
const EASE_ENDS = 42, EASE_SIDE = 12
/** 溪溝的底多寬、側壁多寬（中間到一邊），頭尾多長慢慢變深；溝裡的起伏剩幾成 */
const BED = 2.5, BANK = 13, MOUTH = 28, CALM = 0.55
/** 溪底往下挖多深（公尺） */
const SCOUR = 0.8

const smooth = (t: number) => { const k = clamp(t, 0, 1); return k * k * (3 - 2 * k) }

/** 樹林區裡 along 的位置、往右 side 公尺，要比原本高多少。lane 是小路在中線右邊幾公尺，溪溝順著它彎。 */
export function reliefHeight({ swell, gully }: ReliefData, along: number, side: number, half: number, length: number, lane: number) {
  const fade = smooth(Math.min(along, length - along) / EASE_ENDS) * smooth((half - Math.abs(side)) / EASE_SIDE)
  if (!fade) return 0
  const cut = gully ? smooth(Math.min(along - gully.from, gully.to - along) / MOUTH) : 0
  const wave = Math.sin((along / WAVE) * Math.PI * 2 + Math.sin((along / UNEVEN_LENGTH) * Math.PI * 2) * UNEVEN + side * SKEW)
  const bank = gully ? gully.banks[side < lane ? 0 : 1] * SOFTENED * smooth((Math.abs(side - lane) - BED) / BANK) - SCOUR : 0
  return fade * ((swell / 2) * SOFTENED * wave * (1 - cut * (1 - CALM)) + bank * cut)
}
