import { describe, expect, it } from 'vitest'
import { BOARDS, type BoardId } from './carve'
import { CarveRide } from './carve-ride'
import { FreeRide } from './freeride'
import { loadResort } from './resorts/local'

/** 照空拍圖補上的雪坡：火打的大緩坡、筍平聯絡道下段、第 4 快速纜椅南側下段，還有飛濺雪碗。 */
const naeba = loadResort('naeba'), idle = { steer: 0, up: false, down: false, jump: false }
const run = (name: string) => naeba.runs.find((r) => r.name === name)!
const slopeAt = (x: number, z: number) => naeba.slopes.findLast((s) => x > s.minX && x < s.maxX && z > s.minZ && z < s.maxZ)!
const huchi = slopeAt(925, -520)
const make = (board: BoardId | null) => (board ? new CarveRide(naeba, naeba.starts[0], board, 'instant') : new FreeRide(naeba, naeba.starts[0], 'instant'))
/** 從一個地方放開方向鍵往下滑，滑到山腳或時間到為止。 */
function coast(board: BoardId | null, x: number, z: number, heading: number, speed = 6) {
  const f = make(board)
  Object.assign(f, { x, z, y: naeba.heightAt(x, z), heading, speed })
  for (let t = 0; t < 240 && !f.finished; t += 1 / 60) f.update(1 / 60, idle)
  return { done: f.finished, crashes: f.events.filter((e) => e.type === 'crash' || e.type === 'return').length, f }
}

describe('照空拍圖補上的雪坡', () => {
  it('火打是一大片連在一起的緩坡，中間留著幾排樹', () => {
    for (const [x, z] of [[900, -700], [950, -650], [1000, -600], [900, -480], [830, -480], [780, -740], [1050, -420]]) expect(naeba.clearance(x, z), `${x}, ${z}`).toBeLessThan(-3)
    expect(huchi.trees.length).toBeGreaterThan(4)
    expect(huchi.lone.length).toBeGreaterThan(8)
  })

  it('筍平聯絡道下段和筍平的最上面是開闊的，第 4 快速纜椅南側下段也是', () => {
    for (const [x, z] of [[-900, 580], [-950, 610], [-940, 665], [-920, 510], [910, 650], [900, 590]]) expect(naeba.clearance(x, z), `${x}, ${z}`).toBeLessThan(-3)
  })

  it('飛濺雪碗上段寬、下段窄', () => {
    const bowl = run('飛濺雪碗')
    expect(naeba.widthAt(bowl, 120)).toBeGreaterThan(26)
    expect(naeba.widthAt(bowl, 330)).toBeLessThan(21)
  })

  it('火打的緩坡很平，在哪裡放開方向鍵都會靠回滑道、滑到山腳，不會停在中間', () => {
    let tried = 0, fell = 0
    for (let x = 780; x < 1080; x += 40) for (let z = -800; z < -300; z += 40) {
      const lead = naeba.leadIn(x, z)
      if (!lead || naeba.clearance(x, z) > -6) continue
      for (const board of [null, 'gs'] as const) for (const turn of [-0.4, 0.4]) {
        const { done, crashes } = coast(board, x, z, Math.atan2(lead.x - x, z - lead.z) + turn)
        expect(done, `${board} ${x}, ${z} ${turn}`).toBe(true)
        tried++
        if (crashes) fell++
      }
    }
    expect(tried).toBeGreaterThan(150)
    expect(fell / tried).toBeLessThan(0.05)
  })

  it('對著火打單獨的樹滑，放開方向鍵會自己繞過去', () => {
    for (const board of [null, 'sl', 'gs', 'dh', 'pgs'] as const) for (const [tx, tz] of huchi.lone) for (const turn of [-0.3, 0, 0.3]) {
      const lead = naeba.leadIn(tx, tz)!, down = Math.atan2(lead.x - tx, tz - lead.z) + turn, x = tx - Math.sin(down) * 60, z = tz + Math.cos(down) * 60
      if (naeba.clearance(x, z) > -4 || huchi.lone.some((p) => Math.hypot(p[0] - x, p[1] - z) < 8)) continue
      const f = make(board)
      Object.assign(f, { x, z, y: naeba.heightAt(x, z), heading: down, speed: 12 })
      for (let t = 0; t < 9 && !f.finished; t += 1 / 60) f.update(1 / 60, idle)
      expect(f.events.filter((e) => e.type === 'crash'), `${board} ${tx}, ${tz} ${turn}`).toEqual([])
    }
  })

  it.each(['飛濺雪碗', '筍平聯絡道', '筍平雪道', '第 4 快速纜椅南側', '火打雪道', '火打第 1 纜椅雪道', '龍纜車聯絡道', '第 3 雪道', '男子大迴轉', '第 8 快速纜椅北側', '第 8 快速纜椅南側', '第 4 雪道南側', '第 4 雪道北側'])('%s：從頭放開方向鍵，每一種滑法都到得了山腳', (name) => {
    for (const board of [null, ...BOARDS.map((b) => b.id)]) {
      const p = naeba.pointOn(run(name), name === '龍纜車聯絡道' ? 60 : 15), { done, crashes, f } = coast(board, p.x, p.z, p.heading)
      expect(done, `${board}`).toBe(true)
      expect(crashes, `${board}`).toBe(0)
      expect(f.visited[0]?.name).toBe(name)
    }
  })
})
