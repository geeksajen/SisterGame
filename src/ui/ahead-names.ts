/** 前方路況的岔路名稱要寫在哪裡。單位和那張圖的 viewBox 相同。 */

export const NAMES = {
  /** 字的大小，和 index.css 的 .ahead text 相同 */
  size: 16,
  /** 名稱離白線多遠 */
  gap: 10,
  /** 白線頂端圓點的半徑 */
  dot: 6,
  /** 上面那排比下面那排高多少 */
  row: 20,
}
const ROWS = 2
/** 名稱和右邊的白線、和左邊另一個名稱之間至少留多少空隙 */
const SPARE = 2, APART = 16

export interface Post { at: number; name: string }
/** side 是名稱在白線的哪一邊，0 代表先不寫；row 愈大愈高。 */
export interface Place { side: -1 | 0 | 1; row: number }

/** 中文字是方的，英數字和空格大約是六成寬 */
export const nameWidth = (name: string) => [...name].reduce((sum, c) => sum + (c.charCodeAt(0) < 256 ? 0.6 : 1), 0) * NAMES.size

/**
 * posts 由近到遠。岔路之間的距離不會隨著滑行改變，所以名稱一律寫在右邊，
 * 會碰到下一條白線時由近的那個升高一排，滑行時就不會左右跳來跳去。
 */
export function placeNames(posts: Post[], width: number): Place[] {
  const places = posts.map((): Place => ({ side: 0, row: 0 }))
  const reach = (i: number) => posts[i].at + NAMES.gap + nameWidth(posts[i].name)
  for (let i = posts.length - 1; i >= 0; i--) {
    if (reach(i) > width) continue
    const inTheWay = places.filter((_, j) => j > i && posts[j].at - NAMES.dot < reach(i) + SPARE)
    const row = Math.max(0, ...inTheWay.map((p) => p.row + 1))
    if (row < ROWS) places[i] = { side: 1, row }
  }
  // 剛從最右邊出現的，右邊還寫不下：左邊有空位才寫，不去擠比較近的
  posts.forEach(({ at, name }, i) => {
    if (reach(i) <= width) return
    const from = at - NAMES.gap - nameWidth(name)
    const free = posts.slice(0, i).every((p, j) => (places[j].side === 1 ? reach(j) : p.at + NAMES.dot) < from - APART)
    if (free && from > 0) places[i] = { side: -1, row: 0 }
  })
  return places
}
