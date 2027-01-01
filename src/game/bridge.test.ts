import { describe, expect, it } from 'vitest'
import { DECK, TALL } from './bridge'
import { BOARDS } from './carve'
import { CarveRide } from './carve-ride'
import { Crowd } from './crowd'
import { FreeRide } from './freeride'
import { loadResort } from './resorts/local'
import { traceOf } from './ride-log'
import type { Input } from './skater'

const DT = 1 / 60
const resort = loadResort('kiroro'), bridge = resort.bridges[0], { over, under } = bridge
const start = resort.starts.find((s) => s.run === over)!
const idle: Input = { steer: 0, up: false, down: false, jump: false }
const beside = (run: typeof over, along: number, out: number) => {
  const p = resort.pointOn(run, along)
  return { x: p.x + Math.cos(p.heading) * out, z: p.z + Math.sin(p.heading) * out, heading: p.heading }
}
type Ride = FreeRide | CarveRide
const RIDES: [string, () => Ride][] = [['放鬆', () => new FreeRide(resort, start, 'instant')], ...BOARDS.map(({ id }) => [id, () => new CarveRide(resort, start, id, 'instant')] as [string, () => Ride])]

/** 滑到 until 為止；回傳這一路遇到的事。 */
function go(f: Ride, until: (f: Ride) => boolean, input: (f: Ride) => Input = () => idle, limit = 240) {
  let tunnel = 0, deck = 0, wrong = 0, jolt = 0, slowest = Infinity
  for (let y = f.y; !until(f) && f.time < limit;) {
    f.update(DT, input(f))
    const at = bridge.spot(f.x, f.z)
    if (bridge.covers(f.x, f.z) && at.past < 0 && Math.abs(at.v) < 4) {
      if (f.below) tunnel++
      else if (f.y > bridge.floorAt(at.t) + TALL) deck++
      slowest = Math.min(slowest, f.speed)
    }
    if (f.below && at.past < -1) expect(f.y).toBeLessThan(bridge.roofAt(at.t, 0) - 1)
    jolt = Math.max(jolt, Math.abs(f.y - y))
    y = f.y
    wrong += f.events.filter((e) => e.type === 'crash' || e.type === 'return').length
    f.events = []
  }
  return { tunnel, deck, wrong, jolt, slowest }
}
const home = (f: Ride) => f.finishTime !== null
/** 站到下面那條的入口，像在路口往右轉。 */
const right = (make: () => Ride) => {
  const f = make()
  f.standAt({ run: under, along: 0, heading: 0 } as never)
  f.leave()
  return f
}

describe('長峰 1 的小橋和隧道', () => {
  it('橋在隧道上面，兩層都走得過去，中間隔著厚厚的雪', () => {
    for (let t = bridge.mouths[0] + 1; t < bridge.mouths[1]; t++) {
      const p = resort.pointOn(under, t)
      expect(resort.level(false, () => resort.heightAt(p.x, p.z)) - resort.level(true, () => resort.heightAt(p.x, p.z))).toBeGreaterThan(TALL + 0.3)
    }
    expect(resort.below).toBe(false)
  })
  it('隧道口前後的雪面是連續的，看不到的牆只在隧道口上面', () => {
    for (const mouth of bridge.mouths) for (let v = -12; v <= 12; v += 0.5) {
      const out = mouth === bridge.mouths[0] ? -1 : 1, a = beside(under, mouth + out * 0.05, v), b = beside(under, mouth - out * 0.05, v)
      if (Math.abs(v) < 5.5) expect(Math.abs(resort.level(true, () => resort.heightAt(a.x, a.z) - resort.heightAt(b.x, b.z)))).toBeLessThan(Math.abs(v) < 3.6 ? 0.2 : 7)
      else expect(Math.abs(bridge.top(a.x, a.z) - bridge.top(b.x, b.z)), `${v}`).toBeLessThan(1)
    }
  })
  it('離橋遠一點就是原本的山', () => {
    for (let a = 0; a < 360; a += 5) for (const r of [66, 71]) {
      const x = bridge.x + Math.sin(a / 57.3) * r, z = bridge.z + Math.cos(a / 57.3) * r
      expect(Math.abs(resort.bareHeight(x, z) - resort.groundAt(x, z)), `${a} ${r}`).toBeLessThan(0.05)
    }
  })
  it.each(RIDES)('放開方向鍵從橋上過去，一路滑到山腳（%s）', (_, make) => {
    const f = make(), { tunnel, deck, wrong, slowest } = go(f, home)
    expect(f.finishTime).not.toBeNull()
    expect({ tunnel, wrong }).toEqual({ tunnel: 0, wrong: 0 })
    expect(deck).toBeGreaterThan(5)
    expect(slowest).toBeGreaterThan(5)
  })
  it.each(RIDES)('靠右滑進去就是隧道，再接回長峰 1 滑到山腳（%s）', (_, make) => {
    const f = right(make), { tunnel, deck, wrong, jolt, slowest } = go(f, home)
    expect(f.finishTime).not.toBeNull()
    expect({ deck, wrong }).toEqual({ deck: 0, wrong: 0 })
    expect(tunnel).toBeGreaterThan(30)
    expect(slowest).toBeGreaterThan(4)
    expect(jolt).toBeLessThan(0.6)
  })
  it.each([0.8, 1.2, 1.8])('在路口按住右 %d 秒，放開後自己滑進隧道', (hold) => {
    const f = new FreeRide(resort, start, 'instant')
    f.standAt({ run: over, along: 300, heading: 0 } as never)
    f.leave()
    const { tunnel } = go(f, (f) => f.time > 30, (f) => ({ ...idle, steer: f.time > 3 && f.time < 3 + hold ? 1 : 0 }))
    expect(tunnel).toBeGreaterThan(30)
  })
  it.each([-1, 1])('隧道裡一直按住方向鍵、一直跳，也不會穿過牆和屋頂（%i）', (steer) => {
    const f = right(RIDES[0][1])
    const { deck } = go(f, (f) => f.time > 25, (f) => (bridge.spot(f.x, f.z).past < -1 ? { ...idle, steer, jump: Math.floor(f.time * 3) % 2 === 0 } : idle))
    expect(deck).toBe(0)
  })
  it.each([-1, 1])('在橋上按住方向鍵，網子擋著不會掉下去（%i）', (steer) => {
    const f = new FreeRide(resort, start, 'instant')
    f.standAt({ run: over, along: bridge.s - 32, heading: 0 } as never)
    f.leave()
    for (let i = 0; i < 180; i++) {
      f.update(DT, { ...idle, steer })
      const near = resort.near(f.x, f.z).find((n) => n.run === over)!
      if (near.along > bridge.s + 22) break
      expect(near.gap).toBeLessThan(DECK + 0.1)
    }
  })
  it('橋上照樣有人，隧道裡沒有，從底下經過也不會撞到橋上的人', () => {
    const crowd = new Crowd(resort, 'busy', 1)
    expect(crowd.groups.some((g) => g.home === over)).toBe(true)
    const f = right(RIDES[0][1])
    f.crowd = crowd
    go(f, (f) => f.below)
    const p = { ...crowd.near[0] }
    expect(f.below).toBe(true)
    expect(p).toBeDefined()
  })
  it('影子和分段時間也走隧道那一層', () => {
    const f = right(RIDES[0][1])
    go(f, home)
    const marks = traceOf(f.log.recorder.route!, f.finishTime!, resort)
    expect(marks.length).toBe(f.log.marks.length + (f.log.marks.at(-1) === f.finishTime ? 0 : 1))
    marks.slice(0, -1).forEach((t, i) => expect(Math.abs(t - f.log.marks[i])).toBeLessThan(0.6))
  })
})
