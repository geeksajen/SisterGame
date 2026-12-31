/**
 * 把雪場檔裡的高度換一種寫法，網頁壓縮後小很多，解開來一公寸都不差。雪場檔本身不變，打包網頁版時才換（tools/web-build.ts）。
 * 雪面是連續的，照左邊、上面、左上三格就猜得到差不多多高，只寫差多少；再把高位和低位分開放，重複的就很多。
 */

export const toBytes = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0))
const toText = (bytes: Uint8Array) => {
  let out = ''
  for (const b of bytes) out += String.fromCharCode(b)
  return btoa(out)
}
/** 照旁邊三格猜的高度；第一排和第一行只有一邊可以看。 */
const guess = (h: Uint16Array, i: number, cols: number) => (i % cols ? h[i - 1] : 0) + (i >= cols ? h[i - cols] : 0) - (i % cols && i >= cols ? h[i - cols - 1] : 0)

/** 雪場檔原本的寫法：一格兩個位元組，低位在前。 */
export function readPlain(text: string) {
  const bytes = toBytes(text)
  return Uint16Array.from({ length: bytes.length / 2 }, (_, i) => bytes[i * 2] | (bytes[i * 2 + 1] << 8))
}
export function tighten(text: string, cols: number) {
  const h = readPlain(text), out = new Uint8Array(h.length * 2)
  for (let i = 0; i < h.length; i++) {
    const off = (h[i] - guess(h, i, cols)) & 0xffff
    out[i] = off >> 8
    out[h.length + i] = off & 0xff
  }
  return toText(out)
}
export function loosen(text: string, cols: number) {
  const bytes = toBytes(text), h = new Uint16Array(bytes.length / 2)
  for (let i = 0; i < h.length; i++) h[i] = ((bytes[i] << 8) | bytes[h.length + i]) + guess(h, i, cols)
  return h
}

interface Grid { cols: number; heights: string; tight?: true }
/** 把整座雪場的高度換成小的寫法。 */
export const tightResort = <T extends Grid & { far: Grid }>(data: T): T => {
  const shrink = <G extends Grid>(g: G): G => ({ ...g, heights: tighten(g.heights, g.cols), tight: true })
  return { ...shrink(data), far: shrink(data.far) }
}
