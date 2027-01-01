import { describe, expect, test } from 'vitest'
import { CarveRide } from './carve-ride'
import { Crowd } from './crowd'
import { FreeRide } from './freeride'
import { bankOf, LANE_WIDE, onProp } from './park'
import { loadResort } from './resorts/local'
import type { Park } from './resort'
import type { SimEvent } from './skater'

const nekoma = loadResort('nekoma'), naeba = loadResort('naeba'), idle = { steer: 0, up: false, down: false, jump: false }
const named = [nekoma, naeba].flatMap((resort) => resort.parks.map((park) => [park.run.key, park, resort] as const))

/** 從 PARK 前面一點出發，放著不管滑到山腳或離開 PARK。 */
function pass(f: FreeRide, park: Park, up = false) {
  const events: SimEvent[] = [], sides: number[] = []
  let last = 0
  for (let i = 0; i < 60 * 200 && !f.finished; i++) {
    f.update(1 / 60, { ...idle, up })
    events.push(...f.events.splice(0))
    if (f.park) {
      last = f.park.along
      if (last > park.from + 50) sides.push(f.park.side * park.flat - (f.park.half - LANE_WIDE))
    } else if (last) break
  }
  return { events, sides, last, kinds: new Set(events.map((e) => e.type)) }
}
function at(f: FreeRide, { run, from }: Park, before: number) {
  const { resort } = f, p = resort.pointOn(run, Math.max(2, from - before))
  Object.assign(f, { x: p.x, z: p.z, heading: p.heading, speed: 8, y: resort.heightAt(p.x, p.z) })
  return f
}
const ride = (park: Park, resort = nekoma) => at(new FreeRide(resort, { ...resort.starts[0], run: park.run, along: 0 }, 'instant'), park, 30)

test('貓魔有 5 條 PARK，苗場有一座雪地公園', () => {
  expect(named.map(([key]) => key)).toEqual(['達托', '魔鬼貓 3', '巴托 1', '深雪貓 1', '祖奈 2', '苗場雪地公園'])
})

describe.each(named)('%s PARK', (_, park, resort) => {
  test('道具都在滑道裡，沒有蓋到平的路，也不在別條雪道上', () => {
    resort.parkOpen = true
    for (const p of park.props) for (const s of [0, p.whole]) {
      const x = p.x + p.sin * s, z = p.z - p.cos * s, where = `${p.kind} ${p.at}`, spot = resort.parkAt(x, z)
      expect(spot, where).not.toBeNull()
      expect(spot!.side * -park.flat + spot!.half - p.half, where).toBeGreaterThan(LANE_WIDE - 1)
      expect(Math.abs(p.side), where).toBeLessThan(resort.widthAt(park.run, p.at))
      expect(resort.near(x, z).some((n) => n.run !== park.run && n.gap < n.width), where).toBe(false)
    }
  })
  test('放著不管留在平的路，不碰道具，也滑得完', () => {
    const { kinds, sides, last } = pass(ride(park, resort), park)
    expect(last).toBeGreaterThan(park.to - 12)
    expect(Math.min(...sides)).toBeGreaterThan(-1)
    for (const k of ['ramp', 'grind', 'crash', 'return'] as const) expect(kinds.has(k), k).toBe(false)
  })
  test.each([false, true])('選了 PARK，不按左右也玩得到道具、不會摔（一直加速：%s）', (up) => {
    const f = ride(park, resort)
    f.toPark = park.run
    const { events, kinds, last } = pass(f, park, up), done = events.find((e) => e.type === 'park')
    expect(last).toBeGreaterThan(park.to - 12)
    expect(kinds.has('crash')).toBe(false)
    expect(done?.type === 'park' && done.count).toBeGreaterThanOrEqual(5)
  })
  test('每個道具用慢、中、快滑過去，跳或不跳都不會摔', () => {
    for (const p of park.run.key === '達托' ? [] : park.props) for (const v of [10, 16, 22]) for (const jump of [false, true]) {
      const f = ride(park, resort), back = 7, aside = p.kind === 'wall' ? 1.5 : 0
      Object.assign(f, { x: p.x - p.sin * back + p.cos * aside, z: p.z + p.cos * back + p.sin * aside, heading: p.heading, speed: v, playing: true })
      f.y = resort.heightAt(f.x, f.z)
      let crashed = false
      for (let i = 0; i < 240 && !(!f.airborne && onProp(p, f.x, f.z).s > p.whole + 6); i++) {
        const { s } = onProp(p, f.x, f.z)
        f.update(1 / 60, { ...idle, jump: jump && s > p.long - 3 && s < p.long - 0.3 })
        crashed ||= f.events.splice(0).some((e) => e.type === 'crash')
      }
      expect(crashed, `${p.kind} ${p.at} ${v} ${jump}`).toBe(false)
    }
  })
  test('選起點時挑得到，從纜車站放著不管會自己過去', () => {
    const { start, way } = resort.wayInto(resort.special(park.run.ja)!)!, f = new FreeRide(resort, start, 'instant')
    f.standAt(way)
    f.leave()
    f.toPark = park.run
    const { events, kinds } = pass(f, park)
    expect(events.some((e) => e.type === 'park')).toBe(true)
    expect(kinds.has('crash')).toBe(false)
  })
  test('競速時是平的', () => {
    const f = at(new CarveRide(resort, { ...resort.starts[0], run: park.run, along: 0 }, 'gs', 'instant'), park, 30), { kinds } = pass(f, park)
    for (const p of park.props) expect(resort.heightAt(p.x + p.sin * 5, p.z - p.cos * 5)).toBe(resort.bareHeight(p.x + p.sin * 5, p.z - p.cos * 5))
    expect(kinds.has('ramp') || kinds.has('grind')).toBe(false)
  })
})

test('彎道雪牆不用按就會左右換過去，都滑得到，外側比內側高', () => {
  const park = nekoma.parks.find((p) => p.props.some(bankOf))!, banks = park.props.filter(bankOf), f = ride(park)
  f.toPark = park.run
  const { events } = pass(f, park), done = events.find((e) => e.type === 'park')
  expect(done?.type === 'park' && done.count).toBeGreaterThanOrEqual(banks.length)
  for (const p of banks) {
    const high = (u: number) => { const x = p.x + p.sin * 14 + p.cos * u, z = p.z - p.cos * 14 + p.sin * u; return nekoma.heightAt(x, z) - nekoma.bareHeight(x, z) }
    expect(high(bankOf(p) * 2.5)).toBeGreaterThan(high(bankOf(p) * -2.5) + 1)
  }
})
test('PARK 裡不放人，其他雪道還是有人', () => {
  const crowd = new Crowd(nekoma, 'busy', 7)
  expect(crowd.groups.length).toBeGreaterThan(5)
  expect(crowd.groups.some((g) => nekoma.parks.some((p) => p.run === g.home))).toBe(false)
})
