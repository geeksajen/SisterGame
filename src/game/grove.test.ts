import { describe, expect, it, vi } from 'vitest'
import { BOARDS } from './carve'
import { CarveRide } from './carve-ride'
import { LOWEST } from './drift'
import { FreeRide } from './freeride'
import { GROVE_LANE, TREE_CELL, type Tree } from './resort'
import { findId } from './resorts/finds'
import { loadResort } from './resorts/local'
import type { SimEvent } from './skater'
import { createRandom } from './terrain'
import { PATIENCE, Weave } from './weave'

const nekoma = loadResort('nekoma')
const [grove] = nekoma.groves, find = grove.find!
const runNamed = (name: string) => nekoma.runs.find((r) => r.name === name)!
const frozen = runNamed('霧冰 1'), peak = runNamed('山頂 3')
const start = { ...nekoma.starts.find((s) => s.name === '霧冰纜椅')!, run: frozen, along: 0 }
const idle = { steer: 0, up: false, down: false, jump: false }
const DT = 1 / 60

/** 站在樹林區裡某個長度位置，面向前方。 */
function placeIn<T extends FreeRide>(f: T, along: number) {
  const { x, z, heading } = nekoma.pointOn(grove, along)
  return Object.assign(f, { x, z, y: nekoma.heightAt(x, z), heading, speed: 9 })
}
/** 滑到 until 成立為止，steer 決定每一步往哪邊轉；回傳發生過的事。 */
function ride(f: FreeRide, until: () => boolean, steer = () => 0) {
  const events: SimEvent[] = []
  while (!until() && f.time < 120) {
    f.update(DT, { ...idle, steer: steer() })
    events.push(...f.events)
    f.events = []
  }
  return events
}
function treesIn() {
  const trees: Tree[] = []
  const cells = (k: 0 | 1) => grove.path.map((p) => Math.floor(p[k] / TREE_CELL))
  for (let i = Math.min(...cells(0)) - 8; i <= Math.max(...cells(0)) + 8; i++) {
    for (let j = Math.min(...cells(1)) - 8; j <= Math.max(...cells(1)) + 8; j++) {
      const t = nekoma.treeAt(i, j)
      if (t && nekoma.groveAt(t.x, t.z)) trees.push(t)
    }
  }
  return trees
}

describe('樹林區：霧冰樹林 A', () => {
  it('從山頂 3 往右進去，一路下坡，出來接到山頂 4', () => {
    const fork = nekoma.outlook(frozen, 0, 600).junctions.find((j) => j.run === grove)
    expect(fork?.side).toBe(1)
    expect(nekoma.outlook(peak, 0, 600).junctions.some((j) => j.run === grove)).toBe(true)
    let before = Infinity
    for (let s = 0; s <= grove.length; s += 20) {
      const p = nekoma.pointOn(grove, s), y = nekoma.heightAt(p.x, p.z)
      expect(y).toBeLessThan(before)
      before = y
    }
    const out = nekoma.pointOn(grove, grove.length)
    expect(nekoma.near(out.x, out.z).some((n) => n.run === runNamed('山頂 4') && n.gap < n.width)).toBe(true)
  })

  it('樹站得密，但每道縫都過得去；小路上沒有樹', () => {
    const trees = treesIn()
    expect(trees.length).toBeGreaterThan(150)
    for (const t of trees) expect(Math.min(...trees.filter((o) => o !== t).map((o) => Math.hypot(o.x - t.x, o.z - t.z)))).toBeGreaterThan(3.5)
    for (let s = 4; s < grove.length - 4; s += 2) {
      const p = nekoma.laneAt(grove, s)
      expect(Math.min(...trees.map((t) => Math.hypot(t.x - p.x, t.z - p.z)))).toBeGreaterThan(GROVE_LANE - 0.3)
    }
  })

  it.each(['放鬆', ...BOARDS.map((b) => b.id)])('%s：放開方向鍵會順著中間滑出來，不會撞樹', (rig) => {
    const board = BOARDS.find((b) => b.id === rig)
    const f = placeIn(board ? new CarveRide(nekoma, start, board.id, 'instant') : new FreeRide(nekoma, start, 'instant'), 16)
    const events = ride(f, () => f.finishTime !== null)
    expect(f.finishTime).not.toBeNull()
    expect(events.filter((e) => e.type === 'crash' || e.type === 'return')).toEqual([])
    expect(events.filter((e) => e.type === 'grove')).toEqual([{ type: 'grove', name: grove.name, clean: true, best: f.weave.best }])
    expect(f.visited.map((r) => r.name)).toEqual([grove.name, '山頂 4'])
  })

  /** 像人一樣滑：找前面離現在方向最近、夠寬的縫。反應慢 LATE 秒，只能按左、右或放開；off 是故意偏離小路多遠。 */
  const LATE = 0.25
  function threader(f: FreeRide, trees: Tree[]) {
    const queue: number[] = []
    return () => {
      const sin = Math.sin(f.heading), cos = Math.cos(f.heading)
      const seen = trees.map((t) => ({ far: (t.x - f.x) * sin - (t.z - f.z) * cos, side: (t.x - f.x) * cos + (t.z - f.z) * sin })).filter((t) => t.far > 1 && t.far < 17 && Math.abs(t.side) < 12)
      const down = f.grove ? nekoma.pointOn(grove, f.grove.along + 15).heading : f.heading
      let best = 0, score = -Infinity
      for (let turn = -0.8; turn <= 0.81; turn += 0.1) {
        // 往這個方向直直滑，離最近的樹多遠
        const room = Math.min(4, ...seen.map((t) => Math.abs(t.side * Math.cos(turn) - t.far * Math.sin(turn)) + Math.max(0, t.far - 8) * 0.15))
        const s = room * 1.2 - Math.abs(turn) * 0.8 - Math.abs(Math.atan2(Math.sin(f.heading + turn - down), Math.cos(f.heading + turn - down))) * 1.5
        if (s > score) [best, score] = [turn, s]
      }
      queue.push(Math.abs(best) > 0.06 ? Math.sign(best) : 0)
      return queue.length > LATE / DT ? queue.shift()! : 0
    }
  }

  it.each(['放鬆', ...BOARDS.map((b) => b.id)])('%s：反應慢的人看著縫滑，很少撞樹，一路數得到縫', (rig) => {
    const board = BOARDS.find((b) => b.id === rig), trees = treesIn()
    let falls = 0, gaps = 0
    for (let k = -4; k <= 4; k++) {
      const f = placeIn(board ? new CarveRide(nekoma, start, board.id, 'instant') : new FreeRide(nekoma, start, 'instant'), 22)
      f.x += Math.cos(f.heading) * k * 2
      f.z += Math.sin(f.heading) * k * 2
      f.y = nekoma.heightAt(f.x, f.z)
      const events = ride(f, () => f.time > 5 && !f.grove, threader(f, trees))
      falls += events.filter((e) => e.type === 'crash').length
      gaps += events.filter((e) => e.type === 'gap').length
    }
    expect(falls / 9).toBeLessThan(0.7)
    expect(gaps / 9).toBeGreaterThan(5)
  })

  it('擦到樹枝只慢一點；正面撞上樹幹才頓一下，很快就接著滑', () => {
    const tree = treesIn().find((t) => nekoma.groveAt(t.x, t.z)!.along > 80)!
    const at = (aside: number) => {
      const f = placeIn(new FreeRide(nekoma, start, 'instant'), 60), { heading } = nekoma.pointOn(grove, nekoma.groveAt(tree.x, tree.z)!.along)
      f.x = tree.x - Math.sin(heading) * 1.5 + Math.cos(heading) * aside
      f.z = tree.z + Math.cos(heading) * 1.5 + Math.sin(heading) * aside
      Object.assign(f, { y: nekoma.heightAt(f.x, f.z), heading })
      return { f, events: ride(f, () => f.time > 0.6) }
    }
    for (const aside of [-0.85, -0.55, 0.55, 0.85]) {
      const { f, events } = at(aside)
      expect(events.some((e) => e.type === 'crash')).toBe(false)
      expect(events.filter((e) => e.type === 'tree' && e.brush)).toHaveLength(1)
      expect(f.speed).toBeGreaterThan(4)
    }
    const { f, events } = at(0)
    expect(events.some((e) => e.type === 'crash')).toBe(true)
    ride(f, () => f.crash === 0 || f.time > 3)
    expect(f.time).toBeLessThan(1.3)
  })

  it('左右各一棵才算一道縫，太寬、只有一邊或同一棵樹都不算；太久沒有下一道就重新數', () => {
    const w = new Weave()
    expect(w.pass(1, 3, 10)).toBe(false)
    expect(w.pass(1, 3, 12)).toBe(false)
    expect(w.pass(-1, 3, 13)).toBe(true)
    expect(w).toMatchObject({ streak: 1, neat: true })
    expect(w.pass(1, 3, 14)).toBe(false)
    expect(w.pass(-1, 1.5, 16)).toBe(true)
    expect(w).toMatchObject({ streak: 2, neat: false })
    w.pass(1, 6, 20)
    expect(w.pass(-1, 6, 21)).toBe(false)
    w.wait(PATIENCE + 0.1)
    expect(w).toMatchObject({ streak: 0, best: 2 })
  })

  it('雪沒有壓過：裡面高高低低，壓過的滑道、入口和出口是平的，慢慢變過去', () => {
    const inside: number[] = []
    for (let s = 50; s < grove.length - 50; s += 1) {
      const p = nekoma.laneAt(grove, s)
      inside.push(nekoma.driftAt(p.x, p.z))
    }
    expect(Math.max(...inside) - Math.min(...inside)).toBeGreaterThan(0.6)
    expect(Math.min(...inside)).toBeGreaterThan(-LOWEST)
    let before = 0
    for (let s = 0; s <= 50; s += 1) {
      const p = nekoma.pointOn(grove, s), wild = nekoma.wildAt(p.x, p.z)
      expect(wild).toBeLessThan(before + 0.12)
      before = wild
    }
    expect(before).toBe(1)
    for (const s of [0, grove.length]) {
      const p = nekoma.pointOn(grove, s)
      expect(Math.abs(nekoma.driftAt(p.x, p.z))).toBeLessThan(0.01)
    }
    for (const run of nekoma.runs) for (let s = 0; s < run.length; s += 10) {
      const p = nekoma.pointOn(run, s)
      expect(nekoma.driftAt(p.x, p.z)).toBe(0)
    }
  })

  it.each([false, true])('雪的起伏不會把人彈起來，也不影響成績（競速：%s）', (carving) => {
    const flat = loadResort('nekoma')
    const go = (resort: typeof nekoma) => {
      const f = placeIn(carving ? new CarveRide(resort, start, 'gs', 'instant') : new FreeRide(resort, start, 'instant'), 16)
      let flew = false
      const events = ride(f, () => {
        flew ||= f.airborne && !!f.grove
        return f.finishTime !== null
      })
      return { time: f.finishTime, flew, crashes: events.filter((e) => e.type === 'crash').length }
    }
    const spy = vi.spyOn(flat, 'driftAt').mockReturnValue(0), rough = go(nekoma)
    expect(rough).toEqual(go(flat))
    expect(rough).toMatchObject({ flew: false, crashes: 0 })
    expect(spy).toHaveBeenCalled()
  })

  it('裡面都是霧冰樹，入口混著松樹，離得遠的還是松樹', () => {
    const trees = treesIn(), deep = (t: Tree) => { const { along } = nekoma.groveAt(t.x, t.z)!; return Math.min(along, grove.length - along) }
    expect(trees.filter((t) => deep(t) > 40).every((t) => t.frosted)).toBe(true)
    const mouth = trees.filter((t) => deep(t) < 25)
    expect(mouth.some((t) => t.frosted)).toBe(true)
    expect(mouth.some((t) => !t.frosted)).toBe(true)
    const [cx, cz] = grove.path[3]
    for (let i = -40; i <= 40; i++) for (let j = -40; j <= 40; j++) {
      const t = nekoma.treeAt(Math.floor(cx / TREE_CELL) + i * 2, Math.floor(cz / TREE_CELL) + j * 2)
      if (t && Math.min(...nekoma.groves.flatMap((g) => g.path).map(([x, z]) => Math.hypot(t.x - x, t.z - z))) > 200) expect(t.frosted).toBe(false)
    }
  })

  it('從霧冰 1 往前直直滑過山頂 3，就進得去', () => {
    const f = new FreeRide(nekoma, start, 'instant')
    ride(f, () => f.run === peak || f.time > 60)
    const mouth = nekoma.pointOn(grove, 20)
    const off = () => Math.sin(Math.atan2(mouth.x - f.x, -(mouth.z - f.z)) - f.heading)
    const events = ride(f, () => f.grove !== null || f.time > 60, () => (Math.abs(off()) > 0.05 ? Math.sign(off()) : 0))
    expect(f.grove?.grove).toBe(grove)
    expect(events.some((e) => e.type === 'crash')).toBe(false)
  })

  it('沒有要進去的人，順著山頂 3 不會被帶進樹林', () => {
    const f = new FreeRide(nekoma, { ...start, run: peak }, 'instant')
    ride(f, () => {
      expect(f.grove).toBeNull()
      return f.finishTime !== null
    })
    expect(f.visited).not.toContain(grove)
  })

  it('小神社要自己離開中間去找，一趟只算一次', () => {
    const lazy = placeIn(new FreeRide(nekoma, start, 'instant'), 16)
    ride(lazy, () => lazy.finishTime !== null)
    expect(lazy.found).toEqual([])

    const f = placeIn(new FreeRide(nekoma, start, 'instant'), 60)
    f.x = find.x + 9
    f.z = find.z - 4
    f.y = nekoma.heightAt(f.x, f.z)
    const events = ride(f, () => f.time > 1)
    expect(events.filter((e) => e.type === 'found')).toEqual([{ type: 'found', id: findId('nekoma', grove), name: find.name }])
    expect(f.found).toEqual([find.name])
  })
})

describe('查在哪片樹林', () => {
  it('略過離得遠的線段，結果和逐段量的一樣', () => {
    const random = createRandom(5)
    /** 每一段都量，最近的那段決定在不在裡面 */
    const slow = (x: number, z: number) => {
      for (const { ja, path, reach, width, widths } of nekoma.groves) {
        let best = { gap: Infinity, along: 0, width: 0 }
        for (let i = 1; i < path.length; i++) {
          const [a, b] = [path[i - 1], path[i]], dx = b[0] - a[0], dz = b[1] - a[1]
          const t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz))), gap = Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t)
          if (gap < best.gap) best = { gap, along: reach[i - 1] + (reach[i] - reach[i - 1]) * t, width: widths ? widths[i - 1] + (widths[i] - widths[i - 1]) * t : width }
        }
        if (best.gap < best.width) return { ja, along: best.along }
      }
      return null
    }
    let inside = 0
    for (let i = 0; i < 20000; i++) {
      const { path } = nekoma.groves[i % nekoma.groves.length], [px, pz] = path[Math.floor(random() * path.length)]
      const x = px + (random() - 0.5) * 200, z = pz + (random() - 0.5) * 200, at = nekoma.groveAt(x, z), right = slow(x, z)
      if (at?.grove.ja !== right?.ja || Math.abs((at?.along ?? 0) - (right?.along ?? 0)) > 1e-6) throw new Error(`(${x}, ${z}) 應該在 ${right?.ja}，卻是 ${at?.grove.ja}`)
      if (at) inside++
    }
    expect(inside).toBeGreaterThan(3000)
  })
})
