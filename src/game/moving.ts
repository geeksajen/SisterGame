import type { Day } from './daily'
import { MOVE_LINK } from './move-link'
import { deflate, inflate, labelled } from './parcel'
import { merge } from './progress'
import { parseSave, type SaveData } from './save'

/**
 * 搬到新網址：舊網址把整份進度寫在 # 後面帶過去，不會傳給網站。
 * 和 parcel.ts 不同的是影子、分段時間和設定都帶，而且後面可以再接朋友的連結。寫法是 #m=語言.壓縮方式+內容，再接原本的 #。
 */
/** 網址最多多長，太長有些手機會打不開；超過就不帶影子 */
const LONGEST = 60_000
const WIDEST = 2_000_000

const toCode = (bytes: Uint8Array) => btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const fromCode = (code: string) => Uint8Array.from(atob(code.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))

/** 寫成網址 # 後面的那一段；連不帶影子都太長時是空字串。 */
export async function wrap(save: SaveData, language: string): Promise<string> {
  for (const load of [save, { ...save, ghosts: {}, traces: {} }]) {
    const bytes = new TextEncoder().encode(JSON.stringify(load))
    // 舊手機的瀏覽器不會壓縮，就照原樣寫
    const code = typeof CompressionStream === 'undefined' ? `r${toCode(bytes)}` : `z${toCode(await deflate(bytes, WIDEST))}`
    if (code.length <= LONGEST) return `${MOVE_LINK}${language}.${code}`
  }
  return ''
}

/** 分成帶來的進度和後面接著的連結；不是搬家的網址就是 null。 */
export function splitMove(hash: string) {
  const found = /^#m=(?:zh|ja|en)\.([rz][\w-]+)(#.*)?$/.exec(hash)
  return found && { code: found[1], rest: found[2] ?? '' }
}

/** 讀帶來的進度，每一欄都照存檔的規則檢查；不完整就是 null。 */
export async function unwrap(code: string): Promise<SaveData | null> {
  if (code.length > LONGEST) return null
  try {
    const bytes = fromCode(code.slice(1)), json = new TextDecoder().decode(code[0] === 'z' ? await inflate(bytes, WIDEST) : bytes)
    const found: unknown = JSON.parse(json)
    return found && typeof found === 'object' && !Array.isArray(found) ? parseSave(json) : null
  } catch {
    return null
  }
}

/** 搬進新網址。here 是這裡原本的存檔，沒玩過是 null，就整份照舊的；帳號要在新網址重新登入。id 是給這裡的新記號。 */
export function moveIn(here: SaveData | null, old: SaveData, id: string, today: Day): SaveData {
  return here ? merge(labelled(here, id), old, today) : { ...old, owner: '', nudged: old.nudged && !old.owner }
}
