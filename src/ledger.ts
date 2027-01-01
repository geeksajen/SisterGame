import { anyShort, ask, place, stranger } from './depot'
import { writeChallenge } from './game/challenge'
import { readGroup, readWeek, type Group, type Member } from './game/league'
import { weekOf, type Week } from './game/league-link'

/**
 * 群組每週排名存在哪裡：Realtime Database 的 groups/代號，info 是群組的名字，weeks/第幾週/身分 是每個人的成績。
 * 和短網址一樣用一般的網路請求，不佔對戰的連線。誰能寫什麼由 firebase/database.rules.json 決定，只能改自己這一週的。
 */

/** 一個群組現在的樣子：這一週和上一週的排名，以及自己是哪一位。 */
export interface Standing { group: Group; me: string; week: Week; rows: Member[]; past: Member[] }

const read = (path: string) => ask(place(path), { cache: 'no-store' }, (answer) => answer.json() as Promise<unknown>)
async function write(path: string, value: object) {
  const { user } = await stranger()
  await ask(place(path, await user.getIdToken()), { method: 'PUT', body: JSON.stringify(value) }, async () => {})
}

/** 開一個群組，得到代號。 */
export async function found(name: string): Promise<Group> {
  const { user } = await stranger(), id = anyShort()
  await write(`groups/${id}/info`, { name, by: user.uid, made: { '.sv': 'timestamp' } })
  return { id, name, made: weekOf(Date.now()) }
}
/** 看一個群組；沒有這個群組是 null，連不上會丟出錯誤。 */
export async function visit(id: string): Promise<Standing | null> {
  const week = weekOf(Date.now()), at = (w: Week) => read(`groups/${id}/weeks/${w}`)
  const [info, now, before, { user }] = await Promise.all([read(`groups/${id}/info`), at(week), at(week - 1), stranger()]), group = readGroup(id, info)
  return group && { group, me: user.uid, week, rows: readWeek(now, week), past: readWeek(before, week - 1) }
}
/** 存自己這一週的成績。 */
export const post = (id: string, week: Week, { uid, run, first, runs }: Member) =>
  write(`groups/${id}/weeks/${week}/${uid}`, { week, code: writeChallenge(run), first, runs })
