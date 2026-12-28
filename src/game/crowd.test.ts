import { describe, expect, it } from 'vitest'
import { Crowd, type CrowdLevel, type Person } from './crowd'
import { TREE_CELL } from './resort'
import { loadResort } from './resorts/local'

const naeba = loadResort('naeba')
const DT = 1 / 60
const startNamed = (name: string) => naeba.starts.find((s) => s.name === name)!
const present = (c: Crowd) => c.groups.flatMap((g) => g.people).filter((p) => !p.gone)

describe('雪場裡的人', () => {
  it('人潮分三種，清場時一個人都沒有', () => {
    const count = (level: CrowdLevel) => present(new Crowd(naeba, level, 5)).length
    expect(count('empty')).toBe(0)
    expect(count('normal')).toBeGreaterThan(200)
    expect(count('busy')).toBeGreaterThan(count('normal') * 1.5)
  })

  it('同樣的種子得到同樣的人', () => {
    const spots = () => {
      const c = new Crowd(naeba, 'normal', 77)
      for (let i = 0; i < 600; i++) c.update(DT, startNamed('第 4 快速纜椅'))
      return present(c).map((p) => [p.x, p.z])
    }
    expect(spots()).toEqual(spots())
  })

  it('一直滑也不會離開滑道、撞進房子，或突然跳到別的地方', () => {
    const start = startNamed('王子第 1 纜車'), c = new Crowd(naeba, 'busy', 9)
    const last = new Map<Person, [number, number]>()
    for (let i = 0; i < 60 * 90; i++) {
      // 眼睛慢慢沿著滑道往下移
      const eye = naeba.pointOn(start.run, start.along + i * 0.12)
      c.update(DT, eye)
      for (const p of c.near) {
        if (!Number.isFinite(p.x + p.y + p.z + p.heading + p.speed)) throw new Error(`${p.group.kind} 壞掉了`)
        // 更遠的人隔幾次才更新，一次會走好幾步
        const before = Math.hypot(p.x - eye.x, p.z - eye.z) < 200 && last.get(p)
        if (before && Math.hypot(p.x - before[0], p.z - before[1]) > 0.9) throw new Error(`${p.group.kind} 在 ${p.run.name} ${p.along.toFixed(0)} 跳了一下`)
        if (!p.dock && i % 20 === 0) {
          // 換滑道時可能在兩條的中間，但不會太外面，也不會碰到樹
          expect(naeba.clearance(p.x, p.z), `${p.group.kind} ${p.run.name}`).toBeLessThan(p.run === p.group.home ? 0.1 : 6)
          const [a, b] = [Math.floor(p.x / TREE_CELL), Math.floor(p.z / TREE_CELL)]
          for (const n of [-1, 0, 1, 2, 3, 4, 5, 6, 7].map((k) => naeba.treeAt(a + (k % 3) - 1, b + Math.floor(k / 3)))) if (n) expect(Math.hypot(n.x - p.x, n.z - p.z)).toBeGreaterThan(1)
        }
        if (i % 20 === 0) expect(naeba.buildingAt(p.x, p.z), p.group.kind).toBeNull()
      }
      last.clear()
      for (const p of c.near) last.set(p, [p.x, p.z])
    }
  })

  it('大雪坡上的人會散開到滑道兩側，不會只擠在中間，也碰不到單獨的樹和柱子', () => {
    const run = naeba.runs.find((r) => r.name === '第 5 雪道')!, start = startNamed('第 5 快速纜椅')
    let outside = 0, all = 0
    for (let seed = 1; seed <= 2; seed++) {
      const c = new Crowd(naeba, 'busy', seed)
      for (let i = 0; i < 60 * 45; i++) {
        c.update(DT, naeba.pointOn(run, start.along + i * 0.2))
        if (i % 20) continue
        for (const p of c.near) {
          if (p.dock) continue
          expect(naeba.postAt(p.x, p.z, 0.3), `${p.group.kind} ${p.run.name}`).toBeNull()
          for (const [x, z] of naeba.slopes[0].lone) expect(Math.hypot(x - p.x, z - p.z), `${p.group.kind} ${p.run.name}`).toBeGreaterThan(1.3)
          if (p.run !== run) continue
          all++
          if (naeba.near(p.x, p.z).every((n) => n.run !== run || n.gap > n.width + 1)) outside++
        }
      }
    }
    expect(outside / all).toBeGreaterThan(0.25)
  })

  it('滑很久以後，山上的人還是差不多多，也不會在玩家眼前冒出來', () => {
    const start = startNamed('第 5 快速纜椅'), c = new Crowd(naeba, 'normal', 21)
    const eye = naeba.pointOn(start.run, start.along + 300)
    const before = present(c).length
    let seen = new Set(c.near)
    for (let i = 0; i < 60 * 240; i++) {
      c.update(DT, eye)
      for (const p of c.near) if (!seen.has(p) && i > 0) expect(Math.hypot(p.x - eye.x, p.z - eye.z)).toBeGreaterThan(200)
      seen = new Set(c.near)
    }
    expect(present(c).length).toBeGreaterThan(before * 0.8)
  })

  it('學生排成一列跟著教練，教練跌倒時整班停下來等', () => {
    const c = new Crowd(naeba, 'busy', 3)
    const g = c.groups.find((g) => g.kind === 'lesson' && g.home.name === '第 2 雪道' && g.people[0].along < 400)!
    const [coach, ...pupils] = g.people
    const path: [number, number][] = []
    for (let i = 0; i < 60 * 14; i++) {
      c.update(DT, coach)
      path.push([coach.x, coach.z])
    }
    for (const p of pupils) {
      // 每個學生都在教練剛剛滑過的線上
      expect(Math.min(...path.map(([x, z]) => Math.hypot(x - p.x, z - p.z)))).toBeLessThan(2.2)
      expect(coach.along - p.along).toBeGreaterThan(p.back - 2)
      expect(coach.along - p.along).toBeLessThan(p.back + 2.2)
    }
    coach.down = 3
    for (let i = 0; i < 60 * 1.6; i++) c.update(DT, coach)
    expect(Math.max(...g.people.map((p) => p.speed))).toBeLessThan(0.6)
    expect(coach.sit).toBeGreaterThan(0.9)
    for (let i = 0; i < 60 * 4; i++) c.update(DT, coach)
    expect(coach.speed).toBeGreaterThan(2)
    expect(coach.sit).toBeLessThan(0.1)
  })
})
