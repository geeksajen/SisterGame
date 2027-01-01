import { describe, expect, it } from 'vitest'
import { Ascent } from './ascent'
import { FreeRide } from './freeride'
import { AHEAD_STEP, onLift, TREE_CELL, type Dock, type Run, type Start } from './resort'
import { loadResort, RESORTS } from './resorts/local'
import type { Input, SimEvent } from './skater'

const idle: Input = { steer: 0, up: false, down: false, jump: false }
const DT = 1 / 60

/** 每座雪場都要通過的檢查；新增雪場時會自動納入。 */
describe.each(RESORTS)('$name', ({ id, name, drop, runs, starts }) => {
  const resort = loadResort(id)
  function ride(start: Start, limit: number) {
    const f = new FreeRide(resort, start, 'instant'), events: SimEvent[] = []
    while (f.finishTime === null && f.time < limit) {
      f.update(DT, idle)
      events.push(...f.events)
      f.events = []
    }
    return { f, events }
  }

  it('列表上的介紹和資料相符', () => {
    expect(name).toBe(resort.name)
    expect(drop).toBe(Math.max(...resort.starts.map((s) => s.drop)))
    // 官網的雪道數不含雪地公園
    expect(runs).toBe(resort.runs.filter((r) => r.name && r.ja && !r.ja.endsWith('スノーパーク')).length)
    expect(starts).toBe(resort.starts.length)
  })

  it('雪面連續，沒有突然的斷層', () => {
    for (const run of resort.runs) {
      for (let s = 0; s < run.length; s += 7) {
        const p = resort.pointOn(run, s)
        expect(Math.abs(resort.heightAt(p.x + 0.5, p.z) - resort.heightAt(p.x, p.z))).toBeLessThan(0.8)
      }
    }
  })

  it('滑道上沒有樹、柱子或房子', () => {
    for (const run of resort.runs) {
      for (let s = 0; s < run.length; s += 5) {
        const p = resort.pointOn(run, s), width = resort.widthAt(run, s)
        for (const side of [-0.7, 0, 0.7]) {
          const x = p.x + Math.cos(p.heading) * side * width, z = p.z + Math.sin(p.heading) * side * width
          expect(resort.postAt(x, z, 0.35), `${run.name} ${s}`).toBeNull()
          expect(resort.buildingAt(x, z), `${run.name} ${s}`).toBeNull()
        }
      }
    }
    const half = Math.ceil(resort.halfX / TREE_CELL)
    for (let i = -half; i < half; i++) {
      for (let j = -Math.ceil(resort.halfZ / TREE_CELL); j < resort.halfZ / TREE_CELL; j += 3) {
        const t = resort.treeAt(i, j)
        if (!t) continue
        // 粉雪滑道是一整片空地，樹就長在鬆雪裡，只有壓平的那條不能有
        const loose = resort.isLone(i, j) && resort.offRun(t.x, t.z) < 5 && resort.powderAt(t.x, t.z)
        if (loose) expect(loose.depth, `${t.x}, ${t.z}`).toBe(1)
        // 大雪坡上照空拍圖種的樹，離滑道有一段距離就好
        else if (resort.isLone(i, j)) expect(resort.offRun(t.x, t.z)).toBeGreaterThan(5)
        else expect(resort.clearance(t.x, t.z)).toBeGreaterThan(1.5)
      }
    }
  })

  it('每條有名稱的滑道都通得到山下，或盡頭有纜車可以搭', () => {
    for (const run of resort.runs) {
      const [x, z] = run.path.at(-1)!
      if (!run.name || (run.through < run.length * 0.4 && resort.nearestDock(x, z).gap < 20)) continue
      expect(run.through, run.name).toBeGreaterThan(run.length * 0.4)
    }
  })

  it('從每個起點放手滑，都會順著滑道到山腳，不會撞到東西', () => {
    for (const start of resort.starts) {
      const { f, events } = ride(start, 300)
      expect(f.finishTime, start.name).not.toBeNull()
      expect(events.filter((e) => e.type === 'crash' || e.type === 'return'), start.name).toEqual([])
      expect(f.visited.length, start.name).toBeGreaterThan(0)
    }
  })

  it('從每個起點往前看，都一路接到終點，而且岔路由近到遠', () => {
    for (const start of resort.starts) {
      const { heights, junctions } = resort.outlook(start.run, start.along, 9000)
      expect(junctions.at(-1)?.run, start.name).toBeNull()
      const far = junctions.map((j) => j.far)
      expect(far, start.name).toEqual([...far].sort((a, b) => a - b))
      expect(heights[0], start.name).toBeCloseTo(resort.heightAt(resort.pointOn(start.run, start.along).x, resort.pointOn(start.run, start.along).z), 3)
      expect(heights.at(-1)!, start.name).toBeLessThan(heights[0])
      expect(heights.length * AHEAD_STEP, start.name).toBeGreaterThan(junctions.at(-1)!.far - AHEAD_STEP)
    }
  })

  it('岔路說在左邊，就真的在左邊', () => {
    for (const run of resort.runs) {
      for (const j of resort.outlook(run, 0, run.length).junctions) {
        const here = resort.near(j.x, j.z).find((n) => n.run === run)
        if (!j.side || !here || here.gap > 1) continue
        const a = resort.pointOn(j.run!, 60), b = resort.pointOn(run, here.along + 60), h = resort.pointOn(run, here.along + 60).heading
        expect(Math.sign(Math.cos(h) * (a.x - b.x) + Math.sin(h) * (a.z - b.z)), `${run.name} → ${j.run!.name}`).toBe(j.side)
      }
    }
  })

  it('每個起點都有纜車到得了，搭車處是空地，山腳的都在終點線外側', () => {
    expect(new Set(resort.docks.map((d) => d.start))).toEqual(new Set(resort.starts))
    for (const d of resort.docks) {
      expect(resort.buildingAt(d.x, d.z), d.lift.name).toBeNull()
      expect(resort.postAt(d.x, d.z, 4), d.lift.name).toBeNull()
      const { gap } = resort.toFinish(d.x, d.z)
      expect(gap, d.lift.name).toBeGreaterThan(8)
      for (const other of resort.docks) if (other !== d) expect(Math.hypot(other.x - d.x, other.z - d.z)).toBeGreaterThan(20)
    }
  })

  it('纜繩夠高，車廂不會碰到雪地，底下也沒有樹', () => {
    for (const lift of resort.lifts) {
      for (let s = 0; s <= lift.length; s += 5) {
        const p = onLift(lift, s, 0)
        // 車站裡的纜繩低，下車時站起來就碰得到雪
        const edge = Math.min(s, lift.length - s), low = lift.ends.some((t) => t) && edge < 25
        expect(p.y - resort.heightAt(p.x, p.z), `${lift.name} ${s}`).toBeGreaterThan(low ? 3.8 : 4.9)
        const near = resort.treeAt(Math.floor(p.x / 6.6), Math.floor(p.z / 6.6))
        if (near) expect(Math.hypot(near.x - p.x, near.z - p.z), `${lift.name} ${s}`).toBeGreaterThan(5)
      }
    }
  })

  it('坐車不超過 35 秒，方向不會中途反過來，到站就在起點旁；也可以直接到站', () => {
    for (const dock of resort.docks) {
      const ride = new Ascent(dock), name = dock.lift.name, from = ride.car.y
      let seconds = 0, along = -1, on = dock
      expect(resort.buildingAt(ride.car.x, ride.car.z), name).toBeNull()
      for (; !ride.done && seconds < 60; seconds += DT) {
        ride.update(DT)
        // 轉乘時換到另一條
        if (ride.dock !== on) along = -1
        on = ride.dock
        expect(ride.along).toBeGreaterThan(along)
        along = ride.along
      }
      expect(seconds, name).toBeGreaterThan(10)
      expect(seconds, name).toBeLessThan(35)
      // 下山方向的一路往下，其他都往上；最短的是初學區的家庭纜椅，只升高 18 公尺
      expect((ride.car.y - from) * (dock.lift.reverse && !dock.then ? -1 : 1), name).toBeGreaterThan(15)
      expect(ride.progress).toBeCloseTo(1, 1)
      const top = ride.dock.lift.supports.at(-1)!
      expect(Math.hypot(ride.car.x - top.x, ride.car.z - top.z), name).toBeLessThan(dock.door ? 45 : 9)
      expect(Math.hypot(top.x - dock.start.x, top.z - dock.start.z), name).toBeLessThan(60)
    }
    const quick = new Ascent(resort.docks[0])
    quick.press()
    expect(quick.near).toBe(true)
    expect(quick.done).toBe(false)
  })

  it('從任何一個起點出發，沿著滑道接著搭車，每一座車站都到得了', () => {
    /** 從這個起點滑下去，不用離開滑道就搭得到的車。 */
    const within = (start: Start) => {
      const found = new Set<Dock>(), seen = new Map<Run, number>()
      const queue: [Run, number][] = [[start.run, start.along], ...start.choices.map((r): [Run, number] => [r, r === start.run ? start.along : 0])]
      for (let next = queue.pop(); next; next = queue.pop()) {
        const [run, along] = next
        if ((seen.get(run) ?? Infinity) <= along) continue
        seen.set(run, along)
        for (let s = along; s <= run.length; s += 5) {
          const p = resort.pointOn(run, s)
          for (const d of resort.docks) if (Math.hypot(d.x - p.x, d.z - p.z) < run.width + 20) found.add(d)
        }
        for (const j of resort.outlook(run, along, run.length - along).junctions) if (j.side) queue.push([j.run!, 0])
        const end = resort.ending(run), last = resort.pointOn(run, run.length)
        if (end?.run) queue.push([end.run, end.along])
        // 過了終點線可以自己滑到附近的車站
        else if (end) for (const d of resort.docks) if (Math.hypot(d.x - last.x, d.z - last.z) < 260) found.add(d)
      }
      return found
    }
    const next = new Map(resort.starts.map((s) => [s, within(s)]))
    for (const start of resort.starts) {
      const reached = new Set<Dock>(), queue = [start]
      for (let s = queue.pop(); s; s = queue.pop()) {
        for (const d of next.get(s)!) {
          if (reached.has(d)) continue
          reached.add(d)
          queue.push(d.start)
        }
      }
      expect(resort.docks.filter((d) => !reached.has(d)).map((d) => d.lift.name), start.name).toEqual([])
    }
  })

  it('難度只有三級，起點的編號不重複', () => {
    for (const run of resort.runs) expect(['easy', 'intermediate', 'advanced'], run.name).toContain(run.level)
    expect(new Set(resort.starts.map((s) => s.id)).size).toBe(resort.starts.length)
    for (const s of resort.starts) {
      expect(s.id.startsWith(`${id}-`)).toBe(true)
      expect(s.drop, s.name).toBeGreaterThan(50)
    }
  })
})
