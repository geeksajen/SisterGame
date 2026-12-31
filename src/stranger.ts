import { initializeApp } from 'firebase/app'
import { browserLocalPersistence, browserSessionPersistence, connectAuthEmulator, inMemoryPersistence, initializeAuth, signInAnonymously, type User } from 'firebase/auth'
import { EMULATED, LOCAL, PROJECT } from './firebase'

/** 匿名登入，即時對戰和短網址共用，才會是同一個代號。只能動態 import，用到時才下載。 */
const app = initializeApp(EMULATED ? LOCAL : PROJECT!)
// 代號留在這個瀏覽器裡：房主關掉遊戲，再點自己傳的連結，才回得去原本的房間
const auth = initializeAuth(app, { persistence: [browserLocalPersistence, browserSessionPersistence, inMemoryPersistence] })
if (EMULATED) connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })

let entering: Promise<User> | null = null
async function enter() {
  await auth.authStateReady()
  return auth.currentUser ?? (await signInAnonymously(auth)).user
}
/** 登入好的人；失敗了下次再試。 */
export function stranger() {
  entering ??= enter().catch((error) => {
    entering = null
    throw error
  })
  return entering.then((user) => ({ app, user }))
}
