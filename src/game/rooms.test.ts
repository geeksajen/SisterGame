import { describe, expect, it } from 'vitest'
import { Lobby } from './lobby'
import { doorway, perchesOf, ROOMS, type Room, type RoomId } from './rooms'
import type { Input } from './skater'
import { createRandom } from './terrain'

const idle: Input = { steer: 0, up: false, down: false, jump: false }
const DT = 1 / 60
const rooms: Room[] = Object.values(ROOMS)

const within = (room: Room, x: number, z: number, margin: number) => room.furniture.find((f) => Math.abs(x - f.x) < f.w / 2 + margin && Math.abs(z - f.z) < f.d / 2 + margin)
/** 每半公尺一格，人站得下的位置 */
const open = (room: Room) => {
  const spots: [number, number][] = []
  for (let x = 0.5 - room.half; x <= room.half - 0.5; x += 0.5) for (let z = room.back + 0.5; z <= room.front; z += 0.5) if (!within(room, x, z, 0.42)) spots.push([x, z])
  return spots
}
function standing(id: RoomId, x: number, z: number) {
  const l = new Lobby()
  l.room = ROOMS[id]
  l.x = x
  l.z = z
  return l
}
const run = (l: Lobby, seconds: number, input: Input) => { for (let t = 0; t < seconds; t += DT) l.update(DT, input) }

describe('飯店的每個房間', () => {
  it('亂走不會穿過家具或牆', () => {
    const random = createRandom(8)
    for (const room of rooms) for (let n = 0; n < 12; n++) {
      const [x, z] = open(room)[Math.floor(random() * open(room).length)], l = standing(room.id, x, z)
      let input = idle
      for (let i = 0; i < 1200 && !l.passed; i++) {
        if (i % 25 === 0) input = { steer: Math.floor(random() * 3) - 1, up: random() < 0.35, down: random() < 0.35, jump: random() < 0.2 }
        l.update(n % 2 ? DT : 0.05, input)
        expect(within(room, l.x, l.z, 0.3)).toBeUndefined()
        expect(l.z).toBeLessThanOrEqual(room.front)
        // 超出牆面的地方一定是門
        if (Math.abs(l.x) > room.half - 0.4 || l.z < room.back + 0.4) expect(l.door).not.toBeNull()
      }
    }
  })

  it('家具都在房間裡，彼此不重疊，也不擋住門', () => {
    for (const room of rooms) {
      room.furniture.forEach((f, i) => {
        expect(Math.abs(f.x) + f.w / 2, `${room.name} ${f.kind}`).toBeLessThanOrEqual(room.half + 0.05)
        expect(f.z - f.d / 2, `${room.name} ${f.kind}`).toBeGreaterThanOrEqual(room.back - 0.05)
        for (const g of room.furniture.slice(i + 1)) expect(Math.abs(f.x - g.x) < (f.w + g.w) / 2 - 0.05 && Math.abs(f.z - g.z) < (f.d + g.d) / 2 - 0.05, `${f.kind} ${g.kind}`).toBe(false)
      })
      for (const d of room.doors) {
        const { x, z, heading } = doorway(room, d)
        for (const far of [0.5, 1, 1.5]) expect(within(room, x + Math.sin(heading) * far, z - Math.cos(heading) * far, 0.42), `${room.name} ${d.to}`).toBeUndefined()
      }
    }
  })

  it('每一塊空地都走得到', () => {
    for (const room of rooms.filter((r) => r.id !== 'lobby')) {
      const all = new Set(open(room).map(String)), seen = new Set<string>()
      const { x, z, heading } = doorway(room, room.doors[0]), snap = (v: number) => Math.round(v * 2) / 2
      const queue = [[snap(x + Math.sin(heading) * 1.5), snap(z - Math.cos(heading) * 1.5)]]
      while (queue.length) {
        const [a, b] = queue.pop()!, key = String([a, b])
        if (seen.has(key) || !all.has(key)) continue
        seen.add(key)
        queue.push([a + 0.5, b], [a - 0.5, b], [a, b + 0.5], [a, b - 0.5])
      }
      expect([...all].filter((k) => !seen.has(k)), room.name).toEqual([])
    }
  })

  it('從大廳走得進每個房間，也走得回來', () => {
    for (const door of ROOMS.lobby.doors.filter((d) => d.to !== 'outside')) {
      const l = standing('lobby', -9, door.at), id = door.to as RoomId
      for (let t = 0; t < 3 && !l.passed; t += DT) l.update(DT, { ...idle, steer: -1 })
      expect(l.passed?.to).toBe(id)
      l.enter(id)
      expect(l.room.id).toBe(id)
      run(l, 0.5, idle)
      expect(l.passed).toBeNull()
      expect(l.offer).toMatchObject({ do: 'door', door: { to: 'lobby' } })
      for (let t = 0; t < 3 && !l.passed; t += DT) l.update(DT, { ...idle, steer: 1 })
      expect(l.passed?.to).toBe('lobby')
      l.enter('lobby')
      expect(l.door?.to).toBe(id)
    }
  })

  it('按 Enter 也能直接走過旁邊的門', () => {
    const l = standing('lobby', -9.8, -0.9)
    l.act()
    expect(l.passed?.to).toBe('puppy')
  })
})

describe('坐下、躺下和泡溫泉', () => {
  it('兩間房間都有床和椅子，溫泉可以泡，大廳也有地方坐', () => {
    const ways = (id: RoomId) => new Set(ROOMS[id].furniture.flatMap(perchesOf).map((p) => p.how))
    for (const id of ['puppy', 'bird'] as const) expect(ways(id)).toEqual(new Set(['lie', 'sit']))
    expect(ways('onsen')).toContain('soak')
    expect(ways('lobby')).toContain('sit')
  })

  it('每個位置旁邊都有空地，走過去按 Enter 就能用，起身後站回原地', () => {
    for (const room of rooms) for (const perch of room.furniture.flatMap(perchesOf)) {
      const near = open(room).filter(([x, z]) => {
        const { offer } = standing(room.id, x, z)
        return offer?.do === 'rest' && offer.perch.x === perch.x && offer.perch.z === perch.z
      })
      expect(near.length, `${room.name} ${perch.how} ${perch.x},${perch.z}`).toBeGreaterThan(0)
      const [x, z] = near[0], l = standing(room.id, x, z)
      l.act()
      run(l, 1, idle)
      expect(l.rest).toEqual(perch)
      expect(l.ease).toBe(1)
      run(l, 5, idle)
      expect(l.rest).toEqual(perch)
      l.update(DT, { ...idle, up: true })
      run(l, 1, idle)
      expect(l.rest).toBeNull()
      expect(l.x).toBeCloseTo(x)
      expect(l.z).toBeCloseTo(z)
    }
  })

  it('躺下後再按一次 Enter 就睡著，按方向鍵會醒來起床', () => {
    for (const id of ['puppy', 'bird'] as const) {
      const bed = ROOMS[id].furniture.find((f) => perchesOf(f).some((p) => p.how === 'lie'))!
      const l = standing(id, bed.x, bed.z + bed.d / 2 + 0.5)
      expect(l.act()).toMatchObject({ do: 'rest', perch: { how: 'lie' } })
      expect(l.asleep).toBe(false)
      run(l, 1, idle)
      expect(l.act()).toEqual({ do: 'sleep' })
      run(l, 30, idle)
      expect(l.asleep).toBe(true)
      expect(l.act()).toBeNull()
      // 用跳躍起身，不會接著跳起來
      run(l, 1, { ...idle, jump: true })
      expect(l.asleep).toBe(false)
      expect(l.rest).toBeNull()
      expect(l.y).toBe(0)
    }
  })

  it('坐下和泡溫泉時不會變成睡覺', () => {
    const pool = ROOMS.onsen.furniture.find((f) => f.kind === 'pool')!, l = standing('onsen', pool.x, pool.z + pool.d / 2 + 0.5)
    expect(l.act()).toMatchObject({ do: 'rest', perch: { how: 'soak' } })
    run(l, 1, idle)
    expect(l.act()).toBeNull()
    expect(l.asleep).toBe(false)
  })
})
