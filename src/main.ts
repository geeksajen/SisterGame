import '@fontsource/noto-sans-tc/500.css'
import '@fontsource/noto-sans-tc/900.css'
import './index.css'
import { pending } from './game/challenge'
import { homeOf } from './game/lesson'
import { fetchResort } from './game/resorts'
import { loadSave } from './game/save'
import { portraitOf } from './ui/portraits'

// 這個檔案很小，會先跑起來：放上雪場的照片，再下載遊戲。從朋友的挑戰連結打開時，先說是誰要挑戰
const save = loadSave(), challenge = pending(location.hash, save.challenge), home = homeOf(save, challenge)
document.querySelector<HTMLImageElement>('#root .cover')!.src = portraitOf(home)
if (challenge) document.querySelector('#root .boot')!.textContent = `${challenge.name}向你挑戰！正在下載遊戲`

/** 遊戲和雪場的資料同時下載。 */
function play() {
  // 下載不到的話，由遊戲裡的畫面說明
  fetchResort(home).catch(() => {})
  load(import('./play'))
}
function load(part: Promise<unknown>) {
  part.catch((error) => {
    console.error(error)
    const note = document.createElement('p')
    note.textContent = '下載不完整。請檢查網路，再重新整理這個網頁。'
    document.querySelector('#root .intro')!.replaceChildren(document.querySelector('#root h1')!, note)
  })
}

if (matchMedia('(hover: none) and (pointer: coarse)').matches) load(import('./handheld').then(({ greet }) => greet(play)))
else play()
