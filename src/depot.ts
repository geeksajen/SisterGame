import { DUELS, EMULATED, LOCAL, PROJECT } from './firebase'
import { isCode, LONGEST, newShort } from './game/short-link'

/**
 * 短網址的挑戰存在哪裡：Realtime Database 的 dares/代號，存進去就不能改。
 * 用一般的網路請求，不用等 Firebase 的程式下載，也不會佔掉對戰的連線。main.ts 會用到，要保持很小。
 */

/** 能不能用短網址 */
export const DEPOT = DUELS
/** 朋友打開連結時最多等幾毫秒 */
const PATIENCE = 8000

function place(id: string, token = '') {
  const url = new URL((EMULATED ? LOCAL : PROJECT!).databaseURL)
  url.pathname = `/dares/${id}.json`
  if (token) {
    url.searchParams.set('auth', token)
    url.searchParams.set('print', 'silent')
  }
  return url
}
/** 等太久就放棄 */
async function ask<T>(url: URL, init: RequestInit, read: (answer: Response) => Promise<T>) {
  const stop = new AbortController(), id = setTimeout(() => stop.abort(), PATIENCE)
  try {
    const answer = await fetch(url, { ...init, signal: stop.signal })
    if (!answer.ok) throw new Error(`HTTP ${answer.status}`)
    return await read(answer)
  } finally {
    clearTimeout(id)
  }
}

/** 代號換回挑戰碼。missing 是沒有這個代號，unreached 是連不上。 */
export async function unfold(id: string): Promise<{ code: string } | 'missing' | 'unreached'> {
  if (!DEPOT) return 'missing'
  try {
    const code: unknown = await ask(place(id), {}, (answer) => answer.json())
    return isCode(code) ? { code } : 'missing'
  } catch {
    return 'unreached'
  }
}

const stranger = () => import('./stranger').then((it) => it.stranger())
/** 等一下可能會分享，先登入好，打開分享時才快。 */
export function warm() { if (DEPOT) stranger().catch(() => {}) }

/** 存過的不用再存一次 */
const stored = new Map<string, Promise<string>>()
async function put(code: string) {
  if (!DEPOT || code.length > LONGEST) return ''
  const { user } = await stranger(), id = newShort(() => crypto.getRandomValues(new Uint8Array(1))[0])
  await ask(place(id, await user.getIdToken()), { method: 'PUT', body: JSON.stringify(code) }, async () => {})
  return id
}
/** 把挑戰碼存起來，得到代號；存不了是空字串，就用原本的長網址。 */
export function stow(code: string) {
  let work = stored.get(code)
  if (!work) {
    work = put(code).catch((error) => {
      console.error(error)
      stored.delete(code)
      return ''
    })
    stored.set(code, work)
  }
  return work
}
