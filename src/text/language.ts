/** 遊戲有哪些語言。加新的語言時，opening.ts 和 index.ts 也各加一份，少翻一句型別檢查就不會過。 */
export type Language = 'zh' | 'ja' | 'en'

/** 設定裡的選項，名稱用那個語言自己寫 */
export const LANGUAGE_NAMES: [Language, string][] = [['zh', '中文'], ['ja', '日本語'], ['en', 'English']]

/** 選好的語言存在這裡，每台裝置各自記，和存檔分開：還沒讀存檔就要用到。tools/language.js 也寫了一樣的名稱。 */
const KEPT = 'avalanche-express/language'

/** 網頁一打開，tools/language.js 就選好語言，寫在 <html> 的 lang。測試和工具沒有網頁，用中文。 */
const html = typeof document === 'undefined' ? null : document.documentElement
const found = html?.lang.slice(0, 2)

/** 現在用哪一種語言。整個遊戲打開以後就不會變。 */
export const language: Language = found === 'ja' || found === 'en' ? found : 'zh'

/** 能不能換語言。還沒公開日文和英文以前，只有打包時加上 LANGUAGES=1 才能。 */
export const manyLanguages = html?.dataset.languages !== undefined

/** 換語言。文字在打開網頁時就定了，所以要重新載入。 */
export function chooseLanguage(id: Language) {
  try { localStorage.setItem(KEPT, id) } catch { return }
  location.reload()
}

/** 給 canvas 用的字型，和 index.css 的 --font 一樣。英文版也用日文字型，路牌上有現場的日文名稱。 */
export const FONT = language === 'zh' ? '"Noto Sans TC", "Microsoft JhengHei", "Yu Gothic", sans-serif' : '"Noto Sans JP", "Hiragino Sans", "Yu Gothic", sans-serif'
