import { describe, expect, test } from 'vitest'
import { CarveRide } from './carve-ride'
import { Crowd } from './crowd'
import { FreeRide } from './freeride'
import { LANE_WIDE, onProp, spotOf, type Prop } from './park'
import { loadResort } from './resorts/local'
import type { Input, JumpMode, SimEvent, Stance } from './skater'

const nekoma = loadResort('nekoma'), park = nekoma.parks[0], idle: Input = { steer: 0, up: false, down: false, jump: false }
const start = { ...nekoma.starts[0], run: park.run, along: 0 }

/** 對準一個道具滑過去。hold 看現在在道具的哪裡，決定要按什麼。 */
function hit(prop: Prop, speed: number, hold: (s: number, f: FreeRide) => Partial<Input> = () => ({}), mode: JumpMode = 'instant', aside = 0, stance: Stance | null = null) {
  const f = new FreeRide(nekoma, start, mode), events: SimEvent[] = [], back = 7
  Object.assign(f, { x: prop.x - prop.sin * back + prop.cos * aside, z: prop.z + prop.cos * back + prop.sin * aside, heading: prop.heading, speed })
  f.y = nekoma.heightAt(f.x, f.z)
  f.playing = true
  f.stance = stance
  let air = 0, high = 0, far = 0, rode = 0
  for (let i = 0, was = false, from = 0; i < 60 * 4; i++) {
    f.update(1 / 60, { ...idle, ...hold(onProp(prop, f.x, f.z).s, f) })
    if (f.airborne && !was) from = f.travelled
    if (f.airborne) {
      air = Math.max(air, f.airTime)
      high = Math.max(high, f.y - nekoma.bareHeight(f.x, f.z))
      far = Math.max(far, f.travelled - from)
    }
    if (f.grind?.prop === prop) rode += 1 / 60
    was = f.airborne
    events.push(...f.events.splice(0))
    if (!f.airborne && onProp(prop, f.x, f.z).s > prop.whole + 6) break
  }
  return { f, events, air, high, far, rode, crashed: events.some((e) => e.type === 'crash') }
}
const lipped = park.props.filter((p) => ['small', 'medium', 'big'].includes(p.kind)), decks = park.props.filter((p) => p.deck)

/** 沿著整條雪道放著不管，記下在 PARK 裡離中線多遠。 */
function pass(f: FreeRide) {
  const sides: number[] = [], events: SimEvent[] = []
  for (let i = 0; i < 60 * 200 && !f.finished; i++) {
    f.update(1 / 60, idle)
    if (f.park && f.park.along > 105) sides.push(f.park.side)
    events.push(...f.events.splice(0))
  }
  return { sides, events, kinds: new Set(events.map((e) => e.type)) }
}
/** 雪牆只能從旁邊擦過去，所以靠滑道中間一點 */
const aside = (p: Prop) => p.kind === 'wall' ? 1.5 : 0
const speeds = [10, 16, 22]

describe('達托 PARK 的道具', () => {
  test('都在滑道裡，而且沒有蓋到左邊留平的路', () => {
    expect(park.props.length).toBeGreaterThan(20)
    for (const p of park.props) {
      const { along, side } = nekoma.parkAt(p.x, p.z)!, half = nekoma.widthAt(park.run, along)
      expect(side - p.half, `${p.kind} ${p.at}`).toBeGreaterThan(-half + LANE_WIDE - 0.01)
      expect(side - p.half).toBeLessThan(half)
    }
  })
  test.each([['instant', null], ['charge', null], ['instant', 'regular']] as const)('每一個用慢、中、快滑過去都不會摔（%s、%s）', (mode, stance) => {
    // 平常的滑法每一個都試；另外兩種每樣道具試一個
    const some = mode === 'instant' && !stance ? park.props : park.props.filter((p, i, all) => all.findIndex((q) => q.kind === p.kind) === i)
    for (const p of some) for (const v of speeds) for (const jump of [false, true]) {
      const { crashed } = hit(p, v, (s) => ({ jump: jump && s > p.long - 3 && s < p.long - 0.3 }), mode, aside(p), stance)
      expect(crashed, `${p.kind} ${p.at} ${v} ${jump}`).toBe(false)
    }
  })
  test('跳台不用按就會飛，在邊緣起跳飛得更高', () => {
    for (const p of lipped) {
      const roll = hit(p, 16), pop = hit(p, 16, (s) => ({ jump: s > p.long - 3 && s < p.long + 1 }))
      expect(roll.air, `${p.kind} ${p.at}`).toBeGreaterThan(0.45)
      expect(pop.high).toBeGreaterThan(roll.high + 0.3)
    }
  })
  test('愈大的跳台飛得愈久', () => {
    const [small, medium, big] = ['small', 'medium', 'big'].map((k) => hit(lipped.find((p) => p.kind === k)!, 16).air)
    expect(medium).toBeGreaterThan(small)
    expect(big).toBeGreaterThan(medium)
  })
  test('箱子和鐵桿直接滑上去，會在上面滑一段', () => {
    for (const p of decks) for (const v of speeds) {
      const { rode, events } = hit(p, v)
      expect(rode, `${p.kind} ${p.at} ${v}`).toBeGreaterThan(0.3)
      expect(events.some((e) => e.type === 'grind')).toBe(true)
    }
  })
  test('滑過波浪不會一直彈起來', () => {
    for (const p of park.props.filter((x) => x.kind === 'wave')) for (const v of speeds) {
      expect(hit(p, v).events.filter((e) => e.type === 'land').length, `${p.at} ${v}`).toBeLessThan(5)
    }
  })
})

describe('整條滑下去', () => {
  test('放著不管走左邊平的路，不碰任何道具，滑得到山腳', () => {
    const f = new FreeRide(nekoma, start, 'instant'), { sides, kinds } = pass(f)
    expect(f.finished).toBe(true)
    expect(Math.max(...sides)).toBeLessThan(-nekoma.widthAt(park.run, 200) + LANE_WIDE)
    for (const k of ['ramp', 'grind', 'crash', 'return'] as const) expect(kinds.has(k), k).toBe(false)
  })
  test('從最近的起點挑 PARK：放著不管也會自己過去，玩到道具再到山腳', () => {
    const { start: from, way } = nekoma.wayInto(nekoma.special('ダット')!)!
    const f = new FreeRide(nekoma, from, 'instant')
    f.standAt(way)
    f.leave()
    f.toPark = park.run
    const { events, kinds } = pass(f)
    expect(f.finished).toBe(true)
    expect(kinds.has('ramp') && kinds.has('grind')).toBe(true)
    expect(kinds.has('crash')).toBe(false)
    expect(events.find((e) => e.type === 'park')).toMatchObject({ name: '達托 PARK' })
  })
  test('競速借這條雪道比賽時是平的，和以前一樣', () => {
    const f = new CarveRide(nekoma, start, 'gs', 'instant'), { kinds } = pass(f), { x, z } = spotOf(lipped[0], lipped[0].long - 0.5, 0)
    expect(f.finished).toBe(true)
    expect(kinds.has('ramp') || kinds.has('grind')).toBe(false)
    expect(nekoma.heightAt(x, z)).toBe(nekoma.bareHeight(x, z))
    // 回到自由滑，道具就回來了
    new FreeRide(nekoma, start, 'instant')
    expect(nekoma.heightAt(x, z)).toBeGreaterThan(nekoma.bareHeight(x, z) + 0.3)
  })
  test('PARK 裡不放人', () => {
    const crowd = new Crowd(nekoma, 'busy', 7)
    expect(crowd.groups.length).toBeGreaterThan(0)
    expect(crowd.groups.some((g) => g.home === park.run)).toBe(false)
  })
})
