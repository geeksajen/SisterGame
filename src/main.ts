import '@fontsource/noto-sans-tc/500.css'
import '@fontsource/noto-sans-tc/900.css'
import './index.css'
import { homeOf } from './game/lesson'
import { fetchResort } from './game/resorts'
import { loadSave } from './game/save'
import { portraitOf } from './ui/portraits'

// 這個檔案很小，會先跑起來：放上雪場的照片，遊戲和雪場的資料同時下載
const home = homeOf(loadSave())
document.querySelector<HTMLImageElement>('#root .cover')!.src = portraitOf(home)
// 下載不到的話，由遊戲裡的畫面說明
fetchResort(home).catch(() => {})
import('./play').catch((error) => {
  console.error(error)
  const note = document.querySelector('#root .boot')!
  note.classList.remove('boot')
  note.textContent = '下載不完整。請檢查網路，再重新整理這個網頁。'
})
