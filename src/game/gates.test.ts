import { describe, expect, it } from 'vitest'
import { dailyEvent, dayOf } from './daily'
import { EVENTS, findEvent, GATE_WIDTH, layTrack, relative, through, type RaceEvent, type Spot } from './gates'
import { TREE_CELL } from './resort'
import { loadResort } from './resorts/local'

/** 一條賽道哪裡不對；沒問題就是空的。 */
function faults(event: RaceEvent) {
  const resort = loadResort(event.resort), track = layTrack(resort, event), { gates, start, finish, run } = track
  const found: string[] = [], check = (fine: boolean, text: string) => { if (!fine) found.push(text) }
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

  check(run.name === event.run && start.run === run, '不在設定的滑道上')
  check(start.drop > 75 && track.length > 390 && start.along + track.length <= run.length, `落差 ${start.drop}、長 ${track.length}`)
  check(gates.length >= 9, `只有 ${gates.length} 門`)
  check(relative(gates[0], start).beyond < -10, '第 1 門離起點太近')
  check(relative(gates.at(-1)!, finish).beyond > 10, '最後一門離終點太近')
  for (const [i, gate] of gates.entries()) {
    const name = `第 ${i + 1} 門`, before = gates[i - 1]
    if (before) {
      const { beyond } = relative(before, gate)
      check(gate.side === -before.side, `${name}沒有左右交替`)
      check(height(gate) < height(before), `${name}比前一門高`)
      // 滑道轉彎的地方，外圈的旗門隔得比較遠
      check(beyond > event.gap * 0.65 && beyond < event.gap * 1.45, `${name}和前一門隔 ${beyond}`)
    }
    for (const flag of [gate.inner, gate.outer]) check(resort.clearance(flag.x, flag.z) <= 0 && !blocked(flag), `${name}的旗子沒有插在滑道上`)
    check(Math.abs(Math.hypot(gate.outer.x - gate.inner.x, gate.outer.z - gate.inner.z) - GATE_WIDTH) < 1e-6, `${name}寬度不對`)
    check(relative(gate, gate.inner).aside * gate.side < 0, `${name}內側的旗子比較靠外`)
  }
  // 沿著旗門一路滑下去不會撞到東西，終點後面也有空地可以停下來
  const line: Spot[] = [start, ...gates, finish]
  for (let i = 1; i < line.length; i++) {
    for (let t = 0; t <= 1; t += 0.05) check(!blocked({ x: line[i - 1].x + (line[i].x - line[i - 1].x) * t, z: line[i - 1].z + (line[i].z - line[i - 1].z) * t }), `第 ${i} 門前有東西擋著`)
  }
  for (const turn of [-0.3, 0, 0.3]) {
    for (let d = 0; d < 36; d++) check(!blocked({ x: finish.x + Math.sin(finish.heading + turn) * d, z: finish.z - Math.cos(finish.heading + turn) * d }), `終點後 ${d} 公尺有東西擋著`)
  }
  return found
}

describe('旗門', () => {
  it.each(EVENTS)('$name：插在滑道上，由上往下左右交替，沿路和終點後面都沒有東西擋著', (event) => {
    expect(faults(event)).toEqual([])
    const { gates } = layTrack(loadResort(event.resort), event)
    expect(new Set(gates.map((g) => g.offset)).size).toBe(1)
  })

  it('往後兩年的每日賽道，每一天也都一樣合格', () => {
    const today = dayOf(new Date())
    for (let day = today; day < today + 730; day++) {
      const event = dailyEvent(day)
      expect(faults(event), `${day} ${event.run}`).toEqual([])
    }
  })

  it('有種子的賽道一段緊、一段鬆：愈密的地方愈偏，第一門有時在左邊', () => {
    const first = new Set<number>()
    for (let day = 9000; day < 9048; day++) {
      const event = dailyEvent(day), { gates } = layTrack(loadResort(event.resort), event), offsets = gates.map((g) => g.offset)
      const gaps = gates.slice(1).map((g, i) => -relative(g, gates[i]).beyond)
      first.add(gates[0].side)
      expect(Math.max(...gaps) / Math.min(...gaps), event.id).toBeGreaterThan(1.1)
      if (event.kind !== 'sg') expect(Math.max(...offsets) / Math.min(...offsets), event.id).toBeGreaterThan(1.1)
    }
    expect(first.size).toBe(2)
  })
})

it('賽道的代號不重複，成績才不會混在一起；依代號找得到賽道', () => {
  expect(new Set(EVENTS.map((e) => e.id)).size).toBe(EVENTS.length)
  for (const event of [...EVENTS, dailyEvent(9857)]) expect(findEvent(event.id)).toEqual(event)
  for (const id of ['', 'daily', 'daily-', 'daily-1x', 'naeba']) expect(findEvent(id)).toBeNull()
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
