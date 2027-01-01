/**
 * 傳給朋友的連結分成六種情境，每一種有自己的網址，例如 dare/、ja/dare/：聊天軟體不會執行遊戲，靠網址才知道要放哪一張小圖、哪一句標題。
 * 內容和首頁一樣，打包時由 tools/web-build.ts 的 scenePages 做出來；標題、說明和圖上的字在 tools/pages.json。
 * 名字已經傳出去了，不能改。
 */
export const PAGES = ['together', 'run', 'dare', 'beat', 'duel', 'week'] as const
export type Page = (typeof PAGES)[number]

const FOLDER = new RegExp(`/(?:${PAGES.join('|')})/(?:index\\.html)?$`)

/** 連結是哪一種：房間、雪道、賽道、群組、挑戰（短網址和整串的算同一種）。 */
export const kindOf = (hash: string) => (/^#(?:d=|duel\b)/.test(hash) ? 'duel' : hash.slice(0, 3).replace('#s=', '#c='))

/** 換掉網址後面的連結以後，網址要寫什麼。還是打開時那一種連結就留在那一頁，再轉傳出去小圖才對；去別的地方就回到首頁的網址。 */
export const pathFor = (pathname: string, search: string, hash: string, opened: string) =>
  (hash && kindOf(hash) === kindOf(opened) ? pathname : pathname.replace(FOLDER, '/')) + search + hash

/** 網址最後面現在是哪一頁 */
const HERE = new RegExp(`/(?:(?:ja|en)/)?(?:(?:${PAGES.join('|')})/)?(?:index\\.html)?$`)
/**
 * 傳給朋友的網址：日文和英文放在 ja/ 和 en/，每一種分享再各有一頁（page.ts），聊天軟體不會執行遊戲，靠網址才知道預覽圖和標題。
 * 這幾頁是打包時做的（tools/web-build.ts 的 scenePages）。site 是現在這一頁或 SITE；沒有寫 page 就是首頁。
 */
export const pageIn = (site: string, id: 'zh' | 'ja' | 'en', page?: Page) => site && site.replace(HERE, '/') + (id === 'zh' ? '' : `${id}/`) + (page ? `${page}/` : '')
