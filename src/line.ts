import { initializeApp } from 'firebase/app'
import { browserSessionPersistence, connectAuthEmulator, inMemoryPersistence, initializeAuth, signInAnonymously } from 'firebase/auth'
import { connectDatabaseEmulator, get, getDatabase, onDisconnect, onValue, ref, serverTimestamp, set, update } from 'firebase/database'
import { EMULATED, PROJECT, type Project } from './firebase'
import type { Wire } from './game/duel'

/** 雙人對戰的線路：用 Firebase 的 Realtime Database 傳話，匿名登入。按下「和朋友對戰」或打開房間連結時才下載。 */

const LOCAL: Project = { apiKey: 'demo', authDomain: 'localhost', databaseURL: 'http://127.0.0.1:9000/?ns=demo-snow-default-rtdb', projectId: 'demo-snow', appId: 'demo' }

export async function connect(): Promise<Wire> {
  const app = initializeApp(EMULATED ? LOCAL : PROJECT!)
  // 每個分頁是一位玩家；重新整理還是同一個人，才回得去原本的房間
  const auth = initializeAuth(app, { persistence: [browserSessionPersistence, inMemoryPersistence] }), db = getDatabase(app)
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
        onDisconnect(place).set(serverTimestamp()).then(() => set(place, null)).catch(() => {})
      })
      return () => {
        stop()
        onDisconnect(place).cancel().catch(() => {})
      }
    },
  }
}
