import { describe, expect, it } from 'vitest'
import { CarveRide } from './carve-ride'
import { Crowd, type Person } from './crowd'
import { naeba, startNamed } from './dodge-bot'
import { FreeRide } from './freeride'
import { knock, LIE_TIME, type Blow } from './knock'

const DT = 1 / 60
const idle = { steer: 0, up: false, down: false, jump: false }
const north = (v: number) => ({ x: 0, z: -v })
const kmh = (v: number) => v / 3.6

describe('撞到人的力道', () => {
  const ahead = { x: 0, z: -1 }
  it('看速度差分三級：碰到、撞倒、噴飛', () => {
    for (const [mine, theirs, blow] of [[20, 0, 'bump'], [40, 0, 'spill'], [70, 0, 'blast'], [70, 30, 'spill'], [40, 30, 'bump']] as [number, number, Blow][]) {
      expect(knock(north(kmh(mine)), north(kmh(theirs)), ahead)!.blow, `${mine} 撞 ${theirs}`).toBe(blow)
    }
  })
  it('從旁邊擦到降一級，兩個人往兩側彈開', () => {
    const k = knock(north(kmh(70)), north(0), { x: 0.8, z: -0.4 })!
    expect(k.blow).toBe('spill')
    expect(k.me.x).toBeLessThan(0)
    expect(k.them.x).toBeGreaterThan(0)
  })
  it('正面撞上，兩個人都往前滑，對方在前面', () => {
    const { me, them } = knock(north(20), north(0), ahead)!
    expect(-me.z).toBeGreaterThan(3)
    expect(-them.z).toBeGreaterThan(-me.z)
  })
  it('對方滑得比較快、正在離開，不算撞到', () => {
    expect(knock(north(5), north(8), ahead)).toBeNull()
  })
})

/** 用固定的時速正面撞上一個人，直到兩個人都站好。 */
function crash(speed: number, race = false) {
  const start = startNamed('大斜面雙人纜椅'), f = race ? new CarveRide(naeba, start, 'all', 'instant') : new FreeRide(naeba, start, 'instant')
  f.crowd = new Crowd(naeba, 'normal', 7)
  for (let t = 0; t < 4; t += DT) f.update(DT, idle)
  const crowd = f.crowd, p = crowd.groups.find((g) => g.kind === 'skiers')!.people[0], from = naeba.pointOn(f.run!, f.safe.along + 40)
  crowd.clear(f.x, f.z, 300)
  Object.assign(p, { gone: false, run: f.run!, along: f.safe.along + 40, phase: -(f.safe.along + 40) * p.group.wave, x: from.x, z: from.z, y: naeba.heightAt(from.x, from.z), heading: from.heading, speed: 0, lane: 0, dodge: 0 } satisfies Partial<Person>)
  crowd.near = [p]
  // 直接放到他面前
  Object.assign(f, { x: from.x - Math.sin(from.heading) * 0.8, z: from.z + Math.cos(from.heading) * 0.8, heading: from.heading, speed, airborne: false, invulnerable: 0 })
  f.y = naeba.heightAt(f.x, f.z)
  f.events = []
  const at = { x: f.x, z: f.z }, was = { x: p.x, z: p.z }
  let down = 0, high = 0, last = { x: p.x, z: p.z }, jump = 0, slid = 0, thrown = 0
  for (let t = 0; t < 6; t += DT) {
    f.update(DT, idle)
    if (f.crash > 0) {
      down += DT
      high = Math.max(high, f.y - naeba.heightAt(f.x, f.z))
      slid = Math.hypot(f.x - at.x, f.z - at.z)
    }
    if (p.thrown) thrown = Math.hypot(p.x - was.x, p.z - was.z)
    const hop = Math.hypot(p.x - last.x, p.z - last.z)
    jump = Math.max(jump, hop)
    last = { x: p.x, z: p.z }
  }
  return { f, p, down, high, slid, thrown, jump, blow: f.events.flatMap((e) => (e.type === 'crash' ? [e.blow] : [])) }
}

describe.each([false, true])('在雪場裡撞到人（競速操控：%s）', (race) => {
  const [soft, hard, wild] = [kmh(20), kmh(45), kmh(100)].map((v) => crash(v, race))
  it('撞得愈快，滑得愈遠、愈久才爬起來', () => {
    expect([soft, hard, wild].map((r) => r.blow)).toEqual([['bump'], ['spill'], ['blast']])
    expect([soft, hard, wild].map((r) => r.down)).toEqual((['bump', 'spill', 'blast'] as const).map((b) => expect.closeTo(LIE_TIME[b], 1)))
    expect(soft.slid).toBeLessThan(2)
    expect(hard.slid).toBeGreaterThan(2)
    expect(hard.slid).toBeLessThan(8)
    expect(wild.slid).toBeGreaterThan(10)
    expect(wild.slid).toBeLessThan(26)
    expect(wild.high).toBeGreaterThan(0.8)
  })
  it('撞得愈快愈吃虧：同樣的時間，本來可以滑更遠', () => {
    const lost = (r: typeof soft, v: number) => r.down * v - r.slid
    expect(lost(hard, kmh(45))).toBeGreaterThan(lost(soft, kmh(20)))
    expect(lost(wild, kmh(100))).toBeGreaterThan(lost(hard, kmh(45)) * 2)
  })
  it('對方被推得更遠，最後會站好接著滑，中間不會突然跳到別的地方', () => {
    for (const r of [soft, hard, wild]) {
      expect(r.thrown).toBeGreaterThan(r.slid)
      expect(r.p.thrown).toBeNull()
      expect(r.p.down).toBe(0)
      expect(r.p.speed).toBeGreaterThan(1)
      expect(r.jump).toBeLessThan(0.6)
      expect(r.f.crash).toBe(0)
      expect(r.f.speed).toBeGreaterThan(5)
    }
  })
})

it('滑著摔過去的路上有東西，會停在前面，不會穿過去', () => {
  const start = startNamed('大斜面雙人纜椅')
  let stopped = 0
  for (let i = 0; i < 16; i++) {
    const f = new FreeRide(naeba, start, 'instant'), fall = f as unknown as { runInto(k: unknown): void }
    for (let t = 0; t < 2; t += DT) f.update(DT, idle)
    const a = (i * Math.PI) / 8
    fall.runInto({ blow: 'blast', me: { x: Math.sin(a) * 17, z: -Math.cos(a) * 17 } })
    while (f.crash > 0) {
      f.update(DT, idle)
      if (f.crash > 0 && naeba.solidAt(f.x, f.z)) throw new Error('滑進東西裡了')
      if (f.crash > 0.5 && f.speed === 0) stopped++
    }
  }
  expect(stopped).toBeGreaterThan(0)
})

it('在終點線前撞到人，滑到線上就停住，爬起來再過線', () => {
  const f = new FreeRide(naeba, startNamed('大斜面雙人纜椅'), 'instant'), [[ax, az], [bx, bz]] = naeba.finishes[0], x = (ax + bx) / 2, z = (az + bz) / 2
  const heading = naeba.runs.map((r) => naeba.pointOn(r, r.length)).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0].heading
  Object.assign(f, { x: x - Math.sin(heading) * 9, z: z + Math.cos(heading) * 9, invulnerable: 0 })
  ;(f as unknown as { runInto(k: unknown): void }).runInto({ blow: 'blast', me: { x: Math.sin(heading) * 14, z: -Math.cos(heading) * 14 } })
  while (f.crash > 0) f.update(DT, idle)
  for (let t = 0; t < 3; t += DT) f.update(DT, idle)
  expect(f.finished).toBe(true)
})
