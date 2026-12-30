import { initializeApp } from 'firebase/app'
import { browserLocalPersistence, browserSessionPersistence, connectAuthEmulator, inMemoryPersistence, initializeAuth, signInAnonymously } from 'firebase/auth'
import { connectDatabaseEmulator, get, getDatabase, onDisconnect, onValue, ref, serverTimestamp, set, update } from 'firebase/database'
import { EMULATED, LOCAL, PROJECT } from './firebase'
import type { Wire } from './game/duel'

/** 雙人對戰的線路：用 Firebase 的 Realtime Database 傳話，匿名登入。按下「和朋友對戰」或打開房間連結時才下載。 */

/** 自己最後開的房間記在哪裡 */
const MEMO = 'avalanche-express/room'
/** 在那個房間裡各贏幾場 */
const TALLY = 'avalanche-express/tally'

const recall = (key: string) => { try { return localStorage.getItem(key) ?? '' } catch { return '' } }
const remember = (key: string, text: string) => { try { localStorage.setItem(key, text) } catch { /* 記不住也能玩，只是舊房間不會清掉、重新載入後比分歸零 */ } }

export async function connect(): Promise<Wire> {
  const app = initializeApp(EMULATED ? LOCAL : PROJECT!)
  // 代號留在這個瀏覽器裡：房主關掉遊戲，再點自己傳的連結，才回得去原本的房間
  const auth = initializeAuth(app, { persistence: [browserLocalPersistence, browserSessionPersistence, inMemoryPersistence] }), db = getDatabase(app)
  if (EMULATED) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
    connectDatabaseEmulator(db, '127.0.0.1', 9000)
  }
  await auth.authStateReady()
  const { uid } = auth.currentUser ?? (await signInAnonymously(auth)).user
  let online = false, skew = 0
  onValue(ref(db, '.info/connected'), (s) => { online = s.val() === true })
  onValue(ref(db, '.info/serverTimeOffset'), (s) => { skew = s.val() ?? 0 })
  const at = (code: string, path = '') => ref(db, `rooms/${code}${path && `/${path}`}`)
  return {
    get memo() { return recall(MEMO) },
    set memo(text) { remember(MEMO, text) },
    get tally() { return recall(TALLY) },
    set tally(text) { remember(TALLY, text) },
    me: uid,
    get online() { return online },
    now: () => Date.now() + skew,
    read: async (code) => (await get(at(code))).val(),
    write: (code, values) => ('' in values ? set(at(code), values['']) : update(at(code), values)),
    watch: (code, tell, lost) => onValue(at(code), (s) => tell(s.val()), lost),
    attend(code, path) {
      const place = at(code, path)
      const stop = onValue(ref(db, '.info/connected'), (s) => {
        if (s.val() !== true) return
        onDisconnect(place).set(serverTimestamp()).catch(() => {})
      })
      return () => {
        stop()
        onDisconnect(place).cancel().catch(() => {})
      }
    },
  }
}
