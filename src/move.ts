import { MOVE_LINK } from './game/move-link'
import type { SaveData } from './game/save'
import { HOME, MOVED, OLD_HOME } from './site'
import { loadWords } from './text'
import { language } from './text/language'

/**
 * 從舊網址搬到新網址，在 main.ts 讀存檔以前先做。平常什麼都不做，要用到才下載 game/moving.ts。
 * 舊網址的存檔留著不刪，所以帶不過去時還在。
 */

const SAVE = 'avalanche-express/v1'
/** 新網址收過哪一份，同一份不再合一次：登出或換人以後點到舊連結，進度才不會又跑回來 */
const TAKEN = 'avalanche-express/moved'
/** 等新網址回應最多幾毫秒 */
const PATIENCE = 6000

/** 別的地方帶來的進度，不確定是不是自己的，由遊戲在首頁問過玩家才合進來 */
let unsure: SaveData | null = null
export function takeUnsure() {
  const save = unsure
  unsure = null
  return save
}

const read = (key: string) => { try { return localStorage.getItem(key) } catch { return null } }

/** 新網址打不打得開。用圖片問，別的網站也能知道有沒有真的拿到。favicon.svg 已經不是網頁的圖示，但這裡要用，不能刪。 */
const reachable = () => new Promise<boolean>((done) => {
  const image = new Image(), id = setTimeout(() => done(false), PATIENCE)
  const settle = (found: boolean) => { clearTimeout(id); done(found) }
  image.onload = () => settle(true)
  image.onerror = () => settle(false)
  image.src = `${HOME}favicon.svg?${Date.now()}`
})

/** 帶著進度去新網址。回傳 false 代表去不了，留在這裡照常玩。 */
async function leave() {
  let parcel = ''
  if (read(SAVE)) {
    await loadWords()
    const [{ wrap }, { labelled }, { loadSave, writeSave }] = await Promise.all([import('./game/moving'), import('./game/parcel'), import('./game/save')])
    const save = loadSave(), mine = labelled(save, crypto.randomUUID().slice(0, 8))
    // 記號要留著，下次再帶才認得出是同一台，金幣不會重複算
    if (mine !== save) writeSave(mine)
    parcel = await wrap(mine, language)
    if (!parcel) return false
  }
  if (!await reachable()) return false
  location.replace(HOME + location.href.slice(OLD_HOME.length).split(/[?#]/)[0] + location.search + parcel + location.hash)
  return true
}

/** 收下舊網址帶來的進度。 */
async function arrive() {
  const { hash, pathname, search } = location
  await loadWords()
  const [{ moveIn, splitMove, unwrap }, { dayOf }, { loadSave, writeSave }] = await Promise.all([import('./game/moving'), import('./game/daily'), import('./game/save')])
  const found = splitMove(hash)
  // 先清掉，重新載入才不會再來一次；後面接著的朋友連結留著
  history.replaceState(null, '', pathname + search + (found?.rest ?? ''))
  const old = found && await unwrap(found.code)
  if (!old || read(TAKEN) === found.code) return
  // 連結誰都能寫，真的從舊網址過來的才直接收下
  if (!document.referrer.startsWith(`${new URL(OLD_HOME).origin}/`)) {
    unsure = old
    return
  }
  writeSave(moveIn(read(SAVE) ? loadSave() : null, old, crypto.randomUUID().slice(0, 8), dayOf(new Date())))
  try { localStorage.setItem(TAKEN, found.code) } catch { /* 記不住也沒關係，再合一次結果一樣 */ }
}

/** 搬完才往下走。正要離開時不會有結果，畫面停在坐纜椅。 */
export async function moving(): Promise<void> {
  try {
    if (location.hash.startsWith(MOVE_LINK)) await arrive()
    else if (MOVED && location.href.startsWith(OLD_HOME) && await leave()) await new Promise(() => {})
  } catch (error) {
    // 搬不了也要能玩
    console.error(error)
  }
}
/** 要不要等 moving。平常不用等，第一次打開才不會變慢。 */
export const mustMove = () => location.hash.startsWith(MOVE_LINK) || (MOVED && location.href.startsWith(OLD_HOME))
