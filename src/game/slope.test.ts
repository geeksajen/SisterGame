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
      if (t) expect(naeba.clearance(t.x, t.z)).toBeGreaterThan(1.5)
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

  it('往筍山雙人纜椅沿著山溝下去，不是直衝的陡坡', () => {
    const link = naeba.runs.find((r) => r.name === '往筍山雙人纜椅')!
    expect(link.level).toBe('intermediate')
    for (let s = 0; s < link.length; s += 10) {
      const p = naeba.pointOn(link, s)
      expect(naeba.gradeAlong(p.x, p.z, p.heading, 10)).toBeLessThan(0.45)
    }
  })
})
