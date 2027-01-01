import { language, type Language } from './language'
import type { Words } from './zh'

/** 每種語言一個檔案，只下載自己的那一個。 */
const LANGUAGES: Record<Language, () => Promise<Words>> = {
  zh: () => import('./zh').then((m) => m.zh),
  ja: () => import('./ja').then((m) => m.ja),
  en: () => import('./en').then((m) => m.en),
}

/**
 * 遊戲裡的文字。play.tsx 和它用到的檔案都是文字下載好以後才跑，隨時可以用；
 * main.ts 用到的檔案（例如 gates.ts）比較早跑，只能寫在函式或 getter 裡，更早要用的寫在 opening.ts。
 */
export let say: Words

let loading: Promise<void> | undefined
/** 下載文字。叫幾次都只下載一次。 */
export const loadWords = () => (loading ??= LANGUAGES[language]().then((words) => { say = words }))

/** 雪道、纜車和起點在畫面上的名稱。中文名也是找雪道的代號，所以雪場檔和賽道裡一直寫中文，要顯示時才換。 */
export const placeName = (name: string) => say.places[name] ?? name

/** PARK 叫什麼：借用雪道的寫「達托 PARK」；自己就叫公園的（苗場雪地公園）不再加一次。 */
export const parkTitle = (run: { name: string }) => (/(公園|パーク|Park)$/.test(run.name) ? run.name : `${run.name} PARK`)
/** 入口拱門下面那行小字，寫日文。 */
export const parkSmall = (ja: string) => (ja.endsWith('パーク') ? ja : say.signs.park(ja))
