import { describe, expect, it } from 'vitest'
import { loadResort, RESORTS } from '../game/resorts/local'
import { NAMES, nameWidth, placeNames } from './ahead-names'
import type { Place, Post } from './ahead-names'

const WIDTH = 560

/** 名稱佔的範圍，和白線（含圓點）佔的範圍 */
const boxes = (posts: Post[], places: Place[]) => posts.flatMap(({ at, name }, i) => {
  const { side, row } = places[i], wide = nameWidth(name)
  const post = { of: i, left: at - NAMES.dot, right: at + NAMES.dot, low: -1, high: row }
  if (!side) return [post]
  const left = side > 0 ? at + NAMES.gap : at - NAMES.gap - wide
  return [post, { of: i, left, right: left + wide, low: row, high: row }]
})

const clashes = (posts: Post[], places: Place[]) => {
  const all = boxes(posts, places)
  return all.filter((a) => a.low >= 0).flatMap((a) => all
    .filter((b) => b.of !== a.of && b.left < a.right && a.left < b.right && b.low <= a.high && a.low <= b.high)
    .map((b) => `${posts[a.of].name}×${posts[b.of].name}`))
}

describe('前方路況的岔路名稱', () => {
  it('分得夠開時都寫在右邊同一排', () => {
    expect(placeNames([{ at: 20, name: '之字滑道' }, { at: 300, name: '終點' }], WIDTH)).toEqual([{ side: 1, row: 0 }, { side: 1, row: 0 }])
  })

  it('靠太近時，近的那個升高一排', () => {
    expect(placeNames([{ at: 20, name: '之字滑道' }, { at: 60, name: '飛濺雪碗' }], WIDTH)).toEqual([{ side: 1, row: 1 }, { side: 1, row: 0 }])
  })

  it('兩條岔路在同一個點時，名稱上下排', () => {
    expect(placeNames([{ at: 90, name: '火打雪道' }, { at: 90, name: '火打第 1 纜椅雪道' }], WIDTH).map((p) => p.row)).toEqual([1, 0])
  })

  it('最右邊寫不下時改寫左邊，左邊也沒空位就先不寫', () => {
    expect(placeNames([{ at: 540, name: '男子大迴轉' }], WIDTH)).toEqual([{ side: -1, row: 0 }])
    expect(placeNames([{ at: 380, name: '終點' }, { at: 540, name: '男子大迴轉' }], WIDTH)[1].side).toBe(-1)
    expect(placeNames([{ at: 440, name: '之字滑道' }, { at: 540, name: '男子大迴轉' }], WIDTH)[1].side).toBe(0)
    // 沒有重疊，但兩個名稱連在一起會看成一個
    expect(placeNames([{ at: 324, name: '男子大迴轉' }, { at: 504, name: '女子大迴轉' }], WIDTH)[1].side).toBe(0)
  })

  it.each(RESORTS)('$name每條滑道的每個位置，名稱都不重疊、不超出，近的一定看得到', ({ id }) => {
    const resort = loadResort(id)
    const bad = new Set<string>(), hidden = new Set<string>()
    for (const run of resort.runs) for (let along = 0; along < run.length; along += 2) {
      const posts = resort.outlook(run, along, 500).junctions.filter((j) => j.far < 500)
        .map((j) => ({ at: (j.far / 500) * WIDTH, name: j.run?.name ?? '終點' }))
      const places = placeNames(posts, WIDTH)
      for (const clash of clashes(posts, places)) bad.add(clash)
      for (const box of boxes(posts, places)) if (box.low >= 0 && (box.left < 0 || box.right > WIDTH)) bad.add(`${posts[box.of].name} 超出`)
      posts.forEach((p, i) => { if (!places[i].side && p.at < WIDTH * 0.7) hidden.add(`${run.name} ${along}：${p.name}`) })
    }
    expect([...bad]).toEqual([])
    expect([...hidden]).toEqual([])
  })
})
