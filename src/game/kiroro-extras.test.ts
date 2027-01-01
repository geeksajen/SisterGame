import { describe, expect, it } from 'vitest'
import { FreeRide } from './freeride'
import { loadResort } from './resorts/local'

const resort = loadResort('kiroro'), run = (ja: string) => resort.runs.find((r) => r.ja === ja || r.key === ja)!
const still = { steer: 0, up: false, down: false, jump: false }

describe('Kiroro 照官方地圖補上的東西', () => {
  it('夜間照明立在三條雪道旁邊，不擋在任何滑道上，也不貼著別的東西', () => {
    for (const ja of ['センターA', 'センターB', 'ファミリーコース']) {
      const r = run(ja), lit = resort.lamps.filter((l) => resort.near(l.x, l.z).some((n) => n.run === r && n.gap < n.width + 6))
      expect(lit.length * 60, ja).toBeGreaterThan(r.length)
    }
    for (const { x, z } of resort.lamps) {
      expect(resort.offRun(x, z)).toBeGreaterThan(2.5)
      expect(resort.buildingAt(x, z, 2)).toBeNull()
    }
    expect(loadResort('nekoma').lamps).toEqual([])
  })

  it('有罩子的是官方地圖上的五條，其中四條是四人座', () => {
    const hooded = resort.lifts.filter((l) => l.hood)
    expect(hooded).toHaveLength(5)
    expect(hooded.filter((l) => l.seats === 4)).toHaveLength(4)
    for (const { lift } of resort.docks) if (lift.reverse) expect(lift.hood).toBe(lift.reverse.hood)
  })

  it('Café Crest 蓋在長峰 1 旁邊，不擋住滑道', () => {
    const { building } = resort.cafe!
    for (const [x, z] of building.path) expect(resort.offRun(x, z)).toBeGreaterThan(0.5)
    expect(resort.buildingAt(resort.cafe!.x, resort.cafe!.z)).toBe(building)
    expect(resort.near(building.maxX + 12, resort.cafe!.z).some((n) => n.run === run('長峰第1'))).toBe(true)
  })

  it('朝里 1-A 的捷徑放開方向鍵滑得完，接回朝里 1-A，再到山腳', () => {
    const link = resort.runs.find((r) => r.key === '朝里 1-A 捷徑')!
    const f = new FreeRide(resort, resort.starts[0], 'instant')
    f.standAt({ run: link, along: 0, heading: resort.pointOn(link, 0).heading }, 2)
    let joined = false
    for (let t = 0; t < 240 && !f.finished; t += 1 / 30) {
      f.update(1 / 30, still)
      if (f.run?.ja === '朝里第1-A') joined = true
      expect(f.crash).toBe(0)
    }
    expect(joined).toBe(true)
    expect(f.finished).toBe(true)
  })

  it('余市的終點線貼近纜椅，滑到官方寫的長度附近才算到，過線後停在搭車的地方', () => {
    for (const [ja, least, name] of [['余市第1-A', 1730, '余市 1 號纜椅'], ['余市第1-B', 1830, '余市 1 號纜椅'], ['余市第2-A', 450, '余市 2 號纜椅'], ['余市第2-B', 420, '余市 2 號纜椅']] as const) {
      const start = resort.starts.find((s) => s.name === '余市 1 號纜椅')!, way = resort.waysFrom(start).find((w) => w.run === run(ja))!
      for (const up of [false, true]) {
        const f = new FreeRide(resort, start, 'instant')
        f.standAt(way)
        f.leave()
        while (f.time < 200 && !f.finished) f.update(1 / 30, { ...still, up })
        expect(f.travelled, ja).toBeGreaterThan(least)
        for (let t = 0; t < 25; t += 1 / 30) f.update(1 / 30, still)
        expect(f.crash, ja).toBe(0)
        expect(f.dock?.lift.name, ja).toBe(name)
      }
    }
  })
})
