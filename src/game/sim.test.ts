import { describe, expect, it } from 'vitest'
import { CHUNK, Course, LOG_HEIGHT } from './course'
import { Sim } from './sim'
import type { Input, JumpMode, SimEvent } from './skater'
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

/** 起跳後離地的最高點與滯空時間。 */
function measureJump(sim: Sim, hold: number) {
  let top = 0, air = 0
  run(sim, 2.4, (s) => {
    top = Math.max(top, s.y - groundHeight(s.x, s.z))
    if (s.airborne) air += DT
    return { ...idle, jump: s.time > 0.3 && s.time < 0.3 + hold }
  })
  return { top, air }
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

  it('在空中轉幾度都能落地，轉愈多分數愈高，亂按也不會摔', () => {
    const jumpThen = (keys: Partial<Input>, from: number, to: number) => {
      const sim = new Sim(1)
      let up = -1
      const events = run(sim, 2.6, (s) => {
        if (s.airborne && up < 0) up = s.time
        const now = s.airborne && s.time - up > from && s.time - up < to
        return { ...idle, jump: s.time > 0.2 && s.time < 0.9 && up < 0, ...(now ? keys : {}) }
      })
      return { points: events.reduce((n, e) => n + (e.type === 'trick' ? e.points : 0), 0), crashed: events.some((e) => e.type === 'crash'), sim }
    }
    const still = jumpThen({}, 0, 0), tap = jumpThen({ steer: 1 }, 0.05, 0.12), flip = jumpThen({ down: true }, 0.05, 0.5), hold = jumpThen({ steer: 1 }, 0.05, 9)
    expect([still, tap, flip, hold].map((j) => j.crashed)).toEqual([false, false, false, false])
    expect(still.points).toBe(0)
    expect(tap.points).toBeGreaterThan(0)
    expect(hold.points).toBeGreaterThan(tap.points)
    expect(flip.points).toBeGreaterThan(hold.points)
  })

  it('斜著落地會往旁邊滑出去，但不會倒回山上', () => {
    const land = (steer: number) => {
      const sim = new Sim(1)
      let up = -1, most = 0
      run(sim, 2.6, (s) => {
        if (s.airborne && up < 0) up = s.time
        most = Math.max(most, Math.abs(s.heading))
        return { ...idle, jump: s.time > 0.2 && s.time < 0.9 && up < 0, steer: s.airborne && s.time - up > 0.05 ? steer : 0 }
      })
      expect(Math.abs(sim.slant)).toBeLessThan(0.1)
      expect(most).toBeLessThan(1.2)
      return sim
    }
    const straight = land(0), right = land(1)
    expect(right.x).toBeGreaterThan(straight.x + 0.5)
    expect(right.distance).toBeGreaterThan(20)
  })

  it('轉彎有輕重：輕點一下轉得淺，按著愈壓愈深', () => {
    const turn = (hold: number) => {
      const sim = new Sim(1)
      let most = 0
      run(sim, 1.5, (s) => { most = Math.max(most, s.heading); return { ...idle, steer: s.time < hold ? 1 : 0 } })
      return most
    }
    expect(turn(0.15)).toBeLessThan(turn(1) * 0.45)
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

describe('立即跳', () => {
  const instant = (seed = 1) => new Sim(seed, 'instant')

  it('按下的那一刻就離地，不用等放開', () => {
    const sim = instant()
    run(sim, 0.3, () => idle)
    sim.update(DT, { ...idle, jump: true })
    expect(sim.airborne).toBe(true)
  })

  it('輕按就能穩穩越過橫木，按住跳更高，一直按著不會連跳', () => {
    const tap = measureJump(instant(), 0.03), hold = measureJump(instant(), 0.4)
    expect(tap.top).toBeGreaterThan(LOG_HEIGHT + 0.4)
    expect(hold.top).toBeGreaterThan(tap.top + 0.8)
    const sim = instant()
    const events = run(sim, 2.4, (s) => ({ ...idle, jump: s.time > 0.3 }))
    expect(events.filter((e) => e.type === 'jump')).toHaveLength(1)
  })

  /** 先跳一次，在第二次落地前 early 秒輕按。 */
  const tapBeforeLanding = (early: number) => {
    const landing = (() => {
      const s = instant()
      run(s, 0.3, () => idle)
      s.update(DT, { ...idle, jump: true })
      while (s.airborne) s.update(DT, idle)
      return s.time
    })()
    const sim = instant()
    run(sim, 0.3, () => idle)
    sim.update(DT, { ...idle, jump: true })
    const events = run(sim, 1.1, (s) => ({ ...idle, jump: s.time >= landing - early && s.time < landing - early + 0.04 }))
    return events.filter((e) => e.type === 'jump').length
  }
  it('落地前一點點按下會在落地時補跳，太早按則不會', () => {
    expect(tapBeforeLanding(0.1)).toBe(2)
    expect(tapBeforeLanding(0.4)).toBe(1)
  })

  const airborneWith = (before: Partial<Input>, during: (t: number) => Partial<Input>) => {
    const sim = instant()
    run(sim, 0.3, () => ({ ...idle, ...before }))
    const start = sim.time
    sim.update(DT, { ...idle, ...before, jump: true })
    const x = sim.x
    const events: SimEvent[] = []
    let spin = 0
    while (sim.airborne) {
      sim.update(DT, { ...idle, jump: true, ...during(sim.time - start) })
      spin = Math.max(spin, Math.abs(sim.spin), Math.abs(sim.flip))
    }
    events.push(...sim.events)
    return { spin, moved: sim.x - x, types: events.map((e) => e.type) }
  }
  it('起跳前就按著左右，在空中會往那邊移動，不會做特技', () => {
    const still = airborneWith({}, () => ({})), carried = airborneWith({ steer: 1 }, () => ({ steer: 1 }))
    expect(carried.moved).toBeGreaterThan(still.moved + 0.4)
    expect(carried.types).not.toContain('trick')
  })
  it('空中重新按住才做特技，起跳前就按著的方向鍵不會', () => {
    expect(airborneWith({}, (t) => ({ steer: t > 0.1 ? 1 : 0 })).types).toContain('trick')
    expect(airborneWith({}, (t) => ({ down: t > 0.1 && t < 0.8 })).types).toContain('trick')
    expect(airborneWith({ up: true }, () => ({ up: true })).spin).toBe(0)
  })

  /** 對準某座跳台滑過去，回傳衝出後的最高離地高度。 */
  const overRamp = (mode: JumpMode, jumpAt: (toLip: number, s: Sim) => boolean) => {
    const sim = new Sim(5, mode)
    const ramp = sim.course.chunk(1).ramps[0]
    sim.x = ramp.x
    sim.z = ramp.z + 6
    const lip = ramp.z - ramp.length
    let top = 0
    const events = run(sim, 2, (s) => {
      if (s.z < lip) top = Math.max(top, s.y - groundHeight(s.x, s.z))
      return { ...idle, jump: jumpAt(s.z - lip, s) }
    })
    return { top, ramps: events.filter((e) => e.type === 'ramp').length }
  }
  it('在跳台上或剛衝出去時按下，都會跳得更高', () => {
    const plain = overRamp('instant', () => false).top
    expect(overRamp('instant', (d) => d < 3 && d > 1).top).toBeGreaterThan(plain + 1)
    expect(overRamp('instant', (d) => d < -0.4 && d > -1.4).top).toBeGreaterThan(plain + 1)
  })
  it('在跳台前起跳會落在台面上，再從末端衝出去', () => {
    for (const mode of ['instant', 'charge'] as const) expect(overRamp(mode, (d) => d < 9 && d > 8).ramps, mode).toBe(1)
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

  it.each(['instant', 'charge'] as const)('沿安全路線滑能存活兩分鐘、經過四種場景，並持續送達（%s）', (mode) => {
    for (const seed of SEEDS) {
      const sim = new Sim(seed, mode)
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

  it.each(['instant', 'charge'] as const)('任何操作組合都不會產生 NaN 或掉到地底（%s）', (mode) => {
    for (const seed of SEEDS) {
      const sim = new Sim(seed, mode)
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
