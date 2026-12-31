import { describe, expect, it } from 'vitest'
import { BOARDS } from './carve'
import { DT, idle } from './gate-bot'
import { GateRide } from './gate-ride'
import { EVENTS, GATE_WIDTH, layTrack, MISS_PENALTY, type Line } from './gates'
import { loadResort } from './resorts/local'
import type { Input, JumpMode, SimEvent } from './skater'
import { createRandom } from './terrain'

const track = layTrack(loadResort('naeba'), EVENTS[0]), { gates, finish, resort } = track
const JUMPS: JumpMode[] = ['instant', 'charge']

/** 倒數完、剛要出發。 */
function ready(jumpMode: JumpMode = 'instant', board = BOARDS[1].id) {
  const ride = new GateRide(track, board, jumpMode)
  ride.go()
  while (ride.countdown > 0) ride.update(DT, idle)
  ride.events = []
  return ride
}
/** 放到一條橫線前 2 公尺，正對著它；aside 是偏右幾公尺。 */
function face(ride: GateRide, { x, z, heading }: Line, aside: number, speed: number) {
  ride.x = x - Math.sin(heading) * 2 + Math.cos(heading) * aside
  ride.z = z + Math.cos(heading) * 2 + Math.sin(heading) * aside
  ride.y = resort.heightAt(ride.x, ride.z)
  ride.heading = heading
  ride.speed = speed
}
function run(ride: GateRide, seconds: number, drive: (ride: GateRide) => Partial<Input> = () => idle, until: (ride: GateRide) => boolean = () => false) {
  const events: SimEvent[] = []
  for (let t = 0; t < seconds && !until(ride); t += DT) {
    ride.update(DT, { ...idle, ...drive(ride) })
    events.push(...ride.events)
    ride.events = []
  }
  return events
}
const atFinish = (ride: GateRide) => ride.finished

describe('出發', () => {
  it('第一次數 3 秒，重來只數一半，都是三拍', () => {
    for (const [quick, seconds] of [[false, 3], [true, 1.5]] as const) {
      const ride = new GateRide(track, 'gs', 'instant'), heard: number[] = []
      ride.go(quick)
      let t = 0
      for (; ride.countdown > 0; t += DT) ride.update(DT, idle)
      for (const e of ride.events) if (e.type === 'count') heard.push(e.left)
      expect(t).toBeCloseTo(seconds, 1)
      expect(heard).toEqual([3, 2, 1, 0])
      expect(ride.time).toBeLessThan(DT)
    }
  })
  it('選雪板時不會動，也可以換；倒數完才出發、才開始計時', () => {
    const ride = new GateRide(track, 'sl', 'instant'), { x, z } = ride
    run(ride, 1, () => ({ steer: 1, up: true, jump: true }))
    ride.equip('dh')
    expect(ride.board.id).toBe('dh')
    ride.go()
    const keys = () => ({ steer: 1, up: true, jump: true }), waiting = run(ride, 2.9, keys)
    expect([ride.x, ride.z, ride.time, ride.racing]).toEqual([x, z, 0, false])
    const events = [...waiting, ...run(ride, 0.2, keys)]
    expect(events.map((e) => e.type === 'count' && e.left)).toEqual([3, 2, 1, 0])
    expect([ride.racing, ride.airborne]).toEqual([true, false])
    run(ride, 0.9)
    expect(ride.time).toBeCloseTo(1, 1)
    expect(ride.speed).toBeGreaterThan(5)
  })
})

describe('過門', () => {
  it('從兩支旗中間過就算過，從旁邊繞過去要加時間', () => {
    for (const [aside, missed] of [[0, 0], [GATE_WIDTH / 2, 0], [GATE_WIDTH / 2 + 1, 1], [-GATE_WIDTH, 1]] as const) {
      const ride = ready()
      face(ride, gates[0], aside, 12)
      const events = run(ride, 0.4)
      expect(events.find((e) => e.type === 'gate'), `偏 ${aside} 公尺`).toMatchObject({ index: 0, missed: !!missed })
      expect([ride.next, ride.missed]).toEqual([1, missed])
      expect(ride.total).toBeCloseTo(ride.time + missed * MISS_PENALTY, 9)
      expect(ride.splits).toHaveLength(1)
    }
  })

  it('漏掉一門就換下一門，不用回頭，漏幾門加幾次時間', () => {
    const ride = ready()
    for (const [i, aside] of [GATE_WIDTH, GATE_WIDTH, 0].entries()) {
      face(ride, gates[i], aside, 12)
      run(ride, 0.4)
    }
    expect([ride.next, ride.missed]).toEqual([3, 2])
    expect(ride.total).toBeCloseTo(ride.time + 2 * MISS_PENALTY, 9)
  })

  it('一路放手會直直滑到底，不會滑出去；漏掉的門讓它比認真過門慢很多', () => {
    for (const { id } of BOARDS) {
      const ride = ready('instant', id)
      let out = 0
      const events = run(ride, 90, (r) => { out = Math.max(out, r.clearance); return idle }, atFinish)
      expect(ride.finished, id).toBe(true)
      expect(out, id).toBeLessThan(8)
      expect(events.filter((e) => e.type === 'crash' || e.type === 'return'), id).toEqual([])
      expect(ride.missed, id).toBeGreaterThan(10)
      // 剛開始玩的人認真過門，用最慢的板大約 86 秒（gate-rides.test.ts 的新手）
      expect(ride.total, id).toBeGreaterThan(92)
      expect(ride.splits, id).toHaveLength(gates.length + 1)
      expect(ride.splits, id).toEqual([...ride.splits].sort((a, b) => a - b))
      expect(ride.splits.at(-1), id).toBe(ride.total)
    }
  })

  it('電腦快或慢，成績都一樣', () => {
    const times = [30, 144].map((fps) => {
      const ride = ready()
      while (!ride.finished) ride.update(1 / fps, idle)
      return ride.finishTime!
    })
    expect(Math.abs(times[0] - times[1])).toBeLessThan(0.05)
  })
})

describe('過終點', () => {
  it('不管多快都會自己停下來，不再聽按鍵，成績也不會再變', () => {
    const random = createRandom(7)
    for (const jumpMode of JUMPS) {
      for (const speed of [6, 14, 25, 38]) {
        const ride = ready(jumpMode)
        ride.next = gates.length
        face(ride, finish, 0, speed)
        run(ride, 1, () => ({ jump: true }), atFinish)
        const { total, heading } = ride
        run(ride, 2.6, () => ({ steer: 1, up: true, jump: random() < 0.5 }))
        expect(ride.speed, `${speed}`).toBe(0)
        expect(ride.airborne, `${speed}`).toBe(false)
        expect(Math.abs(ride.slip), `${speed}`).toBeGreaterThan(0.8)
        expect(ride.heading, `${speed}`).toBeCloseTo(heading, 6)
        expect(ride.total, `${speed}`).toBe(total)
      }
    }
  })
})

describe.each(JUMPS)('跳法 %s', (jumpMode) => {
  it('起跳前就按著的方向鍵不會變成特技，也不會摔倒', () => {
    for (const keys of [{ steer: 1 }, { up: true }, { steer: -1, down: true }]) {
      const ride = ready(jumpMode)
      run(ride, 1.5)
      let most = 0
      const watch = (jump: boolean) => (r: GateRide) => { most = Math.max(most, Math.abs(r.spin), Math.abs(r.flip)); return { ...keys, jump } }
      const events = [...run(ride, 0.4, watch(true)), ...run(ride, 1.5, watch(false))]
      expect(events.filter((e) => e.type === 'jump'), JSON.stringify(keys)).toHaveLength(1)
      expect(events.some((e) => e.type === 'land'), JSON.stringify(keys)).toBe(true)
      expect(events.some((e) => e.type === 'crash' || e.type === 'trick'), JSON.stringify(keys)).toBe(false)
      // 正在轉彎時起跳，身體會順著多轉一點點
      expect(most, JSON.stringify(keys)).toBeLessThan(0.2)
    }
  })

  it('自己跳起來再按才做空中動作，和雪場一樣；斜著落地會慢一點', () => {
    const land = (keys: Partial<Input>) => {
      const ride = ready(jumpMode)
      run(ride, 1.5)
      const events = [...run(ride, 0.4, () => ({ jump: true })), ...run(ride, 0.7, (r) => (r.airborne ? keys : {})), ...run(ride, 1.2)]
      return { ride, names: events.flatMap((e) => (e.type === 'trick' ? [e.name] : e.type === 'crash' ? ['摔'] : [])) }
    }
    const plain = land({}), turned = land({ steer: 1 })
    expect(plain.names).toEqual([])
    expect(turned.names).toHaveLength(1)
    expect(turned.names[0]).toMatch(/^轉體 (45|90)$/)
    expect(turned.ride.speed).toBeLessThan(plain.ride.speed)
  })

  it('亂按也不會壞掉，撞到東西會爬起來接著滑', () => {
    for (const seed of [1, 2, 3]) {
      const random = createRandom(seed), ride = ready(jumpMode, BOARDS[seed % 3].id)
      let keys = idle, left = 0
      const events = run(ride, 60, (r) => {
        for (const k of ['x', 'y', 'z', 'speed', 'heading', 'slip', 'edge', 'tuck', 'load', 'bite', 'scrub'] as const) if (!Number.isFinite(r[k])) throw new Error(`${k} 變成 ${r[k]}`)
        left -= DT
        if (left <= 0) {
          left = 0.05 + random() * 0.7
          keys = { steer: Math.floor(random() * 3) - 1, up: random() < 0.4, down: random() < 0.15, jump: random() < 0.3 }
        }
        return keys
      }, atFinish)
      const count = (type: SimEvent['type']) => events.filter((e) => e.type === type).length
      // 一直亂跳亂轉會離開旗門，但是不會停在原地
      expect(ride.travelled, `種子 ${seed}`).toBeGreaterThan(200)
      expect(count('crash') - count('recover'), `種子 ${seed}`).toBeLessThanOrEqual(1)
      expect(resort.outside(ride.x, ride.z), `種子 ${seed}`).toBeLessThan(0)
    }
  })
})

it('撞到樹爬起來以後，面向賽道前方接著滑', () => {
  const ride = ready()
  face(ride, gates[4], 0, 14)
  run(ride, 0.5)
  // 讓它假裝剛撞到樹，並且面向完全相反的方向
  ride.crash = 0.05
  ride.heading += Math.PI
  run(ride, 0.2)
  expect(ride.crash).toBe(0)
  const ahead = gates[6], toward = Math.atan2(ahead.x - ride.x, -(ahead.z - ride.z))
  expect(Math.cos(ride.heading - toward)).toBeGreaterThan(0.7)
  run(ride, 60, () => idle, atFinish)
  expect(ride.finished).toBe(true)
})
