import { readChallenge } from './challenge'
import { extendBack, forget, type Day, type Streak } from './daily'
import { mergeDeeds, mergeMedals, prized } from './medals'
import { findOutfit } from './outfits'
import { balance, parseSave, type Purse, type SaveData } from './save'

/** 一個帳號的進度：從這台裝置和雲端合成一份。合幾次、先合哪一邊，結果都一樣，所以隨時可以重來。 */

/** 造型、雪板和名字一起換，才不會一半是這台、一半是那台的 */
const LOOK = ['outfit', 'board', 'spare', 'stance', 'lookAt'] as const
/** 要存到雲端的；聲音、操作方式這些每台裝置自己決定 */
const KEPT = ['best', 'bestDistance', 'farthest', 'finds', 'taught', 'times', 'traces', 'races', 'streak', 'ghosts', 'purses', 'name', 'medals', 'deeds'] as const

/** 每個鍵留 quicker 說比較好的那一邊，回傳用的是哪一邊的。 */
function choose<T>(theirs: Record<string, T>, mine: Record<string, T>, quicker: (mine: T, theirs: T) => boolean) {
  const kept = { ...theirs }
  for (const [key, value] of Object.entries(mine)) if (!(key in kept) || quicker(value, kept[key])) kept[key] = value
  return kept
}
function paceOf(code: string) {
  const run = readChallenge(code)
  return run && typeof run === 'object' ? run.time : Infinity
}
function mergePurses(a: Record<string, Purse>, b: Record<string, Purse>) {
  const all = { ...a }
  // 一格只有一台裝置會寫，而且只會變大
  for (const [id, [earned, spent]] of Object.entries(b)) all[id] = [Math.max(earned, all[id]?.[0] ?? 0), Math.max(spent, all[id]?.[1] ?? 0)]
  return all
}
/** 兩台輪流滑，日子接得起來就算連續。 */
function mergeStreaks(a: Streak, b: Streak): Streak {
  const [late, early] = a.day > b.day || (a.day === b.day && a.count >= b.count) ? [a, b] : [b, a]
  return extendBack(late, early)
}

/** 換造型、雪板或名字時照後來的；一樣新的話照雲端的。 */
const newer = (mine: SaveData, theirs: SaveData) => mine.lookAt > theirs.lookAt

/** 把雲端的進度合進這台裝置的存檔。每台裝置自己的設定不變。 */
export function merge(mine: SaveData, theirs: SaveData, today: Day): SaveData {
  const times = choose(theirs.times, mine.times, (a, b) => a < b), medals = mergeMedals(theirs.medals, mine.medals)
  const purses = prized(mergePurses(theirs.purses, mine.purses), medals)
  const look = newer(mine, theirs) ? mine : theirs, other = look === mine ? theirs : mine
  return {
    ...mine,
    ...Object.fromEntries(LOOK.map((key) => [key, look[key]])),
    name: look.name || other.name,
    best: Math.max(mine.best, theirs.best), bestDistance: Math.max(mine.bestDistance, theirs.bestDistance), farthest: Math.max(mine.farthest, theirs.farthest),
    finds: [...new Set([...theirs.finds, ...mine.finds])].sort(),
    taught: mine.taught || theirs.taught,
    owned: [...new Set([...theirs.owned, ...mine.owned])],
    times,
    // 分段時間要和留下來的最佳時間是同一趟
    traces: Object.fromEntries(Object.keys({ ...theirs.traces, ...mine.traces }).map((key) => [key, (times[key] === theirs.times[key] ? theirs.traces[key] ?? mine.traces[key] : mine.traces[key] ?? theirs.traces[key])])),
    races: forget(choose(theirs.races, mine.races, (a, b) => a.time < b.time), today),
    ghosts: forget(choose(theirs.ghosts, mine.ghosts, (a, b) => a !== b && paceOf(a) < paceOf(b)), today),
    streak: mergeStreaks(mine.streak, theirs.streak),
    medals, deeds: mergeDeeds(theirs.deeds, mine.deeds),
    purses, coins: balance(purses),
  }
}

/** 讀雲端的那一串字；還沒有或壞掉就是 null。 */
function open(raw: string | null): Record<string, unknown> | null {
  try {
    const kept: unknown = JSON.parse(raw ?? 'null')
    return kept && typeof kept === 'object' && !Array.isArray(kept) ? kept as Record<string, unknown> : null
  } catch {
    return null
  }
}

/** 和雲端交換：save 是合好的存檔，raw 是要寫回雲端的。別台裝置的遊戲比較新時，看不懂的東西原封不動留著。 */
export function exchange(mine: SaveData, raw: string | null, today: Day): { save: SaveData; raw: string } {
  const cloud = open(raw), theirs = parseSave(cloud ? JSON.stringify(cloud) : null), save = cloud ? merge(mine, theirs, today) : mine
  const owned = Array.isArray(cloud?.owned) ? cloud.owned.filter((id) => typeof id === 'string') : []
  return {
    save,
    raw: JSON.stringify({
      ...cloud,
      ...Object.fromEntries(KEPT.map((key) => [key, save[key]])),
      ...(!cloud || newer(mine, theirs) ? Object.fromEntries(LOOK.map((key) => [key, mine[key]])) : {}),
      owned: [...new Set([...owned, ...save.owned])],
    }),
  }
}

/** 登出以後的存檔：進度都在雲端，這台裝置從頭開始，只留下操作方式和聲音這些設定。 */
export function cleared(save: SaveData): SaveData {
  const { muted, jumpMode, sky, resort, hud, crowd, shadow, oneHand, hand, challenge, shelved, tries, glances, mapHints, picked, viewed, groups } = save
  return { ...parseSave(null), muted, jumpMode, sky, resort, hud, crowd, shadow, oneHand, hand, challenge, shelved, tries, glances, mapHints, picked, viewed, groups, taught: true, nudged: true }
}

/** 把這台裝置的進度記在帳號下。id 是給這台裝置的新記號。原本是別人的進度就不帶過去。 */
export function claim(save: SaveData, owner: string, id: string): SaveData {
  if (save.owner === owner) return save
  const mine = save.owner ? cleared(save) : save, plain = parseSave(null)
  const fresh = !mine.name && LOOK.every((key) => key === 'lookAt' || mine[key] === plain[key])
  const { '': guest, ...purses } = mine.purses
  return {
    ...mine, owner, nudged: true,
    // 帳號裡已經有造型時照帳號的，所以這台的只算很久以前換的
    lookAt: fresh ? 0 : 1,
    ...(mine.purse ? {} : { purse: id, purses: guest ? { ...purses, [id]: guest } : purses }),
  }
}

/** 有值得保存的東西了：買過造型，或滑完過一趟。 */
export const worthKeeping = (save: SaveData) => save.owned.some((id) => findOutfit(id).price > 0) || Object.keys(save.times).length + Object.keys(save.races).length > 0
