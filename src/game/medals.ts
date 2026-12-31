import type { ResortId } from './resorts'
import { SHRINE } from './resorts/finds'
import { STARTS } from './resorts/starts'
import type { Flow } from './flow'
import type { Purse, SaveData } from './save'

/**
 * 成就：達成條件就拿到徽章和金幣。能從成績算出來的（起點、賽道、連續天數）直接看存檔，以前達成的也會補發；
 * 其他的記在 save.deeds，只記最好的一次。名稱和說明在 src/text 的 medals，圖案在 ui/medal-art.ts。
 */

/** 存在玩家的存檔裡，定了就不能改名 */
export type MedalId = 'first' | 'tour' | 'whole' | 'shrine' | 'flow' | 'king' | 'spin' | 'animals' | 'soak' | 'clean' | 'daily' | 'duel'
/** 哪一類，決定徽章的形狀和底色 */
export type MedalKind = 'explore' | 'ride' | 'air' | 'life' | 'race' | 'friend'
/** 外圈：容易、普通、困難 */
export type Rim = 'white' | 'silver' | 'gold'
export const REWARD: Record<Rim, number> = { white: 20, silver: 50, gold: 100 }

/** 只發生一次、成績裡看不出來的事，各記最好的一次 */
export type Deed = 'run' | 'streak' | 'spin' | 'hare' | 'fox' | 'serow' | 'soak' | 'clean' | 'duel'
type Kept = Pick<SaveData, 'times' | 'races' | 'streak' | 'finds' | 'deeds'>

export interface Medal {
  id: MedalId
  kind: MedalKind
  /** 每一級要做到多少，以及那一級的外圈 */
  steps: readonly (readonly [goal: number, rim: Rim])[]
  /** 現在做到多少 */
  reach: (save: Kept) => number
}

const ridden = ({ times }: Kept) => new Set(Object.keys(times).map((key) => key.split('+')[0]))
/** 每座雪場滑過幾個起點 */
export function tally(save: Kept) {
  const done = ridden(save)
  return (Object.keys(STARTS) as ResortId[]).map((resort) => ({ resort, done: STARTS[resort].filter(([id]) => done.has(id)).length, total: STARTS[resort].length }))
}
const deed = (name: Deed) => ({ deeds }: Kept) => deeds[name] ?? 0
const once = (test: (save: Kept) => boolean) => (save: Kept) => Number(test(save))

export const MEDALS: readonly Medal[] = [
  { id: 'first', kind: 'explore', steps: [[1, 'white']], reach: once((save) => !!save.deeds.run || tally(save).some((r) => r.done)) },
  { id: 'tour', kind: 'explore', steps: [[Object.keys(STARTS).length, 'silver']], reach: (save) => tally(save).filter((r) => r.done).length },
  { id: 'whole', kind: 'explore', steps: [[1, 'silver'], [2, 'silver'], [3, 'silver'], [4, 'gold']], reach: (save) => tally(save).filter((r) => r.done === r.total).length },
  { id: 'shrine', kind: 'explore', steps: [[1, 'silver']], reach: once(({ finds }) => finds.includes(SHRINE.id)) },
  { id: 'flow', kind: 'ride', steps: [[5, 'white']], reach: deed('streak') },
  { id: 'king', kind: 'ride', steps: [[10, 'gold']], reach: deed('streak') },
  { id: 'spin', kind: 'air', steps: [[1, 'white']], reach: deed('spin') },
  { id: 'animals', kind: 'life', steps: [[3, 'white']], reach: ({ deeds }) => (['hare', 'fox', 'serow'] as const).filter((kind) => deeds[kind]).length },
  { id: 'soak', kind: 'life', steps: [[1, 'white']], reach: deed('soak') },
  { id: 'clean', kind: 'race', steps: [[1, 'white']], reach: once(({ races, deeds }) => !!deeds.clean || Object.values(races).some((r) => !r.missed)) },
  { id: 'daily', kind: 'race', steps: [[3, 'white'], [7, 'silver'], [30, 'gold']], reach: ({ streak }) => streak.count },
  { id: 'duel', kind: 'friend', steps: [[1, 'white']], reach: deed('duel') },
]

/** 拿到第幾級，以及什麼時候拿到的（毫秒） */
export type Earned = readonly [level: number, at: number]
/** 剛拿到的一級 */
export interface Won { id: MedalId; level: number; coins: number }

/** 拿到第幾級；還沒拿到是 0。 */
export const levelOf = ({ medals }: Pick<SaveData, 'medals'>, { id, steps }: Medal) => Math.min(medals[id]?.[0] ?? 0, steps.length)
/** 徽章給的金幣記在這一格。不管哪台裝置算都一樣，兩台合併時才不會領兩次。 */
export const PRIZES = 'medals'
/** 這些徽章一共給多少金幣 */
const worth = (medals: SaveData['medals']) => MEDALS.reduce((sum, m) => sum + m.steps.slice(0, levelOf({ medals }, m)).reduce((all, [, rim]) => all + REWARD[rim], 0), 0)
/** 照現有的徽章更新金幣那一格。只會變多，舊版看不懂新的徽章也不會扣掉。 */
export const prized = (purses: Record<string, Purse>, medals: SaveData['medals']): Record<string, Purse> => {
  const before = purses[PRIZES]?.[0] ?? 0, now = worth(medals)
  return now > before ? { ...purses, [PRIZES]: [now, 0] } : purses
}
/** 一共拿到幾級，用來看有沒有還沒看過的 */
export const gained = (save: Pick<SaveData, 'medals'>) => MEDALS.reduce((sum, m) => sum + levelOf(save, m), 0)

/** 看看有沒有新達成的。沒有的話 won 是空的，medals 原封不動。 */
export function award(save: Kept & Pick<SaveData, 'medals'>, now: number): { medals: SaveData['medals']; won: Won[] } {
  const won: Won[] = [], medals = { ...save.medals }
  for (const m of MEDALS) {
    const before = levelOf(save, m), reach = m.reach(save), level = m.steps.filter(([goal]) => reach >= goal).length
    // 連續天數斷了，拿到的還是留著
    if (level <= before) continue
    medals[m.id] = [level, now]
    won.push({ id: m.id, level, coins: m.steps.slice(before, level).reduce((sum, [, rim]) => sum + REWARD[rim], 0) })
  }
  return won.length ? { medals, won } : { medals: save.medals, won }
}

/** 兩台裝置的徽章都留著：級數高的那個，一樣高就照先拿到的。 */
export function mergeMedals(a: SaveData['medals'], b: SaveData['medals']) {
  const all = { ...a }
  for (const [id, mine] of Object.entries(b)) {
    const other = all[id]
    if (!other || mine[0] > other[0] || (mine[0] === other[0] && mine[1] < other[1])) all[id] = mine
  }
  return all
}
export const mergeDeeds = (a: Record<string, number>, b: Record<string, number>) =>
  Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].sort().map((key) => [key, Math.max(a[key] ?? 0, b[key] ?? 0)]))

/** 這次做到的比記著的好，才有東西要存；都沒有是 null。 */
export function outdo(deeds: Record<string, number>, now: Partial<Record<Deed, number>>): Record<string, number> | null {
  const better = Object.entries(now).filter(([key, value]) => value > (deeds[key] ?? 0))
  return better.length ? { ...deeds, ...Object.fromEntries(better) } : null
}
/** 正在滑的人做到了什麼。連續次數超過最高的目標就不用再記。 */
export const deedsOf = ({ flow, whirls }: { flow: Pick<Flow, 'streak'>; whirls: number }): Partial<Record<Deed, number>> =>
  ({ streak: Math.min(flow.streak, 10), spin: Math.min(whirls, 1) })

/** 還沒全部拿到的，離下一級多遠；拿到最高級，或只要做一次的，是 null。 */
export function progress(save: Kept & Pick<SaveData, 'medals'>, m: Medal): { done: number; total: number; resort?: ResortId } | null {
  const next = m.steps[levelOf(save, m)]
  if (!next) return null
  if (m.id === 'whole') {
    // 差最少的那一座
    const [near] = tally(save).filter((r) => r.done < r.total).sort((a, b) => b.done / b.total - a.done / a.total)
    return near ?? null
  }
  return next[0] > 1 ? { done: Math.min(m.reach(save), next[0]), total: next[0] } : null
}
/** 拿到的徽章，最近的在前面。 */
export const latest = (save: Pick<SaveData, 'medals'>) => MEDALS.filter((m) => levelOf(save, m)).sort((a, b) => save.medals[b.id][1] - save.medals[a.id][1])
