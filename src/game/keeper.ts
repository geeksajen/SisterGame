import type { Day } from './daily'
import { claim, cleared, exchange, merge } from './progress'
import type { SaveData } from './save'

/** 帳號：登入、把進度存到雲端、登出和刪除。雲端是 Vault，實際用 Firebase 的在 src/account.ts，測試用記憶體裡的代替。 */

/** closed 是自己關掉登入視窗，blocked 是瀏覽器擋住，setup 是 Firebase 還沒設定好，expired 要重新登入，other 是選了另一個帳號 */
export type VaultTrouble = 'offline' | 'closed' | 'blocked' | 'setup' | 'expired' | 'other' | 'failed'
export class VaultError extends Error {
  readonly trouble: VaultTrouble
  constructor(trouble: VaultTrouble) {
    super(trouble)
    this.trouble = trouble
  }
}
export interface Person { uid: string; email: string }
export interface Vault {
  /** 已經登入的人 */
  readonly person: Person | null
  /** 打開登入視窗。要在點擊的當下呼叫，不然會被瀏覽器擋住 */
  signIn(): Promise<Person>
  signOut(): Promise<void>
  /** 讀雲端的那一串字，換成 change 給的；中間被別台改過就用新的再換一次 */
  swap(change: (raw: string | null) => string): Promise<void>
  /** 刪掉雲端的進度和帳號 */
  erase(): Promise<void>
}

export interface AccountState {
  email: string | null
  /** opening 是正在準備登入 */
  busy: 'opening' | 'signing' | 'saving' | 'leaving' | 'erasing' | null
  trouble: VaultTrouble | null
  /** 這台裝置的進度都存上去了 */
  safe: boolean
}
export const NOBODY: AccountState = { email: null, busy: null, trouble: null, safe: false }

/** Keeper 要用到的遊戲部分。 */
export interface Host {
  save(): SaveData
  /** 換成合好的存檔 */
  adopt(save: SaveData): void
  tell(state: AccountState): void
  open(): Promise<Vault>
  today(): Day
  newId(): string
}

export class Keeper {
  private state = NOBODY
  private vault: Vault | null = null
  private opening: Promise<Vault | null> | null = null
  private saving: Promise<boolean> | null = null
  /** 第幾次試著登入；手機關掉登入視窗時不一定會說，所以可以直接再試一次 */
  private attempt = 0
  private readonly host: Host

  constructor(host: Host) { this.host = host }

  /** 準備好了，按下登入就能馬上打開視窗。 */
  get ready() { return !!this.vault }

  private tell(patch: Partial<AccountState>) {
    this.state = { ...this.state, ...patch }
    this.host.tell(this.state)
  }
  private fail(error: unknown) {
    const trouble = error instanceof VaultError ? error.trouble : 'failed'
    if (trouble === 'failed') console.error(error)
    this.tell({ busy: null, trouble: trouble === 'closed' ? null : trouble, ...(trouble === 'expired' ? { email: null } : {}) })
  }

  /** 打開遊戲時：登入過的才連線，其他人不用下載。 */
  start() { if (this.host.save().owner) void this.prepare() }

  /** 準備好登入，已經登入的就順便存檔。 */
  async prepare() {
    if (this.vault) return
    this.tell({ busy: 'opening', trouble: null })
    this.opening ??= this.host.open().then((vault) => (this.vault = vault), (error) => {
      this.fail(error)
      return null
    }).finally(() => { this.opening = null })
    const vault = await this.opening
    if (!vault || this.state.busy !== 'opening') return
    this.tell({ busy: null, trouble: !vault.person && this.host.save().owner ? 'expired' : null })
    if (vault.person) await this.enter(vault.person)
  }

  async signIn() {
    if (!this.vault || (this.state.busy && this.state.busy !== 'signing')) return
    const attempt = ++this.attempt, coming = this.vault.signIn()
    this.tell({ busy: 'signing', trouble: null })
    try {
      const person = await coming
      if (attempt === this.attempt || !this.state.email) await this.enter(person)
    } catch (error) {
      if (attempt === this.attempt) this.fail(error)
    }
  }
  /** 收起登入的畫面。 */
  rest() { if (this.state.busy === 'signing' || (this.state.trouble && this.state.trouble !== 'expired')) this.tell({ busy: this.state.busy === 'signing' ? null : this.state.busy, trouble: null }) }

  private async enter({ uid, email }: Person) {
    const save = this.host.save(), mine = claim(save, uid, this.host.newId())
    if (mine !== save) this.host.adopt(mine)
    this.tell({ email, busy: null, trouble: null, safe: false })
    await this.sync()
  }

  /** 有新的進度還沒存上去。 */
  touch() { if (this.state.safe) this.tell({ safe: false }) }

  /** 現在方便的話就和雲端交換一次。 */
  save() { if (!this.state.busy) void this.sync() }

  /** 和雲端交換一次。回傳有沒有成功。 */
  private sync(): Promise<boolean> {
    if (!this.vault || !this.state.email) return Promise.resolve(false)
    this.saving ??= this.exchange(this.vault).finally(() => { this.saving = null })
    return this.saving
  }
  private async exchange(vault: Vault) {
    const { host } = this, quiet = this.state.busy !== null
    if (!quiet) this.tell({ busy: 'saving' })
    const sent = host.save()
    let found = sent
    try {
      await vault.swap((raw) => {
        const next = exchange(sent, raw, host.today())
        found = next.save
        return next.raw
      })
    } catch (error) {
      this.fail(error)
      return false
    }
    // 等雲端的時候可能又滑完一趟，所以和現在的再合一次
    const now = host.save(), same = now === sent
    if (now.owner === sent.owner) host.adopt(same ? found : merge(now, found, host.today()))
    this.tell({ safe: same, trouble: null, ...(quiet ? {} : { busy: null }) })
    return true
  }

  /** 登出。進度先存好才清掉這台裝置的，存不上去就不登出。 */
  async signOut() {
    if (!this.vault || !this.state.email || this.state.busy === 'leaving' || this.state.busy === 'erasing') return
    this.tell({ busy: 'leaving', trouble: null })
    await this.saving
    this.tell({ busy: 'leaving' })
    if (!await this.sync()) return
    try {
      await this.vault.signOut()
    } catch (error) {
      this.fail(error)
      return
    }
    this.host.adopt(cleared(this.host.save()))
    this.tell(NOBODY)
  }

  /** 刪除帳號和雲端的進度；這台裝置上的留著，變回沒有登入。 */
  async erase() {
    if (!this.vault || !this.state.email || this.state.busy === 'leaving' || this.state.busy === 'erasing') return
    const gone = this.vault.erase()
    this.tell({ busy: 'erasing', trouble: null })
    try {
      await gone
    } catch (error) {
      if (error instanceof VaultError && error.trouble === 'closed') this.tell({ busy: null })
      else this.fail(error)
      return
    }
    this.host.adopt({ ...this.host.save(), owner: '' })
    this.tell(NOBODY)
  }
}

