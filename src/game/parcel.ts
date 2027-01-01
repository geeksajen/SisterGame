import { cleared } from './progress'
import { parseSave, type SaveData } from './save'

/** 把進度寫進網址，從 LINE 裡面的瀏覽器帶到手機原本的瀏覽器。資料都在 # 後面，不會傳給網站。 */

export const PARCEL_LINK = '#p='
/** 影子的路線很長，網址放不下，所以不帶；分段時間要和影子一起看，也不帶 */
const CARRIED = ['best', 'bestDistance', 'farthest', 'finds', 'taught', 'times', 'races', 'streak', 'purses', 'name', 'owned', 'outfit', 'board', 'spare', 'stance', 'lookAt', 'medals', 'deeds'] as const
/** 網址和展開以後最長多少，超過的不讀：連結可能是別人亂寫的 */
const LONGEST = 16000
const WIDEST = 200000

/** 每台裝置的金幣記在自己的一格，合在一起才不會重複算；還沒有記號的先給一個，之後都用同一個。 */
export function labelled(save: SaveData, id: string): SaveData {
  if (save.purse) return save
  const { '': guest, ...purses } = save.purses
  return { ...save, purse: id, purses: guest ? { ...purses, [id]: guest } : purses }
}

async function through(bytes: Uint8Array<ArrayBuffer>, stream: CompressionStream | DecompressionStream, limit: number) {
  const reader = new Blob([bytes]).stream().pipeThrough(stream).getReader(), parts: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.length
    if (size > limit) {
      void reader.cancel()
      throw new RangeError('太長了')
    }
    parts.push(value)
  }
  const all = new Uint8Array(size)
  let at = 0
  for (const part of parts) {
    all.set(part, at)
    at += part.length
  }
  return all
}

export const deflate = (bytes: Uint8Array<ArrayBuffer>, limit: number) => through(bytes, new CompressionStream('deflate-raw'), limit)
/** 展開以後超過 limit 就不讀 */
export const inflate = (bytes: Uint8Array<ArrayBuffer>, limit: number) => through(bytes, new DecompressionStream('deflate-raw'), limit)

/** 寫成網址 # 後面的那一段；瀏覽器太舊或進度太長就是空字串，只好不帶。 */
export async function pack(save: SaveData): Promise<string> {
  try {
    const json = JSON.stringify(Object.fromEntries(CARRIED.map((key) => [key, save[key]])))
    const bytes = await deflate(new TextEncoder().encode(json), WIDEST)
    const code = btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
    return code.length > LONGEST ? '' : PARCEL_LINK + code
  } catch {
    return ''
  }
}

export const isParcel = (hash: string) => hash.startsWith(PARCEL_LINK)

/** 讀網址裡的進度，每一欄都照存檔的規則檢查；不完整就是 null。 */
export async function unpack(hash: string): Promise<SaveData | null> {
  const code = hash.slice(PARCEL_LINK.length)
  if (!isParcel(hash) || code.length > LONGEST || !/^[\w-]+$/.test(code)) return null
  try {
    const bytes = Uint8Array.from(atob(code.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
    const found: unknown = JSON.parse(new TextDecoder().decode(await inflate(bytes, WIDEST)))
    if (!found || typeof found !== 'object' || Array.isArray(found)) return null
    // 只收會帶過來的那幾欄，其他的不管寫了什麼都當作沒有
    const known = Object.fromEntries(CARRIED.map((key) => [key, (found as Record<string, unknown>)[key]]))
    return parseSave(JSON.stringify({ ...cleared(parseSave(null)), ...known }))
  } catch {
    return null
  }
}
