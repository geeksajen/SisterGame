import { cleanName, readChallenge, type Challenge } from './challenge'
import { isCode, isShort } from './short-link'
import { weekOf, weeklyEvent, type Week } from './league-link'

/**
 * 群組每週排名：朋友各滑各的，滑的是同一條每週賽道，比誰快。每個人每週只留最快的一趟（有影子），下一個人滑的時候追前一名。
 * 資料是別人寫的，讀的時候每一項都要檢查。怎麼存在 src/ledger.ts。
 */

/** 一個人這一週的成績。first 是第一次滑的時間，runs 是滑了幾趟。 */
export interface Member { uid: string; run: Challenge; first: number; runs: number }
export interface Group { id: string; name: string; /** 哪一週開的 */ made: Week }
/** 去過的群組，記在這台裝置。seen 是看過哪一週的頒獎。 */
export interface Joined { id: string; name: string; seen: Week }

/** 記住幾個群組 */
const MOST = 8
/** 一週最多看幾個人；群組大到放不下時，後面的不看 */
const CROWD = 60
/** 一個人一週最多記幾趟 */
const RUNS = 9999

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null
const isCount = (v: unknown, most: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= most

export function readGroup(id: string, raw: unknown): Group | null {
  if (!isObject(raw) || typeof raw.name !== 'string' || typeof raw.made !== 'number') return null
  const name = cleanName(raw.name)
  return name ? { id, name, made: weekOf(raw.made) } : null
}
/** 存檔裡去過的群組。 */
export const readJoined = (raw: unknown): Joined[] => (Array.isArray(raw) ? raw : []).flatMap((v: unknown) => {
  if (!isObject(v) || typeof v.id !== 'string' || !isShort(v.id) || typeof v.name !== 'string' || typeof v.seen !== 'number') return []
  const name = cleanName(v.name)
  return name ? [{ id: v.id, name, seen: v.seen }] : []
}).slice(0, MOST)
/** 剛打開一個群組：排到最前面。 */
export const joined = (groups: readonly Joined[], { id, name }: Group, seen: Week): Joined[] =>
  [{ id, name, seen }, ...groups.filter((g) => g.id !== id)].slice(0, MOST)

/** 誰排前面；一樣快的話，兩支手機要排得一樣。 */
export const faster = (a: Member, b: Member) => a.run.time - b.run.time || (a.uid < b.uid ? -1 : 1)

/** 資料庫裡一週的成績，從最快的排起；賽道不對或讀不出來的不算。 */
export function readWeek(raw: unknown, week: Week): Member[] {
  if (!isObject(raw)) return []
  const { id } = weeklyEvent(week)
  return Object.entries(raw).flatMap(([uid, v]) => {
    if (!isObject(v) || !isCode(v.code) || typeof v.first !== 'number' || !isCount(v.runs, RUNS)) return []
    const run = readChallenge(v.code)
    if (typeof run === 'string' || !('event' in run.course) || run.course.event !== id || !run.board || !(v.first >= run.time)) return []
    return [{ uid, run, first: v.first, runs: v.runs }]
  }).sort(faster).slice(0, CROWD)
}

/** 第幾名，從 1 開始；還沒滑過是 null。 */
export const placeOf = (rows: readonly Member[], uid: string) => rows.findIndex((m) => m.uid === uid) + 1 || null
/** 這一趟要追誰：前一名。還沒滑過的先追最後一名，追得到才會想再追下一個；第一名、或還沒有人滑是 null。 */
export function targetOf(rows: readonly Member[], uid: string): Member | null {
  const place = placeOf(rows, uid)
  return (place ? rows[place - 2] : rows.at(-1)) ?? null
}
/** 滑完一趟以後的排名：留最快的那一趟，名字和造型跟著換成現在的。 */
export function addRun(rows: readonly Member[], uid: string, run: Challenge): Member[] {
  const before = rows.find((m) => m.uid === uid)
  const mine = !before ? { uid, run, first: run.time, runs: 1 }
    : { uid, run: run.time < before.run.time ? run : { ...before.run, name: run.name, outfit: run.outfit }, first: before.first, runs: Math.min(RUNS, before.runs + 1) }
  return [...rows.filter((m) => m.uid !== uid), mine].sort(faster)
}
/** 剛剛那一趟讓名次怎麼變：from 是 null 就是第一次上榜；passed 是超過的人裡排最前面的。 */
export interface Climb { from: number | null; to: number; passed: string | null }
export function climbOf(before: readonly Member[], rows: readonly Member[], uid: string): Climb {
  const from = placeOf(before, uid), to = placeOf(rows, uid)!, behind = rows[to]
  return { from, to, passed: (from ?? before.length + 1) > to && behind && before.some((m) => m.uid === behind.uid) ? behind.run.name : null }
}

/** 一週結束時的兩個小獎：比第一次滑快最多的人，以及滑最多趟的人。都沒有就是 null。 */
export function prizes(rows: readonly Member[]) {
  const top = (score: (m: Member) => number, least: number) => {
    const best = rows.reduce<Member | null>((a, m) => (score(m) >= least && (!a || score(m) > score(a)) ? m : a), null)
    return best && { name: best.run.name, score: score(best) }
  }
  return { gain: top((m) => Math.round((m.first - m.run.time) * 100) / 100, 0.01), runs: top((m) => m.runs, 2) }
}
