import { describe, expect, it } from 'vitest'
import { CarveRide } from './carve-ride'
import { FreeRide } from './freeride'
import { loadResort } from './resorts/local'
import { TREE_CELL } from './resort'

/** 大雪坡：整片壓過的雪坡，滑道之間一樣好滑，中間留著幾叢樹。 */
const naeba = loadResort('naeba'), base = naeba.slopes[0]
const idle = { steer: 0, up: false, down: false, jump: false }

/** 大雪坡裡面、離每條滑道都有一點距離的地方。 */
const between: { x: number; z: number }[] = []
for (let x = base.minX; x < base.maxX; x += 20) for (let z = base.minZ; z < base.maxZ; z += 20) {
  // 終點線在東邊，已經過線的不算
  const above = naeba.toFinish(x, z).x > x + 20
  if (above && naeba.clearance(x, z) < -8 && naeba.offRun(x, z) > 8) between.push({ x, z })
}

describe('大雪坡', () => {
  it('苗場飯店前是連成一片的，滑道之間不是深雪也沒有樹', () => {
    expect(between.length).toBeGreaterThan(200)
    for (const { x, z } of between) {
      const t = naeba.treeAt(Math.floor(x / TREE_CELL), Math.floor(z / TREE_CELL))
      // 照空拍圖單獨種的樹除外
      if (t && !base.lone.some((p) => p[0] === t.x && p[1] === t.z)) expect(naeba.clearance(t.x, t.z)).toBeGreaterThan(1.5)
    }
  })

  it('中間留著的樹叢照樣長樹，也不算在雪坡裡', () => {
    // 最小的兩三叢會被纜車底下的空地蓋過去，看大的就好
    const grown = base.trees.filter((ring) => {
      const x = ring.reduce((sum, p) => sum + p[0], 0) / ring.length, z = ring.reduce((sum, p) => sum + p[1], 0) / ring.length
      let trees = 0
      for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) if (naeba.treeAt(Math.floor(x / TREE_CELL) + i, Math.floor(z / TREE_CELL) + j)) trees++
      return trees > 5 && naeba.clearance(x, z) > 0
    })
    expect(grown.length).toBeGreaterThanOrEqual(5)
  })

  it('纜車的柱子照樣立著', () => {
    const tall = naeba.lifts.find((l) => l.name === '第 8 快速纜椅')!.supports.filter((s) => s.tower && naeba.clearance(s.x, s.z) < 0)
    expect(tall.length).toBeGreaterThan(2)
  })

  it('從滑道之間往下滑，放開方向鍵也會到山腳', () => {
    for (const make of [() => new FreeRide(naeba, naeba.starts[0], 'instant'), () => new CarveRide(naeba, naeba.starts[0], 'gs', 'instant')]) {
      let fell = 0, tried = 0
      between.forEach((p, i) => {
        if (i % 6) return
        const f = make()
        Object.assign(f, { ...p, y: naeba.heightAt(p.x, p.z), heading: naeba.fallLine(p.x, p.z, 9).heading })
        for (let t = 0; t < 120 && !f.finished; t += 1 / 60) f.update(1 / 60, idle)
        if (f.events.some((e) => e.type === 'crash')) fell++
        expect(f.finished, `${p.x}, ${p.z}`).toBe(true)
        tried++
      })
      expect(fell / tried).toBeLessThan(0.1)
    }
  })

  it('第 5 雪道兩旁零星的樹碰得到，但滑道和旗門的路線上沒有，也不會被纜椅穿過', () => {
    expect(base.lone.length).toBeGreaterThan(10)
    for (const [x, z] of naeba.slopes.flatMap((s) => s.lone ?? [])) {
      expect(naeba.treeAt(Math.floor(x / TREE_CELL), Math.floor(z / TREE_CELL))).toMatchObject({ x, z })
      expect(naeba.offRun(x, z)).toBeGreaterThan(5)
      expect(naeba.postAt(x, z, 1.5)).toBeNull()
      for (const { supports } of naeba.lifts) for (let i = 1; i < supports.length; i++) {
        const [a, b] = [supports[i - 1], supports[i]], long = Math.hypot(b.x - a.x, b.z - a.z)
        const t = Math.max(0, Math.min(1, ((x - a.x) * (b.x - a.x) + (z - a.z) * (b.z - a.z)) / long ** 2))
        expect(Math.hypot(a.x + (b.x - a.x) * t - x, a.z + (b.z - a.z) * t - z)).toBeGreaterThan(5)
      }
    }
  })

  it('對著單獨的樹、樹叢或柱子滑，放開方向鍵會自己繞過去', () => {
    const middle = (ring: [number, number][]) => [0, 1].map((k) => ring.reduce((sum, p) => sum + p[k], 0) / ring.length)
    const clumps = base.trees.slice(-2).map(middle), targets = [...base.lone, ...clumps, [825, 424], [909, 385]]
    for (const make of [() => new FreeRide(naeba, naeba.starts[0], 'instant'), ...(['sl', 'gs', 'dh', 'pgs'] as const).map((id) => () => new CarveRide(naeba, naeba.starts[0], id, 'instant'))]) {
      for (const [tx, tz] of targets) for (const turn of [-0.3, 0, 0.3]) {
        // 從上方 70 公尺對準它滑過來；樹叢比較大，要遠一點
        const down = naeba.fallLine(tx, tz, 9).heading + turn, back = clumps.some((p) => p[0] === tx) ? 110 : 70
        const x = tx - Math.sin(down) * back, z = tz + Math.cos(down) * back
        if (naeba.clearance(x, z) > -4 || naeba.postAt(x, z, 6) || base.lone.some((p) => Math.hypot(p[0] - x, p[1] - z) < 8) || clumps.some((p) => Math.hypot(p[0] - x, p[1] - z) < 40)) continue
        const f = make()
        Object.assign(f, { x, z, y: naeba.heightAt(x, z), heading: down, speed: 12 })
        for (let t = 0; t < 12 && !f.finished; t += 1 / 60) f.update(1 / 60, idle)
        expect(f.events.filter((e) => e.type === 'crash'), `${f.constructor.name} ${tx}, ${tz} ${turn}`).toEqual([])
      }
    }
  })

  it('往筍山雙人纜椅沿著山溝下去，不是直衝的陡坡', () => {
    const link = naeba.runs.find((r) => r.name === '往筍山雙人纜椅')!
    expect(link.level).toBe('intermediate')
    for (let s = 0; s < link.length; s += 10) {
      const p = naeba.pointOn(link, s)
      expect(naeba.gradeAlong(p.x, p.z, p.heading, 10)).toBeLessThan(0.45)
    }
  })
})
