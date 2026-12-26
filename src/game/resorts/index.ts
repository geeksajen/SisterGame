import { Resort, type ResortData } from '../resort'
import naebaData from './naeba.json'

let naeba: Resort | null = null
/** 第一次用到時才展開資料。 */
export const loadNaeba = () => (naeba ??= new Resort(naebaData as unknown as ResortData))
