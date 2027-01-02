/** 連到 Firebase 專案要用的設定，到 Firebase 主控台的「專案設定」複製。 */
export interface Project { apiKey: string; authDomain: string; databaseURL: string; projectId: string; appId: string }

/**
 * 雙人對戰用哪個 Firebase 專案；null 就沒有對戰，按鈕也不會出現。
 * 這些設定本來就會讓每個玩家的瀏覽器看到，不是密碼；誰能讀寫什麼由 firebase/database.rules.json 決定。
 */
export const PROJECT: Project | null = {
  apiKey: 'AIzaSyBACsPSdyfDkYQ4i3rhqgqL4akZv1jaU-o',
  // Google 的登入畫面會寫這個網域；登入頁由 worker/index.ts 轉接到 skigame-3dcf6.firebaseapp.com
  authDomain: 'powshi.com',
  databaseURL: 'https://skigame-3dcf6-default-rtdb.asia-southeast1.firebasedatabase.app',
  projectId: 'skigame-3dcf6',
  appId: '1:589803796782:web:aed51cee4335263534e2bf',
}

/** 開發時的模擬器 */
export const LOCAL: Project = { apiKey: 'demo', authDomain: 'localhost', databaseURL: 'http://127.0.0.1:9000/?ns=demo-snow-default-rtdb', projectId: 'demo-snow', appId: 'demo' }
/** 開發時加上 VITE_DUEL_EMULATOR=1，就連到自己電腦上的模擬器，不用真的專案。 */
export const EMULATED = import.meta.env.DEV && !!import.meta.env.VITE_DUEL_EMULATOR
/** 能不能玩雙人對戰。 */
export const DUELS = EMULATED || !!PROJECT
/** 能不能用 Google 帳號保存進度。桌面版的視窗打不開 Google 的登入頁，被別的網站放在框裡時也不行。 */
export const ACCOUNTS = DUELS && typeof location !== 'undefined' && location.protocol.startsWith('http') && window.top === window && !navigator.userAgent.includes('Electron')
