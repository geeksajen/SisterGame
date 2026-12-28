import { Resort, type ResortData } from '../resort'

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
  { id: 'naeba', name: '苗場', region: '新潟縣', drop: 888, runs: 24, starts: 11 },
  { id: 'nekoma', name: '貓魔', region: '福島縣', drop: 459, runs: 35, starts: 13 },
  { id: 'rusutsu', name: '留壽都', region: '北海道', drop: 532, runs: 37, starts: 14 },
  { id: 'kiroro', name: 'Kiroro', region: '北海道', drop: 609, runs: 24, starts: 8 },
]

export const readResort = async (id: ResortId) => (await DATA[id]()).default as ResortData

const fetched = new Map<ResortId, Promise<Resort>>()
/** 下載並展開一座雪場，之後都用同一份。 */
export function fetchResort(id: ResortId) {
  let resort = fetched.get(id)
  if (!resort) fetched.set(id, resort = readResort(id).then((data) => new Resort(data)))
  return resort
}
