import { Resort, type ResortData } from '../resort'
import naeba from './naeba.json'
import nekoma from './nekoma.json'

export type ResortId = 'naeba' | 'nekoma'
const DATA: Record<ResortId, unknown> = { naeba, nekoma }

/** 列表上的介紹。數字寫在這裡，不用先展開整座雪場就能顯示；測試會檢查和資料相符。 */
export interface ResortCard {
  id: ResortId
  name: string
  /** 哪個縣 */
  region: string
  /** 最高的起點到山腳的落差（公尺） */
  drop: number
  /** 有現場名稱的滑道數，不含遊戲補上的聯絡道 */
  runs: number
  /** 可以選的起點數 */
  starts: number
}

/** 可以去的雪場，依顯示順序。 */
export const RESORTS: ResortCard[] = [
  { id: 'naeba', name: naeba.name, region: '新潟縣', drop: 906, runs: 24, starts: 11 },
  { id: 'nekoma', name: nekoma.name, region: '福島縣', drop: 459, runs: 35, starts: 13 },
]

const loaded = new Map<ResortId, Resort>()
/** 第一次用到時才展開資料。 */
export function loadResort(id: ResortId) {
  let resort = loaded.get(id)
  if (!resort) loaded.set(id, resort = new Resort(DATA[id] as ResortData))
  return resort
}
