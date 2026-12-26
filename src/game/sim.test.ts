import { describe, expect, it } from 'vitest'
import { CHUNK, Course } from './course'
import { Sim, type Input, type SimEvent } from './sim'
import { groundHeight } from './terrain'

const idle: Input = { steer: 0, up: false, down: false, jump: false }
const DT = 1 / 60

/** 簡單的自動駕駛：瞄準前方的安全路線，遇到橫木就跳。 */
function autopilot(sim: Sim): Input {
  const ahead = sim.z - 9
  const steer = Math.max(-1, Math.min(1, Math.atan2(sim.course.lane(ahead) - sim.x, 9) / 0.6))
  const i = Math.floor(sim.distance / CHUNK)
  const log = [i, i + 1].flatMap((n) => sim.course.chunk(n).obstacles).find((o) => o.kind === 'log' && sim.z > o.z && sim.z - o.z < 18)
  return { steer: sim.airborne ? steer * 0.45 : steer, up: false, down: false, jump: !!log && sim.z - log.z > 6 }
}

function run(sim: Sim, seconds: number, drive: (s: Sim) => Input) {
  const events: SimEvent[] = []
  for (let t = 0; t < seconds && !sim.over; t += DT) {
    sim.update(DT, drive(sim))
    events.push(...sim.events)
    sim.events = []
  }
  return events
}

const SEEDS = [1, 2, 3, 42, 777, 2026, 9001, 123456]

describe('賽道生成', () => {
  it('同一個種子產生同一條賽道', () => {
    expect(new Course(5).chunk(12)).toEqual(new Course(5).chunk(12))
    expect(new Course(5).chunk(12)).not.toEqual(new Course(6).chunk(12))
  })

  it('安全路線上沒有樹、石頭、冰柱或小屋', () => {
    for (const seed of SEEDS) {
      const course = new Course(seed)
      for (let i = 0; i < 150; i++) {
        for (const o of course.chunk(i).obstacles) {
          if (o.kind === 'log') continue
          expect(Math.abs(o.x - course.lane(o.z)) - o.radius, `${o.kind} 種子 ${seed} 區塊 ${i}`).toBeGreaterThan(1.2)
        }
      }
    }
  })
})

describe('操作', () => {
  it('左右鍵往對應方向移動', () => {
    const left = new Sim(1), right = new Sim(1)
    run(left, 1, () => ({ ...idle, steer: -1 }))
    run(right, 1, () => ({ ...idle, steer: 1 }))
    expect(left.x).toBeLessThan(right.x - 5)
  })

  it('蓄力越久跳越高，而且會落回地面', () => {
    const peak = (hold: number) => {
      const sim = new Sim(1)
      let top = 0
      run(sim, 2.4, (s) => {
        top = Math.max(top, s.y - groundHeight(s.x, s.z))
        return { ...idle, jump: s.time > 0.3 && s.time < 0.3 + hold }
      })
      expect(sim.airborne).toBe(false)
      return top
    }
    const low = peak(0.05), high = peak(0.6)
    expect(low).toBeGreaterThan(0.8)
    expect(high).toBeGreaterThan(low + 1)
  })

  it('在空中轉滿一圈會得分，轉到一半落地會摔', () => {
    const jumpThen = (spinFor: number) => {
      const sim = new Sim(1)
      let up = -1
      return run(sim, 2.6, (s) => {
        if (s.airborne && up < 0) up = s.time
        const spinning = s.airborne && s.time - up < spinFor
        return { ...idle, jump: s.time > 0.2 && s.time < 0.9 && up < 0, steer: spinning ? 1 : 0 }
      }).map((e) => e.type)
    }
    expect(jumpThen(0.68)).toContain('trick')
    expect(jumpThen(0.05)).not.toContain('crash')
    expect(jumpThen(9)).toSatisfy((e: string[]) => e.includes('trick') || e.includes('crash'))
  })

  it('撞到樹石後停在障礙物上坡側，之後能繼續滑過去', () => {
    const sim = new Sim(4)
    const target = [2, 3, 4, 5].flatMap((i) => sim.course.chunk(i).obstacles).find((o) => (o.kind === 'tree' || o.kind === 'rock') && Math.abs(o.x - sim.course.lane(o.z)) < 8)!
    sim.z = target.z + 4
    sim.x = target.x
    sim.avalanche = sim.distance - 80
    const events = run(sim, 1.1, () => idle)
    expect(events.map((e) => e.type)).toContain('crash')
    expect(sim.z - target.z).toBeGreaterThan(target.radius + 0.8)
    run(sim, 2.5, () => idle)
    expect(sim.z).toBeLessThan(target.z)
  })

  it('加速比較快，煞車比較慢', () => {
    const at = (input: Partial<Input>) => {
      const sim = new Sim(1)
      run(sim, 1.2, () => ({ ...idle, ...input }))
      return sim.speed
    }
    expect(at({ up: true })).toBeGreaterThan(at({}) + 2)
    expect(at({ down: true })).toBeLessThan(at({}) - 1)
  })
})

describe('平衡', () => {
  it('完全不操作會被雪崩追上', () => {
    for (const seed of SEEDS) {
      const sim = new Sim(seed)
      run(sim, 180, () => idle)
      expect(sim.over, `種子 ${seed} 滑了 ${sim.distance.toFixed(0)}m`).toBe(true)
    }
  })

  it('沿安全路線滑能存活兩分鐘、經過四種場景，並持續送達', () => {
    for (const seed of SEEDS) {
      const sim = new Sim(seed)
      const events = run(sim, 125, autopilot)
      const count = (t: SimEvent['type']) => events.filter((e) => e.type === t).length
      expect(sim.over, `種子 ${seed} 在 ${sim.distance.toFixed(0)}m 被追上，摔 ${count('crash')} 次`).toBe(false)
      expect(sim.distance).toBeGreaterThan(2100)
      expect(sim.deliveries).toBeGreaterThan(5)
      expect(count('ramp')).toBeGreaterThan(5)
      expect(sim.coins).toBeGreaterThan(50)
    }
  })

  it('單次摔倒不會立刻出局，連續摔倒會', () => {
    const sim = new Sim(3)
    run(sim, 10, autopilot)
    const crash = () => { sim.invulnerable = 0; (sim as unknown as { doCrash(k: string): void }).doCrash('tree') }
    crash()
    run(sim, 4, autopilot)
    expect(sim.over).toBe(false)
    for (let i = 0; i < 4 && !sim.over; i++) { crash(); run(sim, 2, autopilot) }
    expect(sim.over).toBe(true)
  })

  it('任何操作組合都不會產生 NaN 或掉到地底', () => {
    for (const seed of SEEDS) {
      const sim = new Sim(seed)
      let n = seed
      const next = () => (n = (n * 16807) % 2147483647) / 2147483647
      let input = idle
      run(sim, 40, (s) => {
        expect(Number.isFinite(s.x + s.y + s.z + s.speed + s.heading)).toBe(true)
        expect(s.y).toBeGreaterThan(groundHeight(s.x, s.z) - 0.01)
        if (next() < 0.06) input = { steer: Math.round(next() * 2 - 1), up: next() < 0.4, down: next() < 0.3, jump: next() < 0.4 }
        return input
      })
    }
  })
})
