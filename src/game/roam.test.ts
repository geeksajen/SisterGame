import { describe, expect, it } from 'vitest'
import { CarveRide } from './carve-ride'
import { FreeRide } from './freeride'
import type { Run } from './resort'
import { loadResort } from './resorts/local'
import type { Input } from './skater'

/** 自己滑出滑道去探索：放開左右不會被拉回去。 */
const place = loadResort('nekoma'), DT = 1 / 60, idle: Input = { steer: 0, up: false, down: false, jump: false }
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

/** 滑道旁邊是密林的地方，side 是樹林在哪一邊。 */
const edges: { run: Run; along: number; side: 1 | -1 }[] = []
for (const run of place.runs) for (let along = 150; along < run.length - 300; along += 350) for (const side of [-1, 1] as const) {
  const p = place.pointOn(run, along), out = side * (place.widthAt(run, along) + 14), x = p.x + Math.cos(p.heading) * out, z = p.z + Math.sin(p.heading) * out
  if (place.forestAt(x, z) > 0.6 && place.clearance(x, z) > 8 && !place.groveAt(x, z)) edges.push({ run, along, side })
}

/** 站在滑道邊緣裡面 inside 公尺，往外斜 out 弧度。 */
function stand({ run, along, side }: (typeof edges)[number], inside: number, out: number, ride = new FreeRide(place, { ...place.starts[0], run, along }, 'instant')) {
  const p = place.pointOn(run, along), off = side * (place.widthAt(run, along) - inside)
  Object.assign(ride, { x: p.x + Math.cos(p.heading) * off, z: p.z + Math.sin(p.heading) * off, heading: p.heading + side * out, speed: 12 })
  ride.y = place.heightAt(ride.x, ride.z)
  return ride
}
/** 按著往外滑，一進樹林就放開。 */
function leave(edge: (typeof edges)[number], ride?: FreeRide) {
  const f = stand(edge, 4, 0.5, ride), ahead = place.pointOn(edge.run, edge.along).heading
  for (let t = 0; t < 4 && f.clearance < 5; t += DT) f.update(DT, { ...idle, steer: edge.side * (Math.abs(wrap(f.heading - ahead)) < 0.9 ? 1 : 0.11) })
  return f
}

describe('自己滑出滑道去探索', () => {
  it('放開左右不會被拉回滑道，方向大致不變，也不會卡住或一直撞樹', () => {
    let out = 0, back = 0, turned = 0, crashes = 0, stuck = 0
    for (const edge of edges) {
      const f = leave(edge)
      if (f.clearance < 5) continue
      out++
      const { heading } = f
      let returned = false
      for (let n = 0; n < 15 / DT; n++) {
        f.update(DT, idle)
        if (n === 120) turned += Math.abs(wrap(f.heading - heading))
        returned ||= n < 5 / DT && f.clearance <= 0
        crashes += f.events.filter((e) => e.type === 'crash').length
        f.events = []
        if (f.hint !== 'stuck') continue
        stuck++
        break
      }
      if (returned) back++
    }
    expect(out).toBeGreaterThan(30)
    // 彎道外側的樹林，直直滑也會再碰到滑道
    expect(back / out).toBeLessThan(0.2)
    expect(turned / out).toBeLessThan(0.5)
    expect(crashes / out).toBeLessThan(1)
    expect(stuck / out).toBeLessThan(0.1)
  })

  it('不是自己要出去的，還是會帶回滑道', () => {
    for (const edge of edges.filter((_, i) => i % 4 === 0)) {
      const f = stand(edge, -1, 0.15)
      for (let n = 0; n < 6 / DT && f.clearance > -1; n++) {
        f.update(DT, idle)
        expect(f.roaming).toBe(false)
      }
      // 隔壁就是官方樹林區的，會順著林間小路滑
      if (f.grove) continue
      expect(f.clearance).toBeLessThan(0)
    }
  })

  it('滑回滑道上就恢復順著滑道', () => {
    let tried = 0
    for (const edge of edges.filter((_, i) => i % 4 === 0)) {
      const f = leave(edge)
      if (!f.roaming) continue
      tried++
      Object.assign(f, stand(edge, 2, 0, f))
      f.update(DT, idle)
      expect(f.roaming).toBe(false)
      expect(f.run).not.toBeNull()
    }
    expect(tried).toBeGreaterThan(5)
  })

  it('教學和競速不算探索，一樣會帶回滑道', () => {
    const edge = edges[0], { run, along } = edge, start = { ...place.starts[0], run, along }
    const pupil = new FreeRide(place, start, 'instant')
    pupil.roams = false
    for (const f of [pupil, new CarveRide(place, start, 'gs', 'instant')]) expect(leave(edge, f).roaming).toBe(false)
  })
})
