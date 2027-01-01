import '@fontsource/noto-sans-jp/500.css'
import '@fontsource/noto-sans-jp/900.css'
import '@fontsource/noto-sans-tc/500.css'
import '@fontsource/noto-sans-tc/900.css'
import './index.css'
import { abandon, download, greet } from './climb'
import { unfold } from './depot'
import { findTogether, LINK, pending, resortOf } from './game/challenge'
import { findCourse } from './game/course-link'
import { dayOf } from './game/daily'
import { findEvent } from './game/gates'
import { courseOf, homeOf, isDuelPage } from './game/lesson'
import { fetchResort, RESORTS } from './game/resorts'
import { findGroup, weeklyEvent, weekOf } from './game/league-link'
import { findInvite } from './game/run-link'
import { loadSave } from './game/save'
import { findShort } from './game/short-link'
import { moving, mustMove } from './move'
import { loadWords } from './text'
import { watchUpdates } from './update'
import { opening } from './text/opening'

// 這個檔案很小，會先跑起來：寫上要去哪裡，再下載遊戲。
download()
// 短網址先換成整串的挑戰，才知道要去哪裡；拿不到就留著，由遊戲再試一次、說明原因
const words = loadWords()
// 從舊網址搬過來時，先把進度收好再讀存檔
if (mustMove()) void moving().then(start)
else start()

function start() {
  const short = findShort(location.hash)
  if (short) void unfold(short).then((found) => {
    if (typeof found === 'object' && findShort(location.hash) === short) history.replaceState(null, '', location.pathname + location.search + LINK + found.code)
  }).finally(begin)
  else begin()
}

function begin() {
  // 從朋友的連結打開時，先說是誰邀請的
  const save = loadSave(), challenge = pending(location.hash, save.shelved ? '' : save.challenge)
  // 朋友分享的雪道最優先
  const found = findInvite(location.hash), mate = findTogether(location.hash)
  const invite = mate ? { name: mate.name, resort: resortOf(mate) } : found === 'lost' ? null : found
  // 朋友分享的賽道，直接去那條的起點
  const sent = findCourse(location.hash), course = sent && typeof sent === 'object' ? sent : null
  // 群組的連結去這一週的賽道
  const group = findGroup(location.hash)
  // 從「即時對戰」的網址打開時不經過首頁，所以先下載比賽的那座
  const home = group ? weeklyEvent(weekOf(Date.now())).resort : invite ? invite.resort : course ? findEvent(course.event)!.resort : isDuelPage(location.hash) ? courseOf(save, dayOf(new Date())).resort : homeOf(save, challenge)
  const from = group ? opening.weekly : invite ? opening.invited(invite.name) : course ? opening.course(course.name) : challenge && !isDuelPage(location.hash) ? opening.challenged(challenge.name) : undefined
  greet(RESORTS.find((r) => r.id === home)!.name, from)

  // 遊戲和雪場的資料同時下載。下載不到雪場的話，由遊戲裡的畫面說明
  fetchResort(home).catch(() => {})
  // 文字下載好以後才能跑遊戲；打包後的網頁一開始就先下載 play（tools/web-build.ts 的 preloadGame），不會因為等文字變慢
  words.then(() => import('./play')).catch((error) => {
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
}
