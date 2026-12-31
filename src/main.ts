import '@fontsource/noto-sans-jp/500.css'
import '@fontsource/noto-sans-jp/900.css'
import '@fontsource/noto-sans-tc/500.css'
import '@fontsource/noto-sans-tc/900.css'
import './index.css'
import { abandon, download, greet } from './climb'
import { pending } from './game/challenge'
import { findCourse } from './game/course-link'
import { dayOf } from './game/daily'
import { findEvent } from './game/gates'
import { courseOf, homeOf, isDuelPage } from './game/lesson'
import { fetchResort, RESORTS } from './game/resorts'
import { findInvite } from './game/run-link'
import { loadSave } from './game/save'
import { loadWords } from './text'
import { watchUpdates } from './update'
import { opening } from './text/opening'

// 這個檔案很小，會先跑起來：寫上要去哪裡，再下載遊戲。從朋友的連結打開時，先說是誰邀請的
const save = loadSave(), challenge = pending(location.hash, save.shelved ? '' : save.challenge)
// 朋友分享的雪道最優先
const found = findInvite(location.hash), invite = found === 'lost' ? null : found
// 朋友分享的賽道，直接去那條的起點
const sent = findCourse(location.hash), course = sent && typeof sent === 'object' ? sent : null
// 從「即時對戰」的網址打開時不經過首頁，所以先下載比賽的那座
const home = invite ? invite.resort : course ? findEvent(course.event)!.resort : isDuelPage(location.hash) ? courseOf(save, dayOf(new Date())).resort : homeOf(save, challenge)
const from = invite ? opening.invited(invite.name) : course ? opening.course(course.name) : challenge && !isDuelPage(location.hash) ? opening.challenged(challenge.name) : undefined
greet(RESORTS.find((r) => r.id === home)!.name, from)
download()

// 遊戲和雪場的資料同時下載。下載不到雪場的話，由遊戲裡的畫面說明
fetchResort(home).catch(() => {})
// 文字下載好以後才能跑遊戲；打包後的網頁一開始就先下載 play（tools/web-build.ts 的 preloadGame），不會因為等文字變慢
loadWords().then(() => import('./play')).catch((error) => {
  console.error(error)
  abandon()
  const note = document.createElement('main'), title = document.createElement('h1'), text = document.createElement('p')
  note.className = 'fatal'
  title.textContent = opening.title
  text.textContent = opening.broken
  note.append(title, text)
  document.getElementById('root')!.replaceChildren(note)
  // 可能是手機留著舊的 index.html，它要的檔案已經換掉了
  watchUpdates(() => true)
})
