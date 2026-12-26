import { describe, expect, it } from 'vitest'
import { COUNTDOWN, Race, RACE_DISTANCE } from './race'
import type { Sim } from './sim'
import type { Input, SimEvent } from './skater'
import { groundHeight } from './terrain'

const idle: Input = { steer: 0, up: false, down: false, jump: false }
const DT = 1 / 60
const SEEDS = [1, 2, 3, 42, 777, 2026]

/** 沿安全路線滑，不加速。 */
function follow(sim: Sim): Input {
  return { ...idle, steer: Math.max(-1, Math.min(1, Math.atan2(sim.course.lane(sim.z - 9) - sim.x, 9) / 0.6)) }
}
type Drive = (s: Sim, t: number) => Input

function play(race: Race, drives: [Drive, Drive], seconds = 240) {
  const events: [SimEvent[], SimEvent[]] = [[], []]
  let time = 0
  for (; time < seconds && !race.over; time += DT) {
    race.update(DT, race.sims.map((s, i) => drives[i](s, time)))
    race.sims.forEach((s, i) => { events[i].push(...s.events); s.events = [] })
  }
  return { events, time }
}
const count = (events: SimEvent[], type: SimEvent['type']) => events.filter((e) => e.type === type).length
const after = (race: Race) => { race.countdown = 0; return race }

describe('兩人比賽', () => {
  it('倒數結束前誰都不能動', () => {
    const race = new Race(1, 'instant')
    play(race, [() => ({ ...idle, up: true }), () => idle], COUNTDOWN - 0.1)
    expect(race.sims.every((s) => s.z === 0)).toBe(true)
    play(race, [follow, follow], 1)
    race.sims.forEach((s) => expect(s.distance).toBeGreaterThan(5))
  })

  it('兩人的賽道相同，吃掉金幣不影響對方', () => {
    const { sims: [a, b] } = new Race(9, 'instant')
    expect(a.course.chunk(7)).toEqual(b.course.chunk(7))
    a.course.chunk(7).coins.forEach((c) => { c.taken = true })
    expect(b.course.chunk(7).coins.every((c) => !c.taken)).toBe(true)
  })

  it('比較快的人先到終點獲勝，另一位也能滑完', () => {
    for (const seed of SEEDS) {
      const race = new Race(seed, 'instant')
      const { events } = play(race, [follow, (s) => ({ ...follow(s), up: true })])
      expect(race.over, `種子 ${seed}`).toBe(true)
      expect(race.winner, `種子 ${seed}`).toBe(1)
      expect(count(events[1], 'finish')).toBe(1)
      // 抵達後沿路線停下，不會卡進地面
      const w = race.sims[1]
      expect(w.distance).toBeGreaterThan(RACE_DISTANCE)
      expect(w.distance).toBeLessThan(RACE_DISTANCE + 60)
      expect(w.y).toBeCloseTo(groundHeight(w.x, w.z), 5)
      expect(Math.hypot(w.x - race.sims[0].x, w.z - race.sims[0].z), '兩人停下時不會疊在一起').toBeGreaterThan(2.5)
    }
  })

  it('一場大約一分鐘到兩分鐘', () => {
    for (const seed of SEEDS) {
      const race = new Race(seed, 'instant')
      play(race, [follow, follow])
      const time = Math.min(...race.sims.map((s) => s.finishTime ?? Infinity))
      expect(time).toBeGreaterThan(60)
      expect(time).toBeLessThan(120)
    }
  })

  it('完全同時抵達算平手', () => {
    const race = new Race(1, 'instant', 60)
    race.sims[1].x = race.sims[0].x
    play(race, [() => idle, () => idle])
    expect(race.winner).toBe(null)
    expect(race.sims[0].finishTime).not.toBe(null)
  })

  it('被雪崩追上只會停一下，之後還能繼續滑', () => {
    const race = after(new Race(3, 'instant'))
    const stopped: Drive = (s, t) => (t < 14 ? { ...idle, down: true } : follow(s))
    const { events } = play(race, [stopped, follow], 14)
    expect(count(events[0], 'caught')).toBeGreaterThan(0)
    expect(count(events[1], 'caught')).toBe(0)
    const before = race.sims[0].distance
    play(race, [follow, follow], 8)
    expect(race.sims[0].distance).toBeGreaterThan(before + 60)
    expect(race.sims[0].gap).toBeGreaterThan(20)
  })

  it('被埋一次大約損失 3 秒', () => {
    const lost = SEEDS.map((seed) => {
      const a = after(new Race(seed, 'instant')), b = after(new Race(seed, 'instant'))
      for (const r of [a, b]) play(r, [follow, follow], 6)
      a.sims[0].bury()
      for (const r of [a, b]) play(r, [follow, follow], 6)
      return (b.sims[0].distance - a.sims[0].distance) / b.sims[0].speed
    })
    lost.forEach((s) => { expect(s).toBeGreaterThan(2); expect(s).toBeLessThan(4) })
  })

  it('雪崩跟著落後的人，不會追到領先的人', () => {
    const race = after(new Race(5, 'instant'))
    race.sims[1].z = -400
    race.sims[1].x = race.sims[1].course.lane(-400)
    play(race, [follow, follow], 5)
    expect(race.sims[0].gap).toBeLessThan(100)
    expect(race.sims[1].gap).toBeGreaterThan(300)
  })

  it('落後的人滑得比較快，拉近後補償消失', () => {
    const race = after(new Race(5, 'instant'))
    race.sims[1].z = -150
    race.sims[1].x = race.sims[1].course.lane(-150)
    play(race, [follow, follow], DT)
    expect(race.sims.map((s) => s.catchUp)).toEqual([1, 0])
    race.sims[0].z = -148
    play(race, [follow, follow], DT)
    expect(race.sims.map((s) => s.catchUp)).toEqual([0, 0])
  })

  it('任何操作組合都能正常比完，不會產生 NaN', () => {
    for (const seed of SEEDS) {
      let n = seed
      const next = () => (n = (n * 16807) % 2147483647) / 2147483647
      const held = [idle, idle]
      const random = (i: number): Drive => (s) => {
        expect(Number.isFinite(s.x + s.y + s.z + s.speed + s.heading + s.gap)).toBe(true)
        if (next() < 0.06) held[i] = { steer: Math.round(next() * 2 - 1), up: next() < 0.6, down: next() < 0.15, jump: next() < 0.4 }
        return held[i]
      }
      const race = new Race(seed, 'instant')
      play(race, [random(0), random(1)], 600)
      expect(race.over, `種子 ${seed}`).toBe(true)
    }
  })
})
