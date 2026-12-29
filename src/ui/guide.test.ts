import { describe, expect, it } from 'vitest'
import { BOARDS } from '../game/carve'
import { gear, rig } from './format'
import { GUIDE, traits } from './guide'

describe('雪板的說明', () => {
  it('每塊板都有，而且放得下', () => {
    for (const { id, name } of BOARDS) {
      const { good, weak = '', skill } = GUIDE[id]
      // 起點地圖的面板一行 22 個字，選雪板的說明兩句加起來 29 個字；滑行中的提示前面還有雪板的名稱
      expect(good.length, `${name}：${good}`).toBeLessThanOrEqual(22)
      expect((good + weak).length, `${name}：${good}${weak}`).toBeLessThanOrEqual(29)
      expect(skill.length, `${name}：${skill}`).toBeLessThanOrEqual(18)
    }
  })

  it('能力的格數分得出每塊板擅長什麼', () => {
    const levels = Object.fromEntries(BOARDS.map((b) => [b.id, traits(b).map(([, level]) => level)]))
    for (const all of Object.values(levels)) for (const level of all) expect([1, 2, 3, 4, 5]).toContain(level)
    expect([levels.psl[0], levels.dh[0], levels.dh[2], levels.park[1]]).toEqual([5, 1, 5, 1])
  })

  it('單板要寫出是單板，雙板只寫名稱', () => {
    expect([gear('gs'), gear('hh')]).toEqual(['大迴轉板', '單板（錘頭板）'])
    expect([rig(null, false), rig(null, true), rig('sl', false), rig('pow', true)]).toEqual(['輕鬆操控', '輕鬆操控、單板', '競速操控、迴轉板', '競速操控、單板（粉雪板）'])
  })
})
