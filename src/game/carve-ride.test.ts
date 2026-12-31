import { describe, expect, it } from 'vitest'
import { BOARDS } from './carve'
import { DT, idle, open, ride } from './carve-bot'
import { CarveRide } from './carve-ride'
import { FreeRide } from './freeride'
import { loadResort } from './resorts/local'
import type { Input, SimEvent } from './skater'

const naeba = loadResort('naeba')
const start = naeba.starts.find((s) => s.name === '王子第 2 纜車')!
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

/** 照著按鍵滑幾秒，回傳期間發生的事。 */
function press(f: FreeRide, seconds: number, input: Partial<Input> = {}) {
  const events: SimEvent[] = []
  for (let t = 0; t < seconds; t += DT) {
    f.update(DT, { ...idle, ...input })
    events.push(...f.events)
    f.events = []
  }
  return events
}
/** 滑道在這裡朝哪個方向。 */
function along(f: CarveRide) {
  const here = naeba.near(f.x, f.z).find((n) => n.run === f.run)!
  return naeba.pointOn(here.run, here.along + 10).heading
}
/** 在滑道中間滑到有速度。 */
function rolling(board = BOARDS[1].id, speed = 16) {
  const f = open(naeba, start, board)
  while (f.speed < speed || f.clearance > -8 || f.airborne) f.update(DT, idle)
  f.events = []
  return f
}

describe('雪場的競速操控', () => {
  it('按住左右是壓刃刻滑，不會像輕鬆操控那樣馬上轉過去', () => {
    const race = rolling(), easy = new FreeRide(naeba, start, 'instant')
    Object.assign(easy, { x: race.x, y: race.y, z: race.z, speed: race.speed, heading: race.heading })
    const from = race.heading
    press(race, 0.4, { steer: 1 })
    press(easy, 0.4, { steer: 1 })
    expect(race.edge).toBeGreaterThan(0.3)
    expect(wrap(race.heading - from)).toBeGreaterThan(0.02)
    expect(wrap(easy.heading - from)).toBeGreaterThan(wrap(race.heading - from) * 1.2)
  })

  it('剛放開左右時不會被拉走，過一陣子才順著滑道', () => {
    for (const { id } of BOARDS) {
      const f = rolling(id)
      press(f, 0.1, { steer: 1 })
      const off = 0.35
      f.heading = along(f) + off
      Object.assign(f, { edge: 0, slip: 0 })
      const held = f.heading
      press(f, 0.3)
      expect(Math.abs(wrap(f.heading - held)), id).toBeLessThan(0.05)
      press(f, 3.5)
      expect(Math.abs(wrap(f.heading - along(f))), id).toBeLessThan(off / 2)
    }
  })

  it('上是蹲低，沒有加速條，速度只能靠地形', () => {
    const f = rolling()
    press(f, 1.5, { up: true })
    expect(f.tuck).toBeGreaterThan(0.8)
    expect(f.boosting).toBe(false)
    expect(f.boost).toBe(0)
  })

  it('蹲低比站著滑得快', () => {
    const low = rolling(), tall = rolling()
    press(low, 3, { up: true })
    press(tall, 3)
    expect(low.speed).toBeGreaterThan(tall.speed + 0.5)
  })

  it.each(['instant', 'charge'] as const)('%s 跳法都跳得起來，空中按方向鍵可以空翻和轉體，落地不會摔', (jumpMode) => {
    const f = new CarveRide(naeba, start, 'gs', jumpMode)
    while (f.speed < 16 || f.clearance > -8 || f.airborne) f.update(DT, idle)
    f.events = []
    press(f, 0.4, { jump: true })
    if (jumpMode === 'charge') press(f, DT)
    expect(f.airborne).toBe(true)
    const events = [...press(f, 0.3, { steer: 1, up: true }), ...press(f, 0.3, { down: true }), ...press(f, 2.5)]
    expect(f.airborne).toBe(false)
    expect(events.filter((e) => e.type === 'crash')).toEqual([])
    expect(events.flatMap((e) => (e.type === 'trick' ? [e.name] : []))).toEqual(['前空翻＋轉體 45'])
  })

  it('過了終點線放著不管，會自己滑到搭車的地方停好', () => {
    for (const { id } of BOARDS) {
      const f = open(naeba, naeba.starts.find((s) => s.name === '第 4 雙人纜椅')!, id)
      ride(f, 200)
      expect(f.finished).toBe(true)
      press(f, 45)
      expect(f.dock, id).not.toBeNull()
      expect(f.speed, id).toBeLessThan(0.5)
      expect(Math.abs(f.edge) + Math.abs(f.slip) + f.tuck, id).toBeLessThan(0.01)
    }
  })

  it('在平地停下來也走得動，不會卡住', () => {
    const f = rolling()
    f.speed = 0
    press(f, 4)
    expect(f.speed).toBeGreaterThan(2.5)
  })

  it('壓過頭會打滑，乾淨刻滑的比例跟著變低', () => {
    const tidy = rolling('gs', 23), rough = rolling('gs', 23)
    for (let k = 0; k < 6; k++) {
      press(tidy, 0.4, { steer: k % 2 ? 1 : -1 })
      press(tidy, 0.4)
    }
    press(rough, 2.4, { steer: 1 })
    expect(tidy.clean).toBeGreaterThan(0.9)
    expect(rough.clean).toBeLessThan(tidy.clean - 0.2)
    expect(rough.skidded).toBeGreaterThan(0.5)
  })

  it('回到滑道以後雪板是放平的', () => {
    const f = rolling()
    press(f, 1.2, { steer: 1 })
    expect(Math.abs(f.edge)).toBeGreaterThan(0.5)
    f.returnToRun()
    expect([f.edge, f.slip, f.tuck, f.load]).toEqual([0, 0, 0, 0])
  })
})
