import { Resort, type ResortData } from '../resort'
import { loadWords, say } from '../../text'
import { opening } from '../../text/opening'

export type ResortId = 'naeba' | 'nekoma' | 'rusutsu' | 'kiroro'
/** 每座的資料有幾百 KB，要去的時候才下載 */
const DATA: Record<ResortId, () => Promise<{ default: unknown }>> = {
  naeba: () => import('./naeba.json'),
  nekoma: () => import('./nekoma.json'),
  rusutsu: () => import('./rusutsu.json'),
  kiroro: () => import('./kiroro.json'),
}

/** 列表上的介紹。寫在這裡，不用先下載整座雪場就能顯示；測試會檢查和資料相符。 */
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
  { id: 'naeba', name: opening.resorts.naeba, get region() { return say.names.regions.naeba }, drop: 888, runs: 24, starts: 11 },
  { id: 'nekoma', name: opening.resorts.nekoma, get region() { return say.names.regions.nekoma }, drop: 459, runs: 36, starts: 13 },
  { id: 'rusutsu', name: opening.resorts.rusutsu, get region() { return say.names.regions.rusutsu }, drop: 532, runs: 37, starts: 14 },
  { id: 'kiroro', name: opening.resorts.kiroro, get region() { return say.names.regions.kiroro }, drop: 609, runs: 25, starts: 8 },
]

export const readResort = async (id: ResortId) => (await DATA[id]()).default as ResortData

const fetched = new Map<ResortId, Promise<Resort>>()
/** 下載並展開一座雪場，之後都用同一份。 */
export function fetchResort(id: ResortId) {
  let resort = fetched.get(id)
  // 雪道的名稱要換成玩家的語言，所以文字也要先下載好
  if (!resort) fetched.set(id, resort = Promise.all([readResort(id), loadWords()]).then(([data]) => new Resort(data)))
  return resort
}
