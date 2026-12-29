import { describe, expect, it } from 'vitest'
import type { BoardId } from './carve'
import { CarveRide } from './carve-ride'
import { FreeRide } from './freeride'
import { RESORTS } from './resorts'
import { loadResort } from './resorts/local'

const idle = { steer: 0, up: false, down: false, jump: false }
const DT = 1 / 60
const nekoma = loadResort('nekoma')

describe('站在起點選雪道', () => {
  it('霧冰纜椅：三條的入口都在最高處，由左到右是霧冰 3、2、1', () => {
    const start = nekoma.starts.find((s) => s.name === '霧冰纜椅')!, ways = nekoma.waysFrom(start)
    expect(ways.map((w) => w.run.name)).toEqual(['霧冰 3', '霧冰 2', '霧冰 1'])
    for (const w of ways) {
      const f = new FreeRide(nekoma, start, 'instant')
      f.standAt(w)
      expect(f.altitude).toBeGreaterThan(1277)
    }
  })

  // 每個起點列出來的雪道，都要真的滑得到，不用往回爬
  const all = RESORTS.flatMap(({ id }) => {
    const resort = loadResort(id)
    return resort.starts.flatMap((start) => {
      const ways = resort.waysFrom(start)
      return ways.length < 2 ? [] : ways.map((way) => ({ name: `${start.name} → ${way.run.name}`, resort, start, way }))
    })
  })
  it.each(all)('$name：選了就滑得到，不會撞到東西', ({ resort, start, way }) => {
    for (const board of [null, 'sl', 'dh', 'all'] as (BoardId | null)[]) {
      const f = board ? new CarveRide(resort, start, board, 'instant') : new FreeRide(resort, start, 'instant')
      f.standAt(way)
      expect(f.speed).toBe(0)
      expect(f.time).toBe(0)
      f.leave()
      while (f.time < 12 && f.finishTime === null) {
        f.update(DT, idle)
        expect(f.events.filter((e) => e.type === 'crash' || e.type === 'return')).toEqual([])
        f.events = []
      }
      expect(f.visited[0]?.name).toBe(way.run.name)
      expect(f.travelled).toBeGreaterThan(50)
    }
  })

  // 剛滑出去的那幾秒，點別的牌子
  const pairs = RESORTS.flatMap(({ id }) => {
    const resort = loadResort(id)
    return resort.starts.flatMap((start) => {
      const ways = resort.waysFrom(start)
      return ways.length < 2 ? [] : ways.flatMap((from) => ways.filter((to) => to !== from).map((to) => ({ name: `${start.name}：${from.run.name} → ${to.run.name}`, resort, start, from, to })))
    })
  })
  it.each(pairs)('$name：出發後才換也轉得過去，不會撞到東西', ({ resort, start, from, to }) => {
    for (const board of [null, 'sl', 'dh'] as (BoardId | null)[]) for (const wait of [0, 1.5, 4]) {
      const f = board ? new CarveRide(resort, start, board, 'instant') : new FreeRide(resort, start, 'instant')
      f.standAt(from)
      f.leave()
      while (f.time < wait) f.update(DT, idle)
      f.events = []
      // 離得太遠的，畫面會跳接到那條的入口
      if (!f.turnTo(to.run)) continue
      const till = f.time + 14
      while (f.time < till && f.finishTime === null) {
        f.update(DT, idle)
        expect(f.events.filter((e) => e.type === 'crash' || e.type === 'return'), `${board} ${wait}`).toEqual([])
        f.events = []
      }
      expect(f.visited.map((r) => r.name), `${board} ${wait}`).toContain(to.run.name)
    }
  })

  it('轉過去的路上自己按左右，就照玩家的', () => {
    const start = nekoma.starts.find((s) => s.name === '霧冰纜椅')!, [a, , c] = nekoma.waysFrom(start), f = new FreeRide(nekoma, start, 'instant')
    f.standAt(a)
    f.leave()
    f.update(DT, idle)
    f.turnTo(c.run)
    const { heading } = f
    for (let i = 0; i < 40; i++) f.update(DT, { ...idle, steer: 1 })
    expect(f.heading).toBeGreaterThan(heading + 0.3)
  })
})
