import type { DuelState } from '../game/duel'
import type { Engine } from '../game/engine'
import type { Story } from '../game/report'
import { FONT } from '../text/language'
import { opening } from '../text/opening'

/** 傳給朋友的圖：對戰的戰報，和自己練習的成績。橫的，傳到聊天室才不會佔掉整個畫面。照片是遊戲當場拍的，字畫在旁邊，縮小了也看得清楚。 */

/** 一半的大小，拍照和寫字都放大 SHARP 倍；1200×630 是聊天軟體常見的橫圖比例 */
const WIDTH = 600
const HEIGHT = 315
const SHARP = 2
/** 左邊深色那塊上緣和下緣到哪裡 */
const SLANT = [298, 244]
const INK = '#14284a'
const GOLD = '#ffc531'
const font = (size: number) => `900 ${size}px ${FONT}`

/** 名字太長就縮短。 */
function fitted(pen: CanvasRenderingContext2D, text: string, room: number) {
  if (pen.measureText(text).width <= room) return text
  const letters = [...text]
  while (letters.length > 1 && pen.measureText(`${letters.join('')}…`).width > room) letters.pop()
  return `${letters.join('')}…`
}

/** 左邊的深藍色塊，邊上一條金線。之後座標都用一半的大小。 */
function slabs(pen: CanvasRenderingContext2D) {
  pen.scale(SHARP, SHARP)
  for (const [color, more] of [[GOLD, 10], [INK, 0]] as const) {
    pen.fillStyle = color
    pen.beginPath()
    pen.moveTo(0, 0)
    pen.lineTo(SLANT[0] + more, 0)
    pen.lineTo(SLANT[1] + more, HEIGHT)
    pen.lineTo(0, HEIGHT)
    pen.fill()
  }
}
const writer = (pen: CanvasRenderingContext2D) => (text: string, x: number, y: number, size: number, color: string) => {
  pen.font = font(size)
  pen.fillStyle = color
  pen.fillText(text, x, y)
}
/** 圓角的底，x 和 y 是正中央 */
const plater = (pen: CanvasRenderingContext2D) => (x: number, y: number, width: number, height: number, round: number, color: string) => {
  pen.fillStyle = color
  pen.beginPath()
  pen.roundRect(x - width / 2, y - height / 2, width, height, round)
  pen.fill()
}

/** 站在左邊和右邊的人；贏的在右邊。平手時 crowned 是 false。label 有值就寫在兩個名字中間，不寫比分；left 是空的就只有一個人，名字放正中間。 */
export interface Sides { left: string; right: string; score: [number, number]; crowned: boolean; label?: string }
/** 站哪一邊：輸的在左邊，贏的在右邊；平手時房主在右邊。 */
export function sidesOf({ match, score, hosting }: DuelState, me: string): Sides & { mine: 'left' | 'right' } {
  const { mine, theirs, friend } = match!
  return place(me, friend.name, mine!.time, theirs?.time ?? Infinity, hosting, score)
}
/** 和朋友留下的紀錄比：平手時自己在右邊。label 是第幾次挑戰。 */
export const sidesAgainst = (me: string, friend: string, mine: number, theirs: number, label: string) => ({ ...place(me, friend, mine, theirs, true, { mine: 0, theirs: 0 }), label })
function place(me: string, friend: string, mine: number, theirs: number, first: boolean, score: DuelState['score']): Sides & { mine: 'left' | 'right' } {
  const tied = theirs === mine, right = tied ? first : mine < theirs
  return right ? { left: friend, right: me, score: [score.theirs, score.mine], crowned: !tied, mine: 'right' } : { left: me, right: friend, score: [score.mine, score.theirs], crowned: !tied, mine: 'left' }
}

/** 拍照、寫字，做成一張 JPEG。還沒開始頒獎就是 null。 */
export function reportCard(engine: Engine, { title, why }: Pick<Story, 'title' | 'why'>, { left, right, score, crowned, label }: Sides) {
  const shot = engine.photograph({ width: WIDTH, height: HEIGHT, left: 268, right: 592, top: 14, bottom: 276 }, SHARP)
  if (!shot) return null
  const { sheet, places } = shot, pen = sheet.getContext('2d')!
  slabs(pen)
  pen.textBaseline = 'middle'
  const write = writer(pen)
  write(why, 22, 54, 27, GOLD)
  title.forEach((line, i) => write(line, 20, 110 + i * 67, 60, '#ffffff'))
  write(opening.title, 22, 285, 24, '#ffffff')

  pen.textAlign = 'center'
  const row = 285, middle = (places.left + places.right) / 2
  const plate = plater(pen)
  const size = label ? 22 : 28
  pen.font = font(size)
  const parts = label ? [label] : [String(score[0]), ' : ', String(score[1])], widths = parts.map((p) => pen.measureText(p).width), all = widths.reduce((a, b) => a + b)
  let board = all + 30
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
  if (!left) {
    board = -18 - Math.max(72, Math.min(82, (pen.font = font(24), pen.measureText(right).width)) + 28)
    tag(right, 1, crowned)
    return sheet
  }
  tag(left, -1, false)
  tag(right, 1, crowned)
  // 比分寫在兩個名字中間，贏的那邊是金色
  plate(middle, row, board, 44, 16, INK)
  pen.textAlign = 'left'
  let x = middle - all / 2
  parts.forEach((part, i) => {
    write(part, x, row + 1, size, !label && i !== 1 && score[i ? 1 : 0] > score[i ? 0 : 1] ? GOLD : '#ffffff')
    x += widths[i]
  })
  return sheet
}

/** 每一門的顏色：乾淨、打滑、漏門，和 index.css 的 .marks 一樣 */
const MARKS: Record<string, string> = { c: '#1c9c56', s: GOLD, m: '#d93424' }
/** 拍一張剛剛那一趟過門的照片，還沒寫字；放大的倍數和戰報一樣。 */
export const shootRun = (engine: Engine) => engine.photographRun({ width: WIDTH, height: HEIGHT }, SHARP)
/** 自己練習的成績圖：照片上寫標題、時間、賽道和每一門。改名字時照片不用重拍。 */
export function runCard(photo: HTMLCanvasElement, { title, time, course, marks, name }: { title: string; time: string; course: string; marks: string; name: string }) {
  const sheet = Object.assign(document.createElement('canvas'), { width: photo.width, height: photo.height }), pen = sheet.getContext('2d')!
  pen.drawImage(photo, 0, 0)
  slabs(pen)
  pen.textBaseline = 'middle'
  const write = writer(pen)
  /** 太寬就縮小，不要蓋到金線 */
  const squeeze = (text: string, y: number, size: number, room: number, color: string) => {
    pen.font = font(size)
    write(text, 22, y, Math.min(size, (size * room) / pen.measureText(text).width), color)
  }
  squeeze(title, 52, 28, 252, GOLD)
  squeeze(time, 112, 68, 240, '#ffffff')
  squeeze(course, 172, 28, 226, '#ffffff')
  // 每一門一格，頭尾是圓的
  const wide = 208, each = (wide + 2) / Math.max(1, marks.length)
  pen.save()
  pen.beginPath()
  pen.roundRect(22, 203, wide, 15, 7)
  pen.clip()
  ;[...marks].forEach((m, i) => {
    pen.fillStyle = MARKS[m]
    pen.fillRect(22 + i * each, 203, each - 2, 15)
  })
  pen.restore()
  write(opening.title, 22, 285, 24, '#ffffff')
  if (!name) return sheet
  const plate = plater(pen)
  pen.font = font(24)
  const text = fitted(pen, name, 180), width = Math.max(72, pen.measureText(text).width + 28), x = WIDTH - 24 - width / 2
  plate(x, 289, width, 40, 16, '#14284a33')
  plate(x, 285, width, 40, 16, '#ffffff')
  pen.textAlign = 'center'
  write(text, x, 286, 24, INK)
  return sheet
}

/** 畫布變成可以傳出去的檔案。直接做好，不用等：手機要在按下去的當下打開分享選單。 */
export function toFile(sheet: HTMLCanvasElement, name: string) {
  const url = sheet.toDataURL('image/jpeg', 0.9), bytes = Uint8Array.from(atob(url.split(',')[1]), (c) => c.charCodeAt(0))
  return { url, file: new File([bytes], name, { type: 'image/jpeg' }) }
}
