import { describe, expect, it } from 'vitest'
import type { BoardId } from './carve'
import { CarveRide } from './carve-ride'
import { idle } from './carve-bot'
import { Crowd } from './crowd'
import { FreeRide } from './freeride'
import { LANE, laneNear, MOGUL, mogulAt, pointOf, ROW, sideOf, WEAVE, weaveAt } from './moguls'
import { loadResort } from './resorts/local'
import type { Input, JumpMode, SimEvent } from './skater'

const FIELDS = (['naeba', 'kiroro'] as const).flatMap((id) => loadResort(id).moguls.map((field, i) => ({ id, name: field.run.name, i })))
const DT = 1 / 60

const HANDS = [null, 'sl', 'gs', 'dh', 'all'] as (BoardId | null)[]

describe.each(FIELDS)('$name 的饅頭道', ({ id, i }) => {
  const resort = loadResort(id), field = resort.moguls[i], { run } = field, rows = field.length / ROW, edge = field.flat > 0 ? field.right : field.left
  // 朝里 2-B 從 2-A 岔出去，沒有起點直接到，所以站在滑道上出發
  const start = resort.starts.find((s) => s.choices.includes(run)) ?? resort.starts[0], way = { run, along: id === 'kiroro' && i === 0 ? 90 : 0, heading: field.heading }

  /** 從起點滑到終點；press 決定在雪包裡怎麼按。 */
  function ride(press: (f: FreeRide, t: number) => Partial<Input>, { board = null, mode = 'instant' }: { board?: BoardId | null; mode?: JumpMode } = {}) {
    const f = board ? new CarveRide(resort, start, board, mode) : new FreeRide(resort, start, mode)
    f.standAt(way)
    f.leave()
    const events: SimEvent[] = []
    let inside = 0, top = 0, fastest = 0
    while (f.finishTime === null && f.time < 200) {
      const spot = resort.mogulsAt(f.x, f.z)
      if (spot) {
        inside += DT
        if (spot.s > 40) fastest = Math.max(fastest, f.speed)
        top = Math.max(top, mogulAt(spot))
      }
      f.update(DT, { ...idle, ...(spot ? press(f, inside) : {}) })
      events.push(...f.events)
      f.events = []
    }
    const count = (type: SimEvent['type']) => events.filter((e) => e.type === type).length
    return { f, inside, top, fastest, count, best: events.find((e) => e.type === 'moguls')?.best }
  }
  /** 每隔 beat 秒換一邊。 */
  const sway = (beat: number) => (_: FreeRide, t: number) => ({ steer: Math.floor(t / beat) % 2 ? 1 : -1 })

  describe('雪包', () => {
    it('鋪在最陡的那段，長度和坡度跟真實的差不多', () => {
      const top = pointOf(field, 0, 0), foot = pointOf(field, field.length, 0)
      const drop = resort.slopeHeight(top.x, top.z) - resort.slopeHeight(foot.x, foot.z)
      if (id === 'naeba') expect(Math.abs(field.length - 222)).toBeLessThan(13)
      expect((Math.atan(drop / field.length) * 180) / Math.PI).toBeGreaterThan(23)
    })
    it('整片都在滑道上，旁邊留著一條平的', () => {
      for (let s = 0; s <= field.length; s += 10) {
        for (const u of [field.left, field.right, edge + field.flat * 5]) expect(resort.offRun(pointOf(field, s, u).x, pointOf(field, s, u).z)).toBeLessThan(0)
        for (let w = 0; w < 5; w++) {
          const { x, z } = pointOf(field, s, edge + field.flat * w)
          expect(resort.heightAt(x, z)).toBeCloseTo(resort.slopeHeight(x, z), 5)
        }
      }
    })
    it('邊緣慢慢變平，沒有突然的高低差', () => {
      for (let s = -2; s < field.length + 2; s += 0.5) for (let u = field.left - 1; u < field.right + 1; u += 0.5) {
        const a = pointOf(field, s, u), b = pointOf(field, s + 0.1, u), c = pointOf(field, s, u + 0.1), y = resort.heightAt(a.x, a.z)
        expect(Math.abs(resort.heightAt(b.x, b.z) - y)).toBeLessThan(0.14)
        expect(Math.abs(resort.heightAt(c.x, c.z) - y)).toBeLessThan(0.14)
      }
    })
    it('順著路繞，一直在溝裡；轉彎時雪包正好在內側', () => {
      for (const u of [field.left, 0, field.right]) {
        const lane = laneNear(field, u)
        for (let s = 10; s < field.length - 10; s += 0.5) expect(mogulAt({ field, s, u: weaveAt(lane, s) })).toBeLessThan(MOGUL * 0.35)
        for (let row = 3; row < rows - 3; row++) {
          const s = (row + 0.5) * ROW, side = sideOf(row, lane)
          expect(mogulAt({ field, s, u: weaveAt(lane, s) + side * (LANE / 2 + WEAVE) })).toBeGreaterThan(MOGUL * 0.95)
        }
      }
    })
    it('饅頭道上沒有別人', () => {
      for (const seed of [1, 2, 3]) expect(new Crowd(resort, 'busy', seed).groups.some((g) => g.home === run)).toBe(false)
    })
  })

  describe.each(HANDS)('滑饅頭道（%s）', (board) => {
    const loose = ride(() => ({}), { board }), good = ride(sway(0.65), { board }), rush = ride(() => ({ up: true }), { board })
    it('放開方向鍵會自己慢慢繞下去，不會彈起來', () => {
      expect(loose.f.finishTime).not.toBeNull()
      expect(loose.count('crash') + loose.count('jolt') + loose.count('return')).toBe(0)
      expect(loose.top).toBeLessThan(MOGUL * 0.4)
      expect(loose.fastest).toBeLessThan(8)
      expect(loose.count('moguls')).toBe(1)
    })
    it('跟上節奏最快，還會一直連下去', () => {
      expect(good.best).toBeGreaterThan(rows * 0.45)
      expect(good.count('crash')).toBe(0)
      expect(good.inside).toBeLessThan(rush.inside * 0.9)
      expect(good.inside).toBeLessThan(loose.inside * 0.75)
    })
    it('直直衝會一直被彈起來，但不會摔', () => {
      expect(rush.count('jolt')).toBeGreaterThan(rows * 0.23)
      expect(rush.best).toBe(0)
      for (const mode of ['instant', 'charge'] as const) expect(ride(() => ({ up: true, steer: 0 }), { board, mode }).count('crash')).toBe(0)
    })
    it('快一點、慢一點換邊都跟得上', () => {
      for (const beat of [0.45, 0.9]) for (const mode of ['instant', 'charge'] as const) {
        const r = ride(sway(beat), { board, mode })
        expect(r.best).toBeGreaterThan(rows * 0.27)
        expect(r.count('crash')).toBe(0)
      }
    })
    it('按住一邊就滑得出去，到旁邊放開會順著平的那條滑到底', () => {
      const f = board ? new CarveRide(resort, start, board, 'instant') : new FreeRide(resort, start, 'instant')
      f.standAt(way)
      f.leave()
      let out = false, back = 0
      while (f.finishTime === null && f.time < 200) {
        const spot = resort.mogulsAt(f.x, f.z)
        if (spot && out) back++
        f.update(DT, { ...idle, steer: spot && spot.s > 12 && !out ? field.flat : 0 })
        out ||= !!spot && !resort.mogulsAt(f.x, f.z)
      }
      expect(out).toBe(true)
      expect(back).toBe(0)
      expect(f.finishTime).not.toBeNull()
    })
  })
})
