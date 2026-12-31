import { clamp, lerp } from './terrain'
import { say } from '../text'

export type ThemeId = 'dawn' | 'ice' | 'dusk' | 'night'

export interface Theme {
  id: ThemeId
  name: string
  /** 天空頂色／地平線色（地平線色同時是霧色） */
  top: string
  horizon: string
  snow: string
  sun: string
  ambient: string
  bounce: string
  sunPower: number
  ambientPower: number
  tree: string
  rock: string
  disc: string
  discOpacity: number
  /** 窗光、極光、星空的強度 0..1 */
  lamps: number
  aurora: number
  /** 每個區塊的景物數量 */
  sideTrees: number
  sideIce: number
  sideCabins: number
}

export const THEMES: Theme[] = [
  {
    id: 'dawn', get name() { return say.names.themes.dawn },
    top: '#4f8fdc', horizon: '#ffdcc4', snow: '#f6f7ff', sun: '#ffe2bd', ambient: '#b9d2ff', bounce: '#d9def5',
    sunPower: 2.35, ambientPower: 1.75, tree: '#2f6263', rock: '#7385a3', disc: '#fff3d6', discOpacity: 1,
    lamps: 0.12, aurora: 0, sideTrees: 20, sideIce: 0, sideCabins: 0,
  },
  {
    id: 'ice', get name() { return say.names.themes.ice },
    top: '#1f7fdb', horizon: '#d3f1ff', snow: '#ffffff', sun: '#fffaf0', ambient: '#a9dcff', bounce: '#bfe6fa',
    sunPower: 2.3, ambientPower: 1.6, tree: '#326d78', rock: '#5f8fb5', disc: '#ffffff', discOpacity: 1,
    lamps: 0, aurora: 0, sideTrees: 6, sideIce: 11, sideCabins: 0,
  },
  {
    id: 'dusk', get name() { return say.names.themes.dusk },
    top: '#5a4a9c', horizon: '#ffab78', snow: '#fbe9ee', sun: '#ffb27c', ambient: '#a99be6', bounce: '#d6a9c4',
    sunPower: 2.3, ambientPower: 1.55, tree: '#3a566b', rock: '#7d6a94', disc: '#ffe0a0', discOpacity: 1,
    lamps: 0.85, aurora: 0, sideTrees: 10, sideIce: 0, sideCabins: 2,
  },
  {
    id: 'night', get name() { return say.names.themes.night },
    top: '#0a1238', horizon: '#2b6a86', snow: '#cfe0ff', sun: '#a9c8ff', ambient: '#5a83d2', bounce: '#3b5a9a',
    sunPower: 1.4, ambientPower: 1.5, tree: '#204b58', rock: '#3e5682', disc: '#dfeaff', discOpacity: 0,
    lamps: 1, aurora: 1, sideTrees: 16, sideIce: 1, sideCabins: 1,
  },
]

export const THEME_LENGTH = 500
const BLEND_LENGTH = 110

/** 目前的場景，以及往下一個場景過渡的比例。 */
export interface Look { current: Theme; next: Theme; blend: number }

export function themeAt(distance: number): Look {
  const d = Math.max(0, distance)
  const n = Math.floor(d / THEME_LENGTH)
  const into = d - n * THEME_LENGTH
  return {
    current: THEMES[n % THEMES.length],
    next: THEMES[(n + 1) % THEMES.length],
    blend: clamp((into - (THEME_LENGTH - BLEND_LENGTH)) / BLEND_LENGTH, 0, 1),
  }
}

/** 固定在同一個場景，不隨距離改變。 */
export function lookOf(id: ThemeId): Look {
  const theme = THEMES.find((t) => t.id === id) ?? THEMES[0]
  return { current: theme, next: theme, blend: 0 }
}

/** 夜晚程度 0..1，讓角色在暗處仍然清楚。 */
export const nightOf = ({ current, next, blend }: Look) => lerp(current.aurora, next.aurora, blend)
