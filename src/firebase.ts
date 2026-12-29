/** 連到 Firebase 專案要用的設定，到 Firebase 主控台的「專案設定」複製。 */
export interface Project { apiKey: string; authDomain: string; databaseURL: string; projectId: string; appId: string }

/**
 * 雙人對戰用哪個 Firebase 專案；null 就沒有對戰，按鈕也不會出現。
 * 這些設定本來就會讓每個玩家的瀏覽器看到，不是密碼；誰能讀寫什麼由 firebase/database.rules.json 決定。
 */
export const PROJECT: Project | null = null

/** 開發時加上 VITE_DUEL_EMULATOR=1，就連到自己電腦上的模擬器，不用真的專案。 */
export const EMULATED = import.meta.env.DEV && !!import.meta.env.VITE_DUEL_EMULATOR
/** 能不能玩雙人對戰。 */
export const DUELS = EMULATED || !!PROJECT
