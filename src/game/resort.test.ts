import { describe, expect, it } from 'vitest'
import { FreeRide } from './freeride'
import type { Start } from './resort'
import { loadNaeba } from './resorts'
import type { Input, SimEvent } from './skater'
import { createRandom } from './terrain'

const naeba = loadNaeba()
const idle: Input = { steer: 0, up: false, down: false, jump: false }
const DT = 1 / 60
const startNamed = (name: string) => naeba.starts.find((s) => s.name === name)!

function ride(start: Start, limit: number, drive: (f: FreeRide) => Input = () => idle) {
  const f = new FreeRide(naeba, start, 'instant')
  const events: SimEvent[] = []
  while (f.finishTime === null && f.time < limit) {
    f.update(DT, drive(f))
    events.push(...f.events)
    f.events = []
  }
  return { f, events }
}

describe('苗場的資料', () => {
  it('海拔和真實的苗場相符', () => {
    const top = startNamed('筍山雙人纜椅')
    // 筍山山頂約 1789 公尺，山腳的飯店約 900 公尺
    expect(top.height).toBeGreaterThan(1770)
    expect(top.height).toBeLessThan(1800)
    for (const [x, z] of naeba.finish.slice(1, -1)) {
      const altitude = naeba.base + naeba.heightAt(x, z)
      expect(altitude).toBeGreaterThan(870)
      expect(altitude).toBeLessThan(930)
    }
  })

  it('雪面連續，沒有突然的斷層', () => {
    for (const run of naeba.runs) {
      for (let s = 0; s < run.length; s += 7) {
        const p = naeba.pointOn(run, s)
        expect(Math.abs(naeba.heightAt(p.x + 0.5, p.z) - naeba.heightAt(p.x, p.z))).toBeLessThan(0.8)
      }
    }
  })

  it('滑道上沒有樹、柱子或房子', () => {
    for (const run of naeba.runs) {
      for (let s = 0; s < run.length; s += 5) {
        const p = naeba.pointOn(run, s)
        for (const side of [-0.7, 0, 0.7]) {
          const x = p.x + Math.cos(p.heading) * side * run.width, z = p.z + Math.sin(p.heading) * side * run.width
          expect(naeba.postAt(x, z, 0.35), `${run.name} ${s}`).toBeNull()
          expect(naeba.buildingAt(x, z), `${run.name} ${s}`).toBeNull()
        }
      }
    }
    for (let i = -230; i < 230; i++) {
      for (let j = -190; j < 190; j += 3) {
        const t = naeba.treeAt(i, j)
        if (t) expect(naeba.clearance(t.x, t.z)).toBeGreaterThan(1.5)
      }
    }
  })

  it('每條有名稱的滑道都通得到山下', () => {
    for (const run of naeba.runs) if (run.name) expect(run.through, run.name).toBeGreaterThan(run.length * 0.4)
  })
})

describe('自由滑', () => {
  it('從每個起點放手滑，都會順著滑道到山腳，不會撞到東西', () => {
    for (const start of naeba.starts) {
      const { f, events } = ride(start, 300)
      expect(f.finishTime, start.name).not.toBeNull()
      expect(events.filter((e) => e.type === 'crash' || e.type === 'return'), start.name).toEqual([])
      expect(f.visited.length, start.name).toBeGreaterThan(0)
    }
  })

  it('加速真的比較快，煞車真的會慢下來', () => {
    const start = startNamed('大斜面雙人纜椅')
    const after = (input: Partial<Input>) => {
      const f = new FreeRide(naeba, start, 'instant')
      for (let t = 0; t < 4; t += DT) f.update(DT, idle)
      for (let t = 0; t < 1.2; t += DT) f.update(DT, { ...idle, ...input })
      return f.speed
    }
    expect(after({ up: true })).toBeGreaterThan(after({}) + 4)
    expect(after({ down: true })).toBeLessThan(after({}) * 0.6)
  })

  it('往右按會往右轉，一直按住是斜滑而不是原地打轉，放開後回到滑道方向', () => {
    const f = new FreeRide(naeba, startNamed('第 3 快速纜椅'), 'instant')
    for (let t = 0; t < 2; t += DT) f.update(DT, idle)
    const before = f.heading
    for (let t = 0; t < 0.35; t += DT) f.update(DT, { ...idle, steer: 1 })
    expect(f.heading - before).toBeGreaterThan(0.3)
    for (let t = 0; t < 0.9; t += DT) f.update(DT, { ...idle, steer: 1 })
    expect(f.heading - before).toBeLessThan(2)
    for (let t = 0; t < 2.5; t += DT) f.update(DT, idle)
    const { run } = f
    expect(run).not.toBeNull()
    expect(f.clearance).toBeLessThanOrEqual(6)
  })

  it('路口往另一條滑道轉，就會跟著那條滑道走', () => {
    // 王子第 2 纜車同時接大斜面（紅）和之字滑道（黑）
    const start = startNamed('王子第 2 纜車')
    const zigzag = start.choices.find((r) => r.name === '之字滑道')!
    const { f } = ride(start, 300, (s) => {
      const here = naeba.near(s.x, s.z).find((n) => n.run === zigzag)
      if (s.time > 9 || s.run === zigzag || !here) return idle
      const p = naeba.pointOn(zigzag, here.along + 25)
      const off = Math.atan2(p.x - s.x, -(p.z - s.z)) - s.heading
      return { ...idle, steer: Math.sign(Math.atan2(Math.sin(off), Math.cos(off))) }
    })
    expect(f.visited.map((r) => r.name)).toContain('之字滑道')
    expect(f.finishTime).not.toBeNull()
  })

  it('滑進樹林會變慢，撞到樹會摔倒再爬起來', () => {
    const f = new FreeRide(naeba, startNamed('筍山雙人纜椅'), 'instant')
    const events: SimEvent[] = []
    for (let t = 0; t < 25; t += DT) {
      f.update(DT, { ...idle, steer: t < 12 ? 1 : 0 })
      events.push(...f.events)
      f.events = []
    }
    expect(events.some((e) => e.type === 'crash' && e.kind === 'tree')).toBe(true)
    expect(events.some((e) => e.type === 'recover')).toBe(true)
  })

  it('按 R 會回到最後滑過的滑道上', () => {
    const f = new FreeRide(naeba, startNamed('第 5 快速纜椅'), 'instant')
    for (let t = 0; t < 4; t += DT) f.update(DT, idle)
    for (let t = 0; t < 6; t += DT) f.update(DT, { ...idle, steer: -1 })
    f.returnToRun()
    f.update(DT, idle)
    expect(f.clearance).toBeLessThan(0)
    expect(f.events.some((e) => e.type === 'return')).toBe(true)
    expect(f.crash).toBe(0)
  })

  it('滑出雪場會被帶回滑道，不會掉出地圖', () => {
    const f = new FreeRide(naeba, startNamed('火打第 1 雙人纜椅'), 'instant')
    f.x = 0
    f.z = -naeba.halfZ + 5
    f.update(DT, idle)
    expect(f.events.some((e) => e.type === 'return' && e.lost)).toBe(true)
    expect(naeba.clearance(f.x, f.z)).toBeLessThan(0)
  })

  it('兩種跳法都跳得起來，轉體一圈能站穩', () => {
    for (const mode of ['instant', 'charge'] as const) {
      const f = new FreeRide(naeba, startNamed('大斜面雙人纜椅'), mode)
      const events: SimEvent[] = []
      let top = 0
      for (let t = 0; t < 8; t += DT) {
        f.update(DT, { ...idle, jump: t > 4 && t < 4.5, steer: f.airborne && f.airTime < 0.62 && t > 4 ? 1 : 0 })
        if (f.airborne) top = Math.max(top, f.y - naeba.heightAt(f.x, f.z))
        events.push(...f.events)
        f.events = []
      }
      expect(events.some((e) => e.type === 'jump'), mode).toBe(true)
      expect(top, mode).toBeGreaterThan(1.2)
    }
  })

  it('亂按也不會產生 NaN、掉到地底或跑出地圖', () => {
    for (const seed of [1, 2, 3, 4]) {
      const rnd = createRandom(seed)
      const f = new FreeRide(naeba, naeba.starts[seed * 2], seed % 2 ? 'instant' : 'charge')
      let input = idle
      for (let i = 0; i < 60 * 70; i++) {
        if (i % 14 === 0) input = { steer: Math.floor(rnd() * 3) - 1, up: rnd() < 0.4, down: rnd() < 0.2, jump: rnd() < 0.3 }
        f.update(DT, input)
        f.events = []
        if (!Number.isFinite(f.x + f.y + f.z + f.speed + f.heading) || f.y < naeba.heightAt(f.x, f.z) - 0.01 || naeba.outside(f.x, f.z) > 0) {
          throw new Error(`種子 ${seed} 第 ${i} 步壞掉：${f.x} ${f.y} ${f.z} ${f.speed}`)
        }
      }
    }
  })
})
