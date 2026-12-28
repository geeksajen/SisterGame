/**
 * 網頁版自動更新。打包時在 index.html 寫下版本（tools/web-build.ts 的 stampVersion），
 * 打開、切回遊戲和回到首頁時，重新抓一次 index.html 比對，不一樣就重新載入。
 * 手機加到桌面後沒有重新整理的按鈕，所以要自己來。桌面版和開發時沒有寫版本，什麼都不做。
 */

/** 剛檢查過就不用再問一次（毫秒） */
const RECENT = 30_000
/** 切回來的時候網路可能還沒接上，等一下再試一次 */
const RETRY = 4_000
/** 重新載入後還是舊版，可能是網站還沒全部換好；過這麼久才再試，不會一直重新載入 */
const PATIENCE = 10 * 60_000

/** index.html 裡寫的版本，也就是打包的時間；沒有寫時是 null。 */
export const versionIn = (html: string) => /<meta name="version" content="([^"]+)"/.exec(html)?.[1] ?? null

/** 版本換成玩家當地的時間，例如 12/28 09:05。 */
export function versionLabel(version: string) {
  const at = new Date(version), two = (n: number) => String(n).padStart(2, '0')
  return `${at.getMonth() + 1}/${at.getDate()} ${two(at.getHours())}:${two(at.getMinutes())}`
}

/** 和瀏覽器有關的部分，測試時換成假的。 */
export interface Site {
  /** 從網站重新抓 index.html，不能用手機裡暫存的 */
  fetchPage: () => Promise<string>
  reload: () => void
  now: () => number
  /** 上次為了哪一版重新載入，重新載入後還要記得 */
  recall: () => string | null
  remember: (text: string) => void
}

export class Updater {
  /** 網站上的版本和現在的一樣 */
  latest = false
  private found: string | null = null
  private checked = -Infinity
  private leaving = false
  private readonly listeners = new Set<() => void>()
  private readonly current: string
  private readonly site: Site
  /** 現在重新載入會不會打斷玩家 */
  private readonly idle: () => boolean

  constructor(current: string, site: Site, idle: () => boolean) {
    this.current = current
    this.site = site
    this.idle = idle
  }

  subscribe = (fn: () => void) => {
    this.listeners.add(fn)
    return () => { this.listeners.delete(fn) }
  }

  /** 看網站有沒有新版。回傳 false 代表沒有問到，可能是網路斷了。 */
  async check() {
    const now = this.site.now()
    if (now - this.checked < RECENT) return true
    this.checked = now
    const version = await this.site.fetchPage().then(versionIn, () => null)
    if (!version) {
      this.checked = -Infinity
      return false
    }
    this.found = version === this.current ? null : version
    this.latest = !this.found
    this.listeners.forEach((fn) => fn())
    this.apply()
    return true
  }

  /** 有新版而且不會打斷玩家，就重新載入。 */
  apply() {
    if (!this.found || this.leaving || !this.idle()) return
    const now = this.site.now(), [version, at] = (this.site.recall() ?? '').split(' ')
    if (version === this.found && now - Number(at) < PATIENCE) return
    try {
      this.site.remember(`${this.found} ${now}`)
    } catch {
      // 記不住就不能保證不會一直重新載入，留給玩家自己重開
      return
    }
    this.leaving = true
    this.site.reload()
  }
}

const KEY = 'avalanche-express/update'
const browser: Site = {
  fetchPage: async () => {
    const page = await fetch(location.pathname + location.search, { cache: 'no-cache' })
    if (!page.ok) throw new Error(`${page.status}`)
    return page.text()
  },
  reload: () => location.reload(),
  now: () => Date.now(),
  recall: () => { try { return sessionStorage.getItem(KEY) } catch { return null } },
  remember: (text) => sessionStorage.setItem(KEY, text),
}

/** 現在這一版；桌面版和開發時是 null。 */
export const currentVersion = () => document.querySelector<HTMLMetaElement>('meta[name="version"]')?.content ?? null

/** 開始留意新版。沒有寫版本時回傳 null。 */
export function watchUpdates(idle: () => boolean): Updater | null {
  const version = currentVersion()
  if (!version) return null
  const updater = new Updater(version, browser, idle)
  const look = async () => {
    if (!await updater.check()) setTimeout(() => updater.check(), RETRY)
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) look() })
  look()
  return updater
}
