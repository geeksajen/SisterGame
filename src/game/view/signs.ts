import * as THREE from 'three'
import { say } from '../../text'
import { FONT } from '../../text/language'

function canvasTexture(width: number, height: number, draw: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const c = canvas.getContext('2d')!
  draw(c)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return { texture, redraw: () => { draw(c); texture.needsUpdate = true } }
}

/** 滑道名牌：左側色塊是難度，大字中文、小字是現場看得到的日文名稱。 */
export function signTexture(name: string, ja: string, color: string) {
  const fit = (c: CanvasRenderingContext2D, text: string, weight: number, size: number, width: number) => {
    c.font = `${weight} ${size}px ${FONT}`
    const wide = c.measureText(text).width
    if (wide > width) c.font = `${weight} ${Math.floor((size * width) / wide)}px ${FONT}`
  }
  const { texture, redraw } = canvasTexture(512, 192, (c) => {
    c.fillStyle = '#ffffff'
    c.fillRect(0, 0, 512, 192)
    c.fillStyle = color
    c.fillRect(0, 0, 56, 192)
    c.fillStyle = '#14284a'
    c.textBaseline = 'middle'
    fit(c, name, 900, 72, 416)
    // 日文版的名字就是下面那行日文，寫一次就好
    if (name === ja) return c.fillText(name, 76, 100)
    c.fillText(name, 76, 78)
    fit(c, ja, 500, 32, 416)
    c.fillText(ja, 78, 148)
  })
  // 字型是分段下載的，載入後再畫一次
  void Promise.all([document.fonts.load(`900 72px ${FONT}`, name), document.fonts.load(`500 32px ${FONT}`, ja)]).then(redraw, () => {})
  return texture
}

/** 朋友分享雪道的路牌：深藍底白字、白框，上面的雪是立體的。 */
export function greetingTexture(who: string, run: string, where: string) {
  const { texture, redraw } = canvasTexture(768, 384, (c) => {
    c.fillStyle = '#ffffff'
    c.fillRect(0, 0, 768, 384)
    c.fillStyle = '#14284a'
    c.fillRect(16, 16, 736, 352)
    c.fillStyle = '#ffffff'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    for (const [text, size, y] of [[who, 74, 100], [run, 122, 212], [where, 52, 320]] as const) {
      c.font = `900 ${size}px ${FONT}`
      c.fillText(text, 384, y, 690)
    }
  })
  void document.fonts.load(`900 74px ${FONT}`, who + run + where).then(redraw, () => {})
  return texture
}

/** 首頁衣架下面的木牌，寫「換造型」。 */
export function clothesTexture() {
  const text = say.profile.changeOutfit
  const { texture, redraw } = canvasTexture(512, 160, (c) => {
    c.fillStyle = '#ffffff'
    c.fillRect(0, 0, 512, 160)
    c.fillStyle = '#14284a'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.font = `900 116px ${FONT}`
    c.font = `900 ${Math.min(116, Math.floor((116 * 476) / c.measureText(text).width))}px ${FONT}`
    c.fillText(text, 256, 86)
  })
  void document.fonts.load(`900 116px ${FONT}`, text).then(redraw, () => {})
  return texture
}

/**
 * 苗場王子的牆面，橫四間、高四層：ribbon 是高樓整圈連著的鏡面玻璃，wide 是寬的窗，grid 是一格一格的方窗。
 * lit 為 true 時是夜晚發光的部分。
 */
export function facadeTexture(face: 'ribbon' | 'wide' | 'grid', lit: boolean) {
  const SIZE = 512, CELL = SIZE / 4, mirror = face === 'ribbon'
  const [pier, top, high] = { ribbon: [0, 36, 74], wide: [13, 34, 58], grid: [28, 30, 68] }[face]
  const { texture } = canvasTexture(SIZE, SIZE, (c) => {
    c.fillStyle = lit ? '#000000' : '#ffffff'
    c.fillRect(0, 0, SIZE, SIZE)
    for (let j = 0; j < 4; j++) {
      for (let i = 0; i < 4; i++) {
        // 有些房間沒開燈
        const x = i * CELL + pier, y = j * CELL + top, wide = CELL - pier * 2, dark = (i * 7 + j * 5) % 4 === 0
        c.fillStyle = lit ? (dark ? '#1a1208' : '#ffc766') : mirror ? (dark ? '#5d8ba6' : '#74a5bd') : dark ? '#3f4f66' : '#50637d'
        c.fillRect(x, y, wide, high)
        if (lit) continue
        // 玻璃上緣映著天空，中間一道窗框
        c.fillStyle = mirror ? '#a5cbdc' : '#7f93ad'
        c.fillRect(x, y, wide, 16)
        c.fillStyle = mirror ? '#c4dbe6' : '#d5dbe4'
        c.fillRect(i * CELL + CELL / 2 - 2, y, 4, high)
      }
      if (lit) continue
      // 每層樓板下面的影子
      if (mirror) c.fillStyle = '#d5dae3'
      if (mirror) c.fillRect(0, j * CELL + top + high, SIZE, 7)
    }
  })
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.anisotropy = 8
  return texture
}

/** 建築牆面，每格一扇窗；lit 為 true 時是夜晚發光的部分。 */
export function windowTexture(lit: boolean) {
  const { texture } = canvasTexture(256, 256, (c) => {
    c.fillStyle = lit ? '#000000' : '#f0dcc6'
    c.fillRect(0, 0, 256, 256)
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 4; j++) {
        // 有些房間沒開燈
        const dark = (i * 7 + j * 5) % 4 === 0
        c.fillStyle = lit ? (dark ? '#1a1208' : '#ffc766') : dark ? '#5d7390' : '#7f97b5'
        c.fillRect(i * 64 + 12, j * 64 + 14, 40, 34)
        if (lit) continue
        c.fillStyle = '#ffffff'
        c.fillRect(i * 64 + 10, j * 64 + 48, 44, 5)
      }
    }
  })
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(1 / 4, 1 / 4)
  return texture
}
