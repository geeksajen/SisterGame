import { describe, expect, it } from 'vitest'
import { BOARDS, type BoardId } from './carve'
import { ALARM, CarveRide } from './carve-ride'
import { DT, idle } from './gate-bot'
import { GateRide } from './gate-ride'
import { EVENTS, layTrack } from './gates'
import { loadResort } from './resorts/local'
import type { Input } from './skater'

const track = layTrack(loadResort('naeba'), EVENTS[0])

/** 出發一秒後，讓它用這個時速（公里）直直滑。 */
function rolling(board: BoardId, kmh: number) {
  const ride = new GateRide(track, board, 'instant')
  ride.go()
  while (ride.time < 1) ride.update(DT, idle)
  ride.speed = kmh / 3.6
  return ride
}
/** 照 drive 滑幾秒，摔倒就停；回傳有沒有因為打滑摔倒，以及從開始催到摔倒隔了幾秒。 */
function hold(ride: CarveRide, seconds: number, drive: (t: number) => Partial<Input>) {
  let warned = 0
  for (let t = 0; t < seconds; t += DT) {
    ride.update(DT, { ...idle, ...drive(t) })
    if (ride.wobble > ALARM) warned += DT
    if (ride.crash > 0) return { fell: ride.fell === 'slip', warned }
  }
  return { fell: false, warned }
}

describe('打滑太久會摔倒', () => {
  it.each(BOARDS.filter((b) => b.id !== 'dh'))('$name：高速一直按住會摔，摔之前至少有半秒的預兆', ({ id }) => {
    const { fell, warned } = hold(rolling(id, 75), 6, () => ({ steer: 1 }))
    expect(fell).toBe(true)
    expect(warned).toBeGreaterThan(0.5)
  })

  it('滑降板抓得很牢，要更快才會摔', () => {
    expect(hold(rolling('dh', 75), 6, () => ({ steer: 1 })).fell).toBe(false)
    expect(hold(rolling('dh', 120), 6, () => ({ steer: 1 })).fell).toBe(true)
  })

  it.each(BOARDS)('$name：看到預兆後過 0.25 秒才放開，還是站得回來', ({ id }) => {
    const ride = rolling(id, 90)
    let since = 0
    const { fell } = hold(ride, 5, () => {
      if (ride.wobble > ALARM || since) since += DT
      return { steer: since > 0.25 ? 0 : 1 }
    })
    expect(fell).toBe(false)
    expect(ride.wobble).toBe(0)
  })

  it('慢慢滑時怎麼打滑都不會摔', () => {
    for (const { id } of BOARDS) expect(hold(rolling(id, 38), 1.2, () => ({ steer: 1 })), id).toEqual({ fell: false, warned: 0 })
  })

  it('按著煞車橫過來不會摔', () => {
    for (const { id } of BOARDS) expect(hold(rolling(id, 100), 4, () => ({ steer: 1, down: true })).fell, id).toBe(false)
  })

  it('摔倒會記一次，順著原本的方向滑出去，爬起來接著滑完', () => {
    const ride = rolling('gs', 80)
    hold(ride, 6, () => ({ steer: 1 }))
    expect([ride.falls, ride.wobble]).toEqual([1, 0])
    expect(ride.speed).toBeGreaterThan(3)
    expect(ride.events.filter((e) => e.type === 'crash')).toEqual([{ type: 'crash', kind: 'slip' }])
    while (!ride.finished && ride.time < 120) ride.update(DT, idle)
    expect(ride.finished).toBe(true)
    expect(ride.falls).toBe(1)
  })

  it('電腦快或慢，都在差不多的時候摔', () => {
    const times = [30, 144].map((fps) => {
      const ride = rolling('gs', 80), from = ride.time
      while (ride.crash <= 0 && ride.time < 10) ride.update(1 / fps, { ...idle, steer: 1 })
      return ride.time - from
    })
    expect(Math.abs(times[0] - times[1])).toBeLessThan(0.06)
  })
})

it('雪場自由滑的競速操控不會因為打滑摔倒', () => {
  const { resort } = track, start = resort.starts.find((s) => s.id === track.start.id) ?? resort.starts[0]
  const ride = new CarveRide(resort, start, 'gs', 'instant')
  ride.speed = 25
  expect(hold(ride, 3, () => ({ steer: 1 }))).toEqual({ fell: false, warned: 0 })
})
