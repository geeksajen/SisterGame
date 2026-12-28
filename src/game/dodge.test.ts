import { describe, expect, it } from 'vitest'
import { DT, careful, idle, naeba, open, ride, startNamed } from './dodge-bot'
import type { SimEvent } from './skater'

describe('閃人', () => {
  it('完全不看路就會撞到人', () => {
    let bumps = 0
    for (let seed = 0; seed < 4; seed++) {
      const f = open(startNamed('第 4 快速纜椅'), 'busy', seed)
      const events = ride(f, 200, () => idle)
      bumps += events.filter((e) => e.type === 'crash' && e.kind === 'person').length
      expect(f.finishTime).not.toBeNull()
    }
    expect(bumps).toBeGreaterThan(0)
  })

  /** 把一個站在前方的人放到玩家的正前方，偏右 aside 公尺。 */
  function facing(aside: number) {
    const f = open(startNamed('第 5 快速纜椅'), 'normal', 4)
    for (let t = 0; t < 3; t += DT) f.update(DT, idle)
    const crowd = f.crowd!
    for (const g of crowd.groups) for (const p of g.people) p.gone = true
    const g = crowd.groups.find((g) => g.kind === 'rest' && g.people.length === 1) ?? crowd.groups.find((g) => g.kind === 'rest')!
    const { run } = f, here = naeba.near(f.x, f.z).find((n) => n.run === run)!
    const p = g.people[0], spot = naeba.pointOn(run!, here.along + 45)
    p.x = spot.x + Math.cos(spot.heading) * aside
    p.z = spot.z + Math.sin(spot.heading) * aside
    p.y = naeba.heightAt(p.x, p.z)
    Object.assign(p, { gone: false, way: spot.heading, down: 0, dock: null })
    f.events = []
    const events: SimEvent[] = [], boost = f.boost
    for (let t = 0; t < 7; t += DT) {
      // 沿著滑道正中央滑
      const at = naeba.near(f.x, f.z).find((n) => n.run === run)
      const aim = naeba.pointOn(run!, (at?.along ?? 0) + 14), off = Math.atan2(aim.x - f.x, -(aim.z - f.z)) - f.heading
      f.update(DT, { ...idle, steer: Math.max(-1, Math.min(1, Math.atan2(Math.sin(off), Math.cos(off)) * 4)) })
      events.push(...f.events)
      f.events = []
    }
    return { f, p, events, boost }
  }

  it('撞到人兩個人都會摔倒，之後都會爬起來，損失不多', () => {
    const { f, p, events } = facing(0)
    expect(events.filter((e) => e.type === 'crash')).toMatchObject([{ kind: 'person' }])
    expect(events.some((e) => e.type === 'recover')).toBe(true)
    expect(f.bumps).toBe(1)
    expect(f.passed).toBe(0)
    expect(events.some((e) => e.type === 'pass')).toBe(false)
    expect(p.down).toBe(0)
    expect(p.thrown).toBeNull()
    expect(f.speed).toBeGreaterThan(6)
  })

  it('保持距離繞過去有獎勵，擦身而過沒有', () => {
    const polite = facing(5)
    expect(polite.events.filter((e) => e.type === 'pass')).toMatchObject([{ kind: 'rest', streak: 1 }])
    expect(polite.f.passed).toBe(polite.p.group.people.length)
    expect(polite.f.bumps).toBe(0)
    const close = facing(1.6)
    expect(close.events.filter((e) => e.type === 'pass')).toMatchObject([{ streak: 0 }])
    expect(close.f.passed).toBe(0)
  })

  it('玩家停在路中間時，後面的人會自己繞開', () => {
    const f = open(startNamed('第 3 快速纜椅'), 'busy', 12)
    for (let t = 0; t < 7; t += DT) f.update(DT, idle)
    let closest = Infinity
    for (let t = 0; t < 60; t += DT) {
      f.speed = 0
      f.update(DT, { ...idle, down: true })
      for (const p of f.crowd!.near) closest = Math.min(closest, Math.hypot(p.x - f.x, p.z - f.z))
    }
    expect(f.bumps).toBe(0)
    expect(closest).toBeGreaterThan(1)
  })

  it('過了終點線後，不會被排隊的人擋住或撞倒', () => {
    const f = open(startNamed('第 4 雙人纜椅'), 'busy', 8)
    ride(f, 120, careful)
    const bumps = f.bumps
    let parked = false
    for (let t = 0; t < 25 && !parked; t += DT) {
      f.update(DT, idle)
      parked = !!f.dock && f.speed < 0.6
    }
    expect(parked).toBe(true)
    expect(f.bumps).toBe(bumps)
  })
})
