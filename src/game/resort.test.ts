import { describe, expect, it } from 'vitest'
import { FreeRide } from './freeride'
import type { Start } from './resort'
import { loadResort } from './resorts/local'
import { MARK_DROP } from './ride-log'
import type { Input, SimEvent } from './skater'
import { createRandom } from './terrain'

const naeba = loadResort('naeba')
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
    for (const [x, z] of naeba.finishes[0].slice(1, -1)) {
      const altitude = naeba.base + naeba.heightAt(x, z)
      expect(altitude).toBeGreaterThan(870)
      expect(altitude).toBeLessThan(930)
    }
  })
})

describe('自由滑', () => {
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
    // 剛按下去轉得淺，按愈久壓得愈深
    expect(f.heading - before).toBeGreaterThan(0.2)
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

  it('滑進樹林會變慢，撞到樹會頓一下再滑開', () => {
    const f = new FreeRide(naeba, startNamed('筍山雙人纜椅'), 'instant')
    const events: SimEvent[] = []
    // 在樹林裡一直左右亂轉：快撞到樹時只會偏開一點，還是撞得到
    for (let t = 0; t < 40; t += DT) {
      f.update(DT, { ...idle, steer: t < 12 || t % 3 < 1.5 ? 1 : -1 })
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

describe('前方路況與紀錄', () => {
  const runNamed = (name: string) => naeba.runs.find((r) => r.name === name)!

  it('路牌知道下一個岔路在哪邊、還有多遠', () => {
    const { junctions } = naeba.outlook(runNamed('大斜面・一般滑道'), 467, 5000)
    expect(junctions.map((j) => j.run?.name ?? '終點')).toEqual(['男子大迴轉', '女子大迴轉', '雀躍滑道', '終點'])
    expect(junctions.map((j) => j.side)).toEqual([-1, -1, -1, 0])
    expect(junctions[0].far).toBeGreaterThan(260)
    expect(junctions[0].far).toBeLessThan(290)
    const link = naeba.outlook(runNamed('筍平聯絡道'), 300, 300).junctions.find((j) => j.run?.name === '往筍山雙人纜椅')
    expect(link?.side).toBe(-1)
  })

  it('成績單的數字和這一趟相符', () => {
    const { f } = ride(startNamed('大斜面雙人纜椅'), 300, (s) => ({ ...idle, jump: Math.floor(s.time) % 9 === 8 }))
    const { log } = f
    expect(log.track.at(-1)!.at).toBeGreaterThan(f.travelled - 25)
    expect(Object.values(log.share).reduce((a, b) => a + b)).toBeCloseTo(log.track.at(-1)!.at, 0)
    expect(log.share.intermediate).toBeGreaterThan(log.share.easy)
    expect(log.fastest.speed).toBeGreaterThanOrEqual(Math.max(...log.track.map((p) => p.speed)))
    expect(log.farthest!.distance).toBeGreaterThan(6)
    expect(log.farthest!.seconds).toBeGreaterThan(0.5)
    expect(Math.atan(log.steepest.grade) * 57.3).toBeGreaterThan(15)
    // 每下降 10 公尺記一次時間，所以次數等於落差
    const drop = log.track[0].altitude - log.track.at(-1)!.altitude
    expect(Math.abs((log.marks.length - 1) * MARK_DROP - drop)).toBeLessThan(15)
  })

  it('和同一趟比是平手，煞車過的那一趟會落後', () => {
    const start = startNamed('第 5 快速纜椅')
    const { f: first } = ride(start, 200)
    const trace = [...first.log.marks, first.finishTime!]
    const same = new FreeRide(naeba, start, 'instant'), slow = new FreeRide(naeba, start, 'instant')
    expect(same.log.behind(trace)).toBeNull()
    for (let t = 0; t < 12; t += DT) {
      same.update(DT, idle)
      slow.update(DT, { ...idle, down: t > 3 && t < 6 })
    }
    expect(same.log.behind(trace)).toBeCloseTo(0, 1)
    expect(slow.log.behind(trace)).toBeGreaterThan(0.5)
    expect(slow.log.behind(null)).toBeNull()
  })

  it('跳起來站穩才算一跳，摔倒的不算', () => {
    const jump = (steer: number) => {
      const f = new FreeRide(naeba, startNamed('大斜面雙人纜椅'), 'instant'), events: SimEvent[] = []
      for (let t = 0; t < 7; t += DT) {
        // 空中轉到一半不放，落地會摔
        f.update(DT, { ...idle, jump: t > 4 && t < 4.4, steer: f.airborne && t > 4 && f.airTime < 0.4 ? steer : 0, up: steer !== 0 && f.airborne && t > 4 && f.airTime > 0.3 })
        events.push(...f.events)
        f.events = []
      }
      return { f, events }
    }
    const clean = jump(0)
    const leap = clean.events.find((e) => e.type === 'leap')
    expect(leap?.type === 'leap' && leap.leap.distance).toBeGreaterThan(8)
    expect(clean.f.log.current).toBeNull()
    const messy = jump(1)
    expect(messy.events.some((e) => e.type === 'leap')).toBe(!messy.events.some((e) => e.type === 'crash'))
  })
})

describe('搭纜車', () => {
  const dockOf = (name: string) => naeba.docks.find((d) => d.lift.name === name)!
  /** 一直更新到停在搭車處，回傳花了幾秒；超過時間則為 Infinity。 */
  const park = (f: FreeRide, limit: number) => {
    const events: SimEvent[] = []
    for (let t = 0; t < limit; t += DT) {
      f.update(DT, idle)
      events.push(...f.events)
      f.events = []
      if (f.dock && f.speed < 0.6) return { seconds: t, events }
    }
    return { seconds: Infinity, events }
  }

  it('過終點線後時間停住，放開方向鍵會自己滑到車站停下來', () => {
    for (const name of ['第 4 雙人纜椅', '第 5 快速纜椅', '第 8 快速纜椅', '第 3 快速纜椅', '第 4 快速纜椅', '火打第 1 雙人纜椅']) {
      const { f } = ride(startNamed(name), 200)
      const time = f.finishTime
      const { seconds, events } = park(f, 20)
      expect(seconds, name).toBeLessThan(20)
      expect(events.some((e) => e.type === 'crash'), name).toBe(false)
      expect(f.time).toBe(time)
      // 停下來等車時不會被當成卡住
      for (let t = 0; t < 4; t += DT) f.update(DT, idle)
      expect(f.dock, name).not.toBeNull()
      expect(f.hint).toBeNull()
    }
  })

  it('過終點線後按 R 會到最近的車站', () => {
    const { f } = ride(startNamed('第 4 雙人纜椅'), 60)
    for (let t = 0; t < 3; t += DT) f.update(DT, { ...idle, steer: 1, up: true })
    f.returnToRun()
    f.update(DT, idle)
    expect(f.dock).not.toBeNull()
  })

  it('半山腰的車站路過不會被攔下，聯絡道盡頭的車站會停下來等', () => {
    const { f } = ride(startNamed('筍山雙人纜椅'), 300)
    expect(f.finishTime).not.toBeNull()

    const link = naeba.runs.find((r) => r.name === '往筍山雙人纜椅')!
    const p = naeba.pointOn(link, 40)
    const g = new FreeRide(naeba, startNamed('王子第 1 纜車'), 'instant')
    Object.assign(g, { x: p.x, z: p.z, y: naeba.heightAt(p.x, p.z), heading: p.heading })
    expect(park(g, 30).seconds).toBeLessThan(30)
    expect(g.dock).toBe(dockOf('筍山雙人纜椅'))
  })

})
