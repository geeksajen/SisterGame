import { describe, expect, it } from 'vitest'
import { Ascent } from './ascent'
import { FreeRide } from './freeride'
import { boardingOf } from './mountain-rider'
import { loadResort } from './resorts/local'

const rusutsu = loadResort('rusutsu')
const idle = { steer: 0, up: false, down: false, jump: false }
const DT = 1 / 60
const startNamed = (name: string) => rusutsu.starts.find((s) => s.name === name)!
/** 放手滑到終點的一趟。 */
function ride(name: string, run?: string) {
  const start = startNamed(name), f = new FreeRide(rusutsu, start, 'instant'), way = rusutsu.waysFrom(start).find((w) => w.run.name === run)
  if (way) f.standAt(way)
  f.leave()
  while (f.finishTime === null && f.time < 300) f.update(DT, idle)
  expect(f.finishTime, name).not.toBeNull()
  return f
}

describe('留壽都', () => {
  it('海拔和真實的留壽都相符，官網的 37 條雪道都在', () => {
    // 官方資料：最高 994 公尺，山腳約 400
    expect(Math.abs(startNamed('伊索拉 3 號纜椅').height - 994)).toBeLessThan(12)
    expect(Math.abs(ride('西山 1 號纜椅').altitude - 425)).toBeLessThan(20)
    expect(rusutsu.runs.filter((r) => r.name && r.ja).length).toBe(37)
  })

  it('五處山腳各有終點線，滑到哪一邊就在哪一邊抵達', () => {
    expect(rusutsu.finishes.length).toBe(5)
    expect(Math.abs(ride('東山 2 號纜車').altitude - 455)).toBeLessThan(25)
    expect(Math.abs(ride('伊索拉纜車').altitude - 455)).toBeLessThan(25)
    expect(Math.abs(ride('伊索拉 1 號纜椅', '汽船 B').altitude - 565)).toBeLessThan(25)
    expect(Math.abs(ride('伊索拉 3 號纜椅', '天堂景觀').altitude - 590)).toBeLessThan(25)
  })

  it('從老虎纜椅滑下來，出得了窪地回到飯店', () => {
    for (const run of ['菁英', '自然', '老虎']) expect(ride('西山老虎纜椅', run).visited.map((r) => r.name)).toEqual([run, '往西山 1 號纜椅', '白色戀人'])
  })

  it('東山 1 號纜車橫跨公路，兩個方向都直接轉乘上山', () => {
    const [out, home] = rusutsu.docks.filter((d) => d.then)
    expect(out.start.name).toBe('東山 2 號纜車')
    expect(home.start.name).toBe('西山纜車')
    expect(boardingOf(out)).toMatchObject({ name: '東山 1 號纜車，轉東山 2 號纜車', kind: 'gondola', runs: out.start.choices.map(({ name, level }) => ({ name, level })), drop: out.start.drop })
    // 一邊在飯店前，一邊在公路對面
    expect(Math.hypot(out.x - home.x, out.z - home.z)).toBeGreaterThan(1400)
    for (const dock of [out, home]) {
      const ride = new Ascent(dock), taken = [ride.dock]
      while (!ride.done) {
        const { along, dock: on } = ride
        ride.update(DT)
        if (ride.dock !== on) {
          // 換車的地方就在旁邊，走幾步就到
          expect(on.to - along).toBeLessThan(1)
          const from = on.lift.supports.at(-1)!, to = ride.dock.lift.supports[0]
          expect(Math.hypot(from.x - to.x, from.z - to.z)).toBeLessThan(70)
          taken.push(ride.dock)
        }
      }
      expect(taken).toEqual([dock, dock.then])
      // 跳過的話直接到第二條的終點
      const quick = new Ascent(dock)
      quick.press()
      expect(quick.dock).toBe(dock.then)
      expect(quick.near).toBe(true)
    }
  })
})
