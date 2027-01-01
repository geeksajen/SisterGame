import { describe, expect, it } from 'vitest'
import { BOARDS } from './carve'
import { CarveRide } from './carve-ride'
import { Crowd } from './crowd'
import { FreeRide } from './freeride'
import { loadResort } from './resorts/local'

/** 選起點時挑一片樹林：從最近的纜車站出發，放著不動也會自己轉進去。 */
const nekoma = loadResort('nekoma'), kiroro = loadResort('kiroro')
const idle = { steer: 0, up: false, down: false, jump: false }
const DT = 1 / 60
const RIGS = ['放鬆', ...BOARDS.map((b) => b.id)]

function setOff(rig: string, name: string, place = nekoma) {
  const grove = place.groves.find((g) => g.name === name)!, { start, way } = place.wayInto(grove)!, board = BOARDS.find((b) => b.id === rig)
  const f = board ? new CarveRide(place, start, board.id, 'instant') : new FreeRide(place, start, 'instant')
  f.standAt(way)
  f.leave()
  f.bound = grove
  return { f, grove }
}

describe.each([
  // 中央連接道從哪一站直直滑都不會經過，所以站在入口前面
  ['粉雪稜線 1', '朝里 2 號纜椅', '朝里 2-C', 46, kiroro],
  ['橘光樹林 2', '朝里 2 號纜椅', '朝里 2-A', 113, kiroro],
  ['雪鋸樹林 3', '余市 2 號纜椅', '余市 2-B', 0, kiroro],
  ['閃光樹林 4', null, '中央連接道', 110, kiroro],
  ['條碼樹林 5', '長峰 2 號纜椅', '長峰 2-C', 446, kiroro],
  ['霧冰樹林 A', '霧冰纜椅', '霧冰 1', 212, nekoma],
  ['霧冰樹林 B', '霧冰纜椅', '霧冰 1', 62, nekoma],
  ['霧冰樹林 C', '霧冰纜椅', '霧冰 3', 170, nekoma],
  ['黑樹林 D', '岩石纜椅', '黑谷 3', 90, nekoma],
  ['白樹林 E', '白谷纜椅', '白谷 1', 72, nekoma],
] as const)('%s', (name, station, run, far, place) => {
  it(`最近的走法是從${station}滑${run}`, () => {
    const way = place.wayInto(place.groves.find((g) => g.name === name)!)!
    expect([way.midway ? null : way.start.name, way.way.run.name]).toEqual([station, run])
    expect(Math.abs(way.far - far)).toBeLessThan(20)
  })

  // 進去以後怎麼滑出來，由 grove.test.ts 和 grove-rides.test.ts 檢查
  it.each(RIGS)('%s：放著不動會自己轉進樹林，不會摔倒', (rig) => {
    const { f, grove } = setOff(rig, name, place), events = []
    for (let inside = 0; inside < 4 && f.time < 60; inside += f.grove ? DT : 0) {
      f.update(DT, idle)
      events.push(...f.events)
      f.events = []
    }
    expect(f.grove?.grove).toBe(grove)
    expect(f.bound).toBeNull()
    expect(events.filter((e) => e.type === 'crash' || e.type === 'return')).toEqual([])
  })
})

it('有人潮時一樣轉得進去', () => {
  for (const { name } of nekoma.groves) {
    const { f, grove } = setOff('放鬆', name)
    f.crowd = new Crowd(nekoma, 'busy', 5)
    f.crowd.clear(f.x, f.z, 45)
    while (f.time < 60 && f.finishTime === null && f.grove?.grove !== grove) f.update(DT, idle)
    expect(f.grove?.grove, name).toBe(grove)
  }
})

it('自己滑過頭就不再帶過去，照平常順著滑道', () => {
  const { f, grove } = setOff('放鬆', '霧冰樹林 B'), mouth = nekoma.pointOn(grove, 0)
  // 從入口下面一點的滑道上接著滑
  Object.assign(f, nekoma.pointOn(f.safe.run, 60))
  for (const end = f.time + 1; f.time < end;) f.update(DT, { ...idle, steer: 1 })
  f.standAt({ run: f.safe.run, along: 150, heading: 0 })
  f.leave()
  for (const end = f.time + 6; f.time < end;) f.update(DT, idle)
  expect(Math.hypot(f.x - mouth.x, f.z - mouth.z)).toBeGreaterThan(50)
  expect(f.bound).toBeNull()
  expect(f.grove).toBeNull()
})
