import '@fontsource/noto-sans-tc/500.css'
import '@fontsource/noto-sans-tc/900.css'
import './index.css'
import { pending } from './game/challenge'
import { findCourse } from './game/course-link'
import { dayOf } from './game/daily'
import { findEvent } from './game/gates'
import { courseOf, homeOf, isDuelPage } from './game/lesson'
import { fetchResort } from './game/resorts'
import { findInvite } from './game/run-link'
import { loadSave } from './game/save'
import { portraitOf } from './ui/portraits'
import { watchUpdates } from './update'

// 這個檔案很小，會先跑起來：放上雪場的照片，再下載遊戲。從朋友的挑戰連結打開時，先說是誰要挑戰
const save = loadSave(), challenge = pending(location.hash, save.shelved ? '' : save.challenge)
// 朋友分享的雪道最優先
const found = findInvite(location.hash), invite = found === 'lost' ? null : found
// 朋友分享的賽道，直接去那條的起點
const sent = findCourse(location.hash), course = sent && typeof sent === 'object' ? sent : null
// 從「即時對戰」的網址打開時不經過首頁，所以先下載比賽的那座
const home = invite ? invite.resort : course ? findEvent(course.event)!.resort : isDuelPage(location.hash) ? courseOf(save, dayOf(new Date())).resort : homeOf(save, challenge)
document.querySelector<HTMLImageElement>('#root .cover')!.src = portraitOf(home)
if (invite) document.querySelector('#root .boot')!.textContent = `${invite.name}邀你一起滑！正在下載遊戲`
else if (course) document.querySelector('#root .boot')!.textContent = `${course.name}邀你來滑！正在下載遊戲`
else if (challenge && !isDuelPage(location.hash)) document.querySelector('#root .boot')!.textContent = `${challenge.name}向你挑戰！正在下載遊戲`

// 遊戲和雪場的資料同時下載。下載不到雪場的話，由遊戲裡的畫面說明
fetchResort(home).catch(() => {})
import('./play').catch((error) => {
  console.error(error)
  const note = document.createElement('p')
  note.textContent = '下載不完整。請檢查網路，再重新整理這個網頁。'
  document.querySelector('#root .intro')!.replaceChildren(document.querySelector('#root h1')!, note)
  // 可能是手機留著舊的 index.html，它要的檔案已經換掉了
  watchUpdates(() => true)
})
