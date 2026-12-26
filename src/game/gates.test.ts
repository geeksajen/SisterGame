import { describe, expect, it } from 'vitest'
import { EVENTS, GATE_WIDTH, layTrack, relative, through, type Spot } from './gates'
import { TREE_CELL } from './resort'
import { loadResort } from './resorts/local'

/** 每條賽道都要通過的檢查；在 EVENTS 新增賽道時會自動納入。 */
describe.each(EVENTS)('$name', (event) => {
  const resort = loadResort(event.resort), track = layTrack(resort, event)
  const { gates, start, finish, run } = track
  const height = ({ x, z }: Spot) => resort.heightAt(x, z)
  const blocked = ({ x, z }: Spot) => {
    const i = Math.floor(x / TREE_CELL), j = Math.floor(z / TREE_CELL)
    for (let a = i - 1; a <= i + 1; a++) {
      for (let b = j - 1; b <= j + 1; b++) {
        const tree = resort.treeAt(a, b)
        if (tree && Math.hypot(tree.x - x, tree.z - z) < 1.6) return true
      }
    }
    return !!(resort.postAt(x, z, 0.6) ?? resort.buildingAt(x, z, 1))
  }

  it('在真實的滑道上，從上面滑到下面', () => {
    expect(run.name).toBe(event.run)
    expect(start.run).toBe(run)
    expect(start.drop).toBeGreaterThan(100)
    expect(track.length).toBeLessThanOrEqual(run.length)
    expect(relative(finish, start).beyond).toBeLessThan(-100)
  })

  it('旗門由上往下、左右交替，照設定的間隔排', () => {
    expect(gates.length).toBeGreaterThan(10)
    gates.forEach((gate, i) => {
      const before = gates[i - 1]
      if (!before) return
      expect(gate.side, `第 ${i + 1} 門`).toBe(-before.side)
      expect(height(gate), `第 ${i + 1} 門`).toBeLessThan(height(before))
      const { beyond } = relative(before, gate)
      expect(beyond, `第 ${i + 1} 門`).toBeGreaterThan(event.gap * 0.7)
      expect(beyond, `第 ${i + 1} 門`).toBeLessThan(event.gap * 1.3)
    })
    expect(relative(gates[0], start).beyond).toBeLessThan(-10)
    expect(relative(gates.at(-1)!, finish).beyond).toBeGreaterThan(10)
  })

  it('旗子都插在滑道上，兩支之間的寬度固定，內側那支比較靠中間', () => {
    for (const [i, gate] of gates.entries()) {
      for (const flag of [gate.inner, gate.outer]) {
        expect(resort.clearance(flag.x, flag.z), `第 ${i + 1} 門`).toBeLessThanOrEqual(0)
        expect(blocked(flag), `第 ${i + 1} 門`).toBe(false)
      }
      expect(Math.hypot(gate.outer.x - gate.inner.x, gate.outer.z - gate.inner.z)).toBeCloseTo(GATE_WIDTH, 6)
      expect(relative(gate, gate.inner).aside * gate.side).toBeLessThan(0)
    }
  })

  it('沿著旗門一路滑下去不會撞到東西，終點後面也有空地可以停下來', () => {
    const line: Spot[] = [start, ...gates, finish]
    for (let i = 1; i < line.length; i++) {
      for (let t = 0; t <= 1; t += 0.05) {
        const spot = { x: line[i - 1].x + (line[i].x - line[i - 1].x) * t, z: line[i - 1].z + (line[i].z - line[i - 1].z) * t }
        expect(blocked(spot), `第 ${i} 門前`).toBe(false)
      }
    }
    for (const turn of [-0.3, 0, 0.3]) {
      for (let d = 0; d < 36; d += 1) expect(blocked({ x: finish.x + Math.sin(finish.heading + turn) * d, z: finish.z - Math.cos(finish.heading + turn) * d }), `終點後 ${d} 公尺`).toBe(false)
    }
  })
})

it('賽道的代號不重複，成績才不會混在一起', () => {
  expect(new Set(EVENTS.map((e) => e.id)).size).toBe(EVENTS.length)
})

describe('過門的判定', () => {
  it('相對位置：往前是正的，右邊是正的', () => {
    expect(relative({ x: 0, z: 0, heading: 0 }, { x: 3, z: -5 })).toEqual({ beyond: 5, aside: 3 })
    const east = relative({ x: 10, z: 10, heading: Math.PI / 2 }, { x: 14, z: 12 })
    expect(east.beyond).toBeCloseTo(4)
    expect(east.aside).toBeCloseTo(2)
  })
  it('從兩支旗中間過才算，身體蹭到旗子也算', () => {
    const half = GATE_WIDTH / 2
    for (const aside of [0, half - 0.1, -half + 0.1, half + 0.3, -half - 0.3]) expect(through(aside), `${aside}`).toBe(true)
    for (const aside of [half + 0.5, -half - 0.5, 20]) expect(through(aside), `${aside}`).toBe(false)
  })
})
