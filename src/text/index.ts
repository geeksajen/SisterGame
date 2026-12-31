import { language, type Language } from './language'
import type { Words } from './zh'

/** 每種語言一個檔案，只下載自己的那一個。 */
const LANGUAGES: Record<Language, () => Promise<Words>> = {
  zh: () => import('./zh').then((m) => m.zh),
}

/**
 * 遊戲裡的文字。play.tsx 和它用到的檔案都是文字下載好以後才跑，隨時可以用；
 * main.ts 用到的檔案（例如 gates.ts）比較早跑，只能寫在函式或 getter 裡，更早要用的寫在 opening.ts。
 */
export let say: Words

export async function loadWords() {
  say = await LANGUAGES[language]()
}
