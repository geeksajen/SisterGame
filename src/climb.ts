import { Climb, wordOf } from './climbing'
import { opening } from './text/opening'

/**
 * 等雪山的畫面：坐纜椅上山，走過的纜繩變成金色，就是進度。樣式是 index.css 的 #climb。
 * 寫在 index.html 裡、放在 React 外面：網頁一打開就看得到，遊戲下載好接手時才不會重畫或跳一下。
 * main.ts 會用到，要保持很小。
 */
const part = (name = '') => document.querySelector<HTMLElement>(`#climb ${name}`)!
const page = document.getElementById('climb')!

/** 正在走的這一趟；收起來以後是 null */
let trip: Climb | null = new Climb()
let timer = 0

function draw({ shown }: Climb, word: string) {
  const percent = String(Math.round(shown * 100)), rate = part('.rate')
  page.style.setProperty('--climbed', shown.toFixed(3))
  rate.setAttribute('aria-valuenow', percent)
  rate.querySelector('b')!.textContent = percent
  part('.step').textContent = word
}

/** 寫上要去哪裡，以及標題，例如是誰邀請的。 */
export function greet(place: string, title = opening.heading(place)) {
  part('.mast b').textContent = place
  part('.title').textContent = title
  // index.html 裡先寫著中文，換成玩家的語言
  document.title = opening.title
  part('h1').replaceChildren(...opening.mark.map((line) => {
    const span = document.createElement('span')
    span.textContent = line
    return span
  }))
  part('.rate').setAttribute('aria-label', opening.climbing)
  const credits = opening.credits.split(/\{\w+\}/)
  part('.credits').childNodes.forEach((node, i) => { if (i % 2 === 0) node.textContent = credits[i / 2] })
  page.classList.add('named')
}
/** 遊戲還在下載。 */
export function download() {
  const began = performance.now()
  timer = window.setInterval(() => {
    trip!.download((performance.now() - began) / 1000)
    draw(trip!, wordOf(null))
  }, 100)
}
/** 雪山準備到哪裡（0 到 1）。收起來以後再呼叫，就是從山腳重新出發。 */
export function climb(progress: number) {
  clearInterval(timer)
  if (!trip) {
    trip = new Climb()
    // 上次停在山頂，直接回到山腳，不要看到它倒著走
    page.className = 'reset'
    draw(trip, '')
    void page.offsetWidth
    page.className = ''
  }
  trip.prepare(progress)
  draw(trip, wordOf(progress))
}
/** 到站，淡出。 */
export function arrive() {
  if (!trip) return
  climb(1)
  trip = null
  page.className = 'gone'
}
/** 出了問題，馬上收起來，讓人看到說明。 */
export function abandon() {
  clearInterval(timer)
  trip = null
  page.className = 'reset gone'
}
