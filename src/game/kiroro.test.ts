import { describe, expect, it } from 'vitest'
import { FreeRide } from './freeride'
import { loadResort } from './resorts/local'

const kiroro = loadResort('kiroro')
const idle = { steer: 0, up: false, down: false, jump: false }
const startNamed = (name: string) => kiroro.starts.find((s) => s.name === name)!
/** 放手滑到終點的一趟。 */
function ride(name: string, run?: string) {
  const start = startNamed(name), f = new FreeRide(kiroro, start, 'instant'), way = kiroro.waysFrom(start).find((w) => w.run.name === run)
  if (way) f.standAt(way)
  f.leave()
  while (f.finishTime === null && f.time < 300) f.update(1 / 60, idle)
  expect(f.finishTime, name).not.toBeNull()
  return f
}

describe('Kiroro', () => {
  it('海拔和真實的 Kiroro 相符，官網的 24 條雪道和隧道那條都在', () => {
    // 官方資料：最高 1180 公尺，落差 610 公尺
    expect(Math.abs(startNamed('Kiroro 纜車').height - 1180)).toBeLessThan(12)
    expect(Math.abs(startNamed('Kiroro 纜車').drop - 610)).toBeLessThan(12)
    expect(kiroro.runs.filter((r) => r.name && r.ja).length).toBe(25)
  })

  it('朝里動感和真的一樣：山頂到朝里全景的岔口是緩坡，後面才陡', () => {
    const run = kiroro.runs.find((r) => r.name === '朝里動感')!
    const slope = (from: number, to: number) => {
      const [a, b] = [from, to].map((s) => kiroro.pointOn(run, s)).map((p) => kiroro.slopeHeight(p.x, p.z))
      return (Math.atan2(a - b, to - from) * 180) / Math.PI
    }
    expect(slope(0, 500)).toBeLessThan(9)
    // 官方最陡 23.9 度
    const steepest = Math.max(...Array.from({ length: 24 }, (_, i) => slope(i * 100, i * 100 + 100)))
    expect(steepest).toBeGreaterThan(21)
    expect(steepest).toBeLessThan(28)
  })

  it('朝里全景沿著彎彎的山路，長度和官方的 2500 公尺相符', () => {
    expect(Math.abs(kiroro.runs.find((r) => r.name === '朝里全景')!.length - 2500)).toBeLessThan(100)
  })

  it('三處終點各在滑雪場山腳、飯店旁和余市谷底', () => {
    expect(kiroro.finishes.length).toBe(3)
    expect(Math.abs(ride('Kiroro 纜車', '朝里動感').altitude - 570)).toBeLessThan(20)
    expect(Math.abs(ride('朝里 2 號纜椅', '朝里 2-A').altitude - 850)).toBeLessThan(20)
  })

  it('余市 1-A 和 1-B 是分開的兩條，各自滑到山腳', () => {
    for (const run of ['余市 1-A', '余市 1-B']) expect(ride('余市 1 號纜椅', run).visited.map((r) => r.name)).toEqual([run])
  })

  it('家庭滑道接到 Gateway 滑道，一路滑回飯店', () => {
    const f = ride('家庭纜椅')
    expect(f.visited.map((r) => r.name)).toEqual(['家庭滑道', 'Gateway 滑道'])
    expect(f.altitude).toBeLessThan(540)
  })

  it('從飯店坐 Gateway 纜車，到山腳直接轉乘 Kiroro 纜車', () => {
    const [dock, ...others] = kiroro.docks.filter((d) => d.then)
    expect(others).toEqual([])
    expect(dock.lift.name).toBe('Gateway 纜車')
    expect(dock.start.name).toBe('Kiroro 纜車')
  })

  it('從余市 2 號纜椅的谷底上來，可以滑回滑雪場的山腳', () => {
    for (const run of ['余市 1-A', '余市 1-B']) expect(ride('余市 2 號纜椅', run).altitude, run).toBeLessThan(620)
  })
})
