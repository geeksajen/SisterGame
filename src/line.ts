import { connectDatabaseEmulator, get, getDatabase, onDisconnect, onValue, ref, serverTimestamp, set, update } from 'firebase/database'
import { EMULATED } from './firebase'
import type { Wire } from './game/duel'
import { stranger } from './stranger'

/** 雙人對戰的線路：用 Firebase 的 Realtime Database 傳話，匿名登入。按下「和朋友對戰」或打開房間連結時才下載。 */

/** 自己最後開的房間記在哪裡 */
const MEMO = 'avalanche-express/room'
/** 在那個房間裡各贏幾場 */
const TALLY = 'avalanche-express/tally'

const recall = (key: string) => { try { return localStorage.getItem(key) ?? '' } catch { return '' } }
const remember = (key: string, text: string) => { try { localStorage.setItem(key, text) } catch { /* 記不住也能玩，只是舊房間不會清掉、重新載入後比分歸零 */ } }

export async function connect(): Promise<Wire> {
  const { app, user: { uid } } = await stranger(), db = getDatabase(app)
  if (EMULATED) connectDatabaseEmulator(db, '127.0.0.1', 9000)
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
