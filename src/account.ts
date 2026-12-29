import { FirebaseError, initializeApp } from 'firebase/app'
import { browserLocalPersistence, browserPopupRedirectResolver, connectAuthEmulator, deleteUser, GoogleAuthProvider, indexedDBLocalPersistence, initializeAuth, reauthenticateWithPopup, signInWithPopup, signOut, type User } from 'firebase/auth'
import { connectDatabaseEmulator, getDatabase, goOffline, goOnline, ref, remove, runTransaction } from 'firebase/database'
import { EMULATED, LOCAL, PROJECT } from './firebase'
import { VaultError, type Person, type Vault, type VaultTrouble } from './game/keeper'

/**
 * 用 Firebase 做的 Vault：Google 登入，進度存在 Realtime Database 的 saves/帳號代號。登入過或打開帳號的畫面時才下載。
 * 和對戰（line.ts）是分開的兩個連線：對戰一直是匿名的，朋友看不到帳號。
 */

/** 等雲端最多幾毫秒 */
const PATIENCE = 20_000
/** 剛登入這麼久以內，刪除帳號不用再登入一次；Firebase 自己的限制是五分鐘 */
const RECENT = 4 * 60_000

const TROUBLES: Record<string, VaultTrouble> = {
  'auth/popup-closed-by-user': 'closed', 'auth/cancelled-popup-request': 'closed', 'auth/user-cancelled': 'closed',
  'auth/popup-blocked': 'blocked', 'auth/operation-not-supported-in-this-environment': 'blocked', 'auth/web-storage-unsupported': 'blocked',
  'auth/operation-not-allowed': 'setup', 'auth/unauthorized-domain': 'setup', 'auth/configuration-not-found': 'setup',
  'auth/user-token-expired': 'expired', 'auth/user-not-found': 'expired', 'auth/user-disabled': 'expired', 'auth/invalid-user-token': 'expired', 'auth/requires-recent-login': 'expired',
  'auth/network-request-failed': 'offline', 'auth/user-mismatch': 'other',
}
function explain(error: unknown): VaultError {
  if (error instanceof VaultError) return error
  if (error instanceof FirebaseError && error.code in TROUBLES) return new VaultError(TROUBLES[error.code])
  console.error(error)
  // 資料庫的規則還沒貼上新的
  return new VaultError(/permission.denied/i.test(String(error)) ? 'setup' : navigator.onLine ? 'failed' : 'offline')
}
const patiently = <T>(work: Promise<T>) => {
  let id = 0
  return Promise.race([work, new Promise<never>((_, give) => { id = window.setTimeout(() => give(new VaultError('offline')), PATIENCE) })]).finally(() => clearTimeout(id))
}

export async function open(): Promise<Vault> {
  const app = initializeApp(EMULATED ? LOCAL : PROJECT!, 'account'), db = getDatabase(app)
  // 先把登入視窗要用的準備好，點下去才能馬上打開；晚一點就會被手機擋住
  const auth = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence], popupRedirectResolver: browserPopupRedirectResolver })
  if (EMULATED) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
    connectDatabaseEmulator(db, '127.0.0.1', 9000)
  }
  // 免費方案同時只能 100 人連線，留給對戰；要存檔時才接上
  goOffline(db)
  await auth.authStateReady()
  const google = new GoogleAuthProvider()
  // 一台手機可能好幾個人用，每次都問要用哪個帳號
  google.setCustomParameters({ prompt: 'select_account' })
  const personOf = ({ uid, email }: User): Person => ({ uid, email: email ?? '' })
  const place = () => ref(db, `saves/${auth.currentUser!.uid}`)
  /** 一次只做一件事，刪除以後才不會又被存回來 */
  let last: Promise<unknown> = Promise.resolve()
  function online<T>(work: () => Promise<T>): Promise<T> {
    const next = last.catch(() => {}).then(async () => {
      goOnline(db)
      try {
        return await patiently(work())
      } catch (error) {
        throw explain(error)
      } finally {
        goOffline(db)
      }
    })
    last = next
    return next
  }
  return {
    get person() { return auth.currentUser && personOf(auth.currentUser) },
    signIn: () => signInWithPopup(auth, google).then(({ user }) => personOf(user), (error) => { throw explain(error) }),
    signOut: () => signOut(auth),
    swap: (change) => online(async () => {
      if (!auth.currentUser) throw new VaultError('expired')
      // 帳號可能在別台刪掉了，手上的通行證還能用一陣子，所以先問
      await auth.currentUser.reload()
      await runTransaction(place(), (raw: string | null) => {
        const next = change(raw)
        return next === raw ? undefined : next
      }, { applyLocally: false })
    }),
    async erase() {
      const user = auth.currentUser!
      try {
        if (Date.now() - Date.parse(user.metadata.lastSignInTime ?? '') > RECENT) await reauthenticateWithPopup(user, google)
      } catch (error) {
        throw explain(error)
      }
      await online(async () => {
        await remove(place())
        await deleteUser(user)
      })
    },
  }
}
