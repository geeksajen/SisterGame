import { describe, expect, it } from 'vitest'
import { levelsFor, Pace } from './quality'

const LEVELS = levelsFor(1).length

/** 讓一台電腦跑一段時間。cost 是每一級畫質時，一幀要花幾毫秒；回傳中途換了幾次畫質。 */
function run(pace: Pace, seconds: number, cost: (level: number, frame: number) => number) {
  let changes = 0
  for (let t = 0, n = 0; t < seconds; n++) {
    const frame = cost(pace.level, n) / 1000
    if (pace.update(frame)) changes++
    t += frame
  }
  return changes
}

describe('畫質', () => {
  it('一般螢幕不會有看不出差別的級數，高解析度螢幕多幾級', () => {
    expect(levelsFor(1).map((q) => q.ratio)).toEqual([1, 1, 0.75, 0.5])
    expect(levelsFor(1.25).map((q) => q.ratio)).toEqual([1.25, 1, 1, 0.75, 0.5])
    expect(levelsFor(3).map((q) => q.ratio)).toEqual([2, 1.5, 1, 1, 0.75, 0.5])
  })

  it('跑得動的電腦一直維持最好看', () => {
    const pace = new Pace(LEVELS)
    expect(run(pace, 120, () => 16.7)).toBe(0)
    expect(pace.level).toBe(0)
  })

  it('偶爾卡一下不會降畫質', () => {
    const pace = new Pace(LEVELS)
    run(pace, 120, (_, n) => (n % 90 < 8 ? 40 : 16.7))
    expect(pace.level).toBe(0)
  })

  it('跟不上的電腦幾秒內就降到跑得順的那一級，然後不再變', () => {
    const pace = new Pace(LEVELS), cost = (level: number) => [36, 27, 20, 17][level]
    run(pace, 6, cost)
    expect(pace.level).toBe(2)
    expect(run(pace, 60, cost)).toBe(0)
  })

  it('每秒固定只給 30 張時，降畫質也沒用，就換回好看的', () => {
    const pace = new Pace(LEVELS)
    run(pace, 30, () => 33.3)
    expect(pace.level).toBe(0)
    expect(run(pace, 60, () => 33.3)).toBe(0)
  })

  it('只慢了一陣子的，順了以後換畫面時會試著調回來', () => {
    const pace = new Pace(LEVELS)
    run(pace, 3, (level) => [40, 17, 17, 17][level])
    expect(pace.level).toBe(1)
    run(pace, 20, () => 16.7)
    expect(pace.restart()).toBe(true)
    run(pace, 60, () => 16.7)
    expect(pace.level).toBe(0)
  })

  it('真的跑不動的只試一次，之後不再試', () => {
    const pace = new Pace(LEVELS), cost = (level: number) => [36, 17, 17, 17][level]
    run(pace, 30, cost)
    expect(pace.level).toBe(1)
    pace.restart()
    expect(run(pace, 30, cost)).toBe(1)
    expect(pace.level).toBe(1)
    expect(pace.restart()).toBe(false)
  })
})
