import type { DuelState } from '../game/duel'
import type { Engine } from '../game/engine'
import type { Story } from '../game/report'

/** 對戰的戰報圖：橫的，傳到聊天室才不會佔掉整個畫面。照片是遊戲當場拍的，字畫在旁邊，縮小了也看得清楚。 */

/** 一半的大小，拍照和寫字都放大 SHARP 倍；1200×630 是聊天軟體常見的橫圖比例 */
const WIDTH = 600
const HEIGHT = 315
const SHARP = 2
/** 左邊深色那塊上緣和下緣到哪裡 */
const SLANT = [298, 244]
const INK = '#14284a'
const GOLD = '#ffc531'
const font = (size: number) => `900 ${size}px 'Noto Sans TC', 'Microsoft JhengHei', sans-serif`

/** 名字太長就縮短。 */
function fitted(pen: CanvasRenderingContext2D, text: string, room: number) {
  if (pen.measureText(text).width <= room) return text
  const letters = [...text]
  while (letters.length > 1 && pen.measureText(`${letters.join('')}…`).width > room) letters.pop()
  return `${letters.join('')}…`
}

/** 站在左邊和右邊的人；贏的在右邊。平手時 crowned 是 false。 */
export interface Sides { left: string; right: string; score: [number, number]; crowned: boolean }
/** 站哪一邊：輸的在左邊，贏的在右邊；平手時房主在右邊。 */
export function sidesOf({ match, score, hosting }: DuelState, me: string): Sides & { mine: 'left' | 'right' } {
  const { mine, theirs, friend } = match!, tied = theirs?.time === mine!.time, right = tied ? hosting : !theirs || mine!.time < theirs.time
  return right ? { left: friend.name, right: me, score: [score.theirs, score.mine], crowned: !tied, mine: 'right' } : { left: me, right: friend.name, score: [score.mine, score.theirs], crowned: !tied, mine: 'left' }
}

/** 拍照、寫字，做成一張 JPEG。還沒開始頒獎就是 null。 */
export function reportCard(engine: Engine, { title, why }: Story, { left, right, score, crowned }: Sides) {
  const shot = engine.photograph({ width: WIDTH, height: HEIGHT, left: 268, right: 592, top: 14, bottom: 276 }, SHARP)
  if (!shot) return null
  const { sheet, places } = shot, pen = sheet.getContext('2d')!
  pen.scale(SHARP, SHARP)
  const slab = (color: string, more: number) => {
    pen.fillStyle = color
    pen.beginPath()
    pen.moveTo(0, 0)
    pen.lineTo(SLANT[0] + more, 0)
    pen.lineTo(SLANT[1] + more, HEIGHT)
    pen.lineTo(0, HEIGHT)
    pen.fill()
  }
  slab(GOLD, 10)
  slab(INK, 0)
  pen.textBaseline = 'middle'
  const write = (text: string, x: number, y: number, size: number, color: string) => {
    pen.font = font(size)
    pen.fillStyle = color
    pen.fillText(text, x, y)
  }
  write(why, 22, 54, 27, GOLD)
  title.forEach((line, i) => write(line, 20, 110 + i * 67, 60, '#ffffff'))
  write('雪崩快遞', 22, 285, 24, '#ffffff')

  pen.textAlign = 'center'
  const row = 285, middle = (places.left + places.right) / 2
  const plate = (x: number, y: number, width: number, height: number, round: number, color: string) => {
    pen.fillStyle = color
    pen.beginPath()
    pen.roundRect(x - width / 2, y - height / 2, width, height, round)
    pen.fill()
  }
  pen.font = font(28)
  const parts = [String(score[0]), ' : ', String(score[1])], widths = parts.map((p) => pen.measureText(p).width), all = widths.reduce((a, b) => a + b), board = all + 30
  /** 名牌貼在比分旁邊，side 是左邊 -1、右邊 1 */
  const tag = (name: string, side: number, gold: boolean) => {
    pen.font = font(24)
    const text = fitted(pen, name, 82), width = Math.max(72, pen.measureText(text).width + 28), x = middle + side * (board / 2 + 9 + width / 2)
    plate(x, row + 4, width, 40, 16, '#14284a33')
    if (gold) plate(x, row, width + 8, 48, 19, GOLD)
    plate(x, row, width, 40, 16, '#ffffff')
    write(text, x, row + 1, 24, INK)
    if (!gold) return
    pen.save()
    pen.translate(x - 15, row - 38)
    pen.lineJoin = 'round'
    pen.lineWidth = 2.6
    pen.strokeStyle = INK
    pen.fillStyle = GOLD
    const crown = new Path2D('M3 19L1.5 5l7.5 5L15 2l6 8l7.5-5L27 19Z')
    pen.fill(crown)
    pen.stroke(crown)
    pen.restore()
  }
  tag(left, -1, false)
  tag(right, 1, crowned)
  // 比分寫在兩個名字中間，贏的那邊是金色
  plate(middle, row, board, 44, 16, INK)
  pen.textAlign = 'left'
  let x = middle - all / 2
  parts.forEach((part, i) => {
    write(part, x, row + 1, 28, i !== 1 && score[i ? 1 : 0] > score[i ? 0 : 1] ? GOLD : '#ffffff')
    x += widths[i]
  })
  return sheet
}

/** 畫布變成可以傳出去的檔案。直接做好，不用等：手機要在按下去的當下打開分享選單。 */
export function toFile(sheet: HTMLCanvasElement, name: string) {
  const url = sheet.toDataURL('image/jpeg', 0.9), bytes = Uint8Array.from(atob(url.split(',')[1]), (c) => c.charCodeAt(0))
  return { url, file: new File([bytes], name, { type: 'image/jpeg' }) }
}
