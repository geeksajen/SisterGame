import { Resort, type ResortData } from '../resort'
import naeba from './naeba.json'
import nekoma from './nekoma.json'

export type ResortId = 'naeba' | 'nekoma'
const DATA: Record<ResortId, unknown> = { naeba, nekoma }

/** 可以去的雪場，依顯示順序。 */
export const RESORTS: { id: ResortId; name: string }[] = [{ id: 'naeba', name: naeba.name }, { id: 'nekoma', name: nekoma.name }]

const loaded = new Map<ResortId, Resort>()
/** 第一次用到時才展開資料。 */
export function loadResort(id: ResortId) {
  let resort = loaded.get(id)
  if (!resort) loaded.set(id, resort = new Resort(DATA[id] as ResortData))
  return resort
}
