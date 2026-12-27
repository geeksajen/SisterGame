import { describe, expect, it } from 'vitest'
import { FreeRide } from './freeride'
import { Lobby } from './lobby'
import { RESORTS, loadResort } from './resorts/local'
import { BACK, DOOR, FRONT, FURNITURE, HALF_WIDTH } from './rooms'
import type { Input } from './skater'
import { createRandom } from './terrain'

const idle: Input = { steer: 0, up: false, down: false, jump: false }
const DT = 1 / 60
const hotels = RESORTS.map((r) => loadResort(r.id)).filter((r) => r.hotel)

/** 從終點線附近、時間已經停止的狀態開始。 */
function arrived(resort: (typeof hotels)[number]) {
  const hotel = resort.hotel!, f = new FreeRide(resort, resort.starts[0], 'instant')
  const line = resort.toFinish(hotel.x, hotel.z)
  f.x = line.x
  f.z = line.z
  f.finishTime = 60
  f.speed = 5
  return { f, hotel }
}
/** 朝某個位置轉向。 */
function towards(f: FreeRide, x: number, z: number): Input {
  const off = Math.atan2(x - f.x, -(z - f.z)) - f.heading, turn = Math.atan2(Math.sin(off), Math.cos(off))
  return { ...idle, steer: Math.abs(turn) < 0.06 ? 0 : Math.sign(turn) }
}

describe('飯店的大門', () => {
  it('苗場有飯店可以進去', () => expect(hotels.map((r) => r.id)).toContain('naeba'))

  it('門在牆上，門前是空地，也不會和搭車處搶位置', () => {
    for (const r of hotels) {
      const { x, z, heading, door } = r.hotel!
      expect(r.buildingAt(door.x - Math.sin(heading), door.z + Math.cos(heading))).not.toBeNull()
      for (let a = 0; a < 8; a++) {
        const px = x + Math.sin(a * Math.PI / 4) * 4, pz = z + Math.cos(a * Math.PI / 4) * 4
        expect(r.buildingAt(px, pz)).toBeNull()
        expect(r.postAt(px, pz, 1)).toBeNull()
      }
      for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) {
        const tree = r.treeAt(Math.floor(x / 6.6) + i, Math.floor(z / 6.6) + j)
        if (tree) expect(Math.hypot(tree.x - x, tree.z - z)).toBeGreaterThan(12)
      }
      for (const d of r.docks) expect(Math.hypot(d.x - x, d.z - z)).toBeGreaterThan(30)
    }
  })

  it('從終點線滑得過去，靠近後放開方向鍵會自己停在門前', () => {
    for (const r of hotels) {
      const { f, hotel } = arrived(r)
      for (let t = 0; t < 40 && Math.hypot(f.x - hotel.x, f.z - hotel.z) > 18; t += DT) f.update(DT, towards(f, hotel.x, hotel.z))
      for (let t = 0; t < 12; t += DT) f.update(DT, idle)
      expect(f.crash).toBe(0)
      expect(f.atHotel).toBe(true)
      expect(f.speed).toBeLessThan(1)
      expect(f.hint).toBeNull()
    }
  })

  it('對準門滑過去就是走進去，撞到旁邊的牆還是會跌倒', () => {
    for (const r of hotels) {
      const slide = (aside: number) => {
        const { f, hotel } = arrived(r), { door, heading } = hotel
        f.x = hotel.x + Math.cos(heading) * aside
        f.z = hotel.z + Math.sin(heading) * aside
        f.heading = heading + Math.PI
        const x = door.x + Math.cos(heading) * aside, z = door.z + Math.sin(heading) * aside
        // 一直輕點方向鍵，才不會被帶回門前
        for (let t = 0; t < 8 && !f.indoors && f.crash <= 0; t += DT) f.update(DT, { ...towards(f, x, z), up: true, ...(Math.floor(t / DT) % 2 && { steer: 0.2 }) })
        return f
      }
      expect(slide(0).indoors).toBe(true)
      expect(slide(0).crash).toBe(0)
      expect(slide(9).indoors).toBe(false)
      expect(slide(9).fell).toBe('building')
    }
  })

  it('走出來面向雪山，放開方向鍵會滑到搭車處，不會又被帶回門口', () => {
    for (const r of hotels) {
      const { f, hotel } = arrived(r)
      f.leaveHotel()
      expect(f.heading).toBe(hotel.heading)
      for (let t = 0; t < 40 && !f.dock; t += DT) f.update(DT, idle)
      expect(f.dock).not.toBeNull()
      expect(f.finishTime).toBe(60)
    }
  })
})

const within = (l: Lobby, margin: number) => FURNITURE.find((f) => Math.abs(l.x - f.x) < f.w / 2 + margin && Math.abs(l.z - f.z) < f.d / 2 + margin)

describe('在大廳走路', () => {
  it('畫面上往哪邊按，就往哪邊走', () => {
    for (const [input, x, z] of [[{ steer: 1 }, 1, 0], [{ steer: -1 }, -1, 0], [{ up: true }, 0, -1], [{ down: true }, 0, 1]] as const) {
      const l = new Lobby()
      l.x = -6
      l.z = 2
      for (let t = 0; t < 1; t += DT) l.update(DT, { ...idle, ...input })
      expect(Math.sign(Math.round((l.x + 6) * 2))).toBe(x)
      expect(Math.sign(Math.round((l.z - 2) * 2))).toBe(z)
    }
  })

  it('亂走也不會穿過家具或牆，更不會卡住', () => {
    const random = createRandom(3)
    for (let n = 0; n < 40; n++) {
      const l = new Lobby()
      let input = idle
      for (let i = 0; i < 1500 && !l.passed; i++) {
        if (i % 25 === 0) input = { steer: Math.floor(random() * 3) - 1, up: random() < 0.35, down: random() < 0.35, jump: random() < 0.2 }
        // 更新率很低時也一樣
        l.update(n % 2 ? DT : 0.05, input)
        expect(within(l, 0.3)).toBeUndefined()
        if (!l.passed) expect(Math.abs(l.x)).toBeLessThanOrEqual(HALF_WIDTH)
        expect(l.z).toBeLessThanOrEqual(FRONT)
        if (l.z < BACK + 0.4) expect(Math.abs(l.x - DOOR.x)).toBeLessThan(DOOR.width / 2)
      }
    }
  })

  it('大廳裡每一塊空地都走得到', () => {
    // 以半公尺為一格，從門口往外擴散
    const open = (x: number, z: number) => {
      const l = new Lobby()
      l.x = x
      l.z = z
      return Math.abs(x) <= HALF_WIDTH - 0.5 && z >= BACK + 0.5 && z <= FRONT && !within(l, 0.42)
    }
    const all = new Set<string>(), seen = new Set<string>(), queue: [number, number][] = [[-7.5, -5]]
    for (let x = -10.5; x <= 10.5; x += 0.5) for (let z = -6.5; z <= 6; z += 0.5) if (open(x, z)) all.add(`${x},${z}`)
    while (queue.length) {
      const [x, z] = queue.pop()!, key = `${x},${z}`
      if (seen.has(key) || !all.has(key)) continue
      seen.add(key)
      queue.push([x + 0.5, z], [x - 0.5, z], [x, z + 0.5], [x, z - 0.5])
    }
    // 櫃台裡面是工作人員的地方，進不去也沒關係
    const missed = [...all].filter((k) => !seen.has(k)).map((k) => k.split(',').map(Number)).filter(([x]) => x < 8.3)
    expect(missed).toEqual([])
  })

  it('進門後站在門裡面，走回門口就出去了；跳起來會落地', () => {
    const l = new Lobby()
    expect(l.door?.to).toBe('outside')
    l.update(DT, { ...idle, jump: true })
    let top = 0
    for (let t = 0; t < 1; t += DT) {
      l.update(DT, { ...idle, jump: true })
      top = Math.max(top, l.y)
    }
    expect(top).toBeGreaterThan(0.4)
    expect(l.y).toBe(0)
    expect(l.passed).toBeNull()
    for (let t = 0; t < 2 && !l.passed; t += DT) l.update(DT, { ...idle, up: true })
    expect(l.passed?.to).toBe('outside')
  })
})
