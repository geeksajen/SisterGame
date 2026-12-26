import { copyText } from './copy'

/** 手機和平板沒有方向鍵，還不能玩：說明要用電腦，並幫忙把網址帶過去。這時不下載遊戲，省流量。 */
export function greet(play: () => void) {
  const intro = document.querySelector('#root .intro')!, before = [...intro.children]
  const card = document.createElement('div'), title = document.createElement('h2'), about = document.createElement('p')
  card.className = 'where'
  title.textContent = '請用電腦打開'
  about.textContent = '在日本真實地形的雪場滑雪，轉彎、煞車和跳躍都要用鍵盤，所以手機和平板還不能玩。把網址傳到電腦，用 Chrome、Edge 或 Firefox 打開就可以玩，不用安裝。'
  card.append(title, about)

  const row = document.createElement('div')
  row.className = 'start'
  const button = (text: string, kind: string, act: (self: HTMLButtonElement) => void) => {
    const b = document.createElement('button')
    b.textContent = text
    b.className = kind
    b.onclick = () => act(b)
    row.append(b)
  }
  const url = location.href
  if ('share' in navigator) button('把網址傳出去', 'primary', () => void navigator.share({ title: document.title, url }).catch(() => {}))
  button('複製網址', 'secondary', (self) => void copyText(url).then((done) => { self.textContent = done ? '複製好了' : '請從網址列複製' }))

  const anyway = document.createElement('button')
  anyway.textContent = '我接了鍵盤，直接開始'
  anyway.onclick = () => {
    intro.classList.remove('phone')
    intro.replaceChildren(...before)
    play()
  }
  intro.classList.add('phone')
  intro.replaceChildren(document.querySelector('#root h1')!, card, row, anyway)
}
