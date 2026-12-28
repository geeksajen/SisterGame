import { describe, expect, it } from 'vitest'
import { BOARDS } from './carve'
import { CarveRide } from './carve-ride'
import { FreeRide } from './freeride'
import { loadResort } from './resorts/local'

const naeba = loadResort('naeba')
const runNamed = (name: string) => naeba.runs.find((r) => r.name === name)!
const zigzag = runNamed('之字滑道'), slope = runNamed('大斜面・一般滑道')
const start = { ...naeba.starts.find((s) => s.name === '王子第 2 纜車')!, run: zigzag, along: 0 }
const idle = { steer: 0, up: false, down: false, jump: false }
const DT = 1 / 60

describe('山頂的大斜面和之字滑道', () => {
  it('大斜面很寬，下面的一般滑道收回原本的寬度', () => {
    let widest = 0
    for (let s = 0; s < 500; s += 10) widest = Math.max(widest, naeba.widthAt(slope, s) * 2)
    expect(widest).toBeGreaterThan(55)
    expect(naeba.widthAt(slope, 900)).toBe(slope.width)
  })

  it('之字滑道又窄又長，有十個以上的急彎，一路都是下坡', () => {
    expect(zigzag.width * 2).toBeLessThanOrEqual(10)
    expect(zigzag.length).toBeGreaterThan(1100)
    let bends = 0, turning = false
    for (let s = 10; s < zigzag.length - 10; s += 5) {
      const d = naeba.pointOn(zigzag, s + 10).heading - naeba.pointOn(zigzag, s - 10).heading
      const sharp = Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) > 1.5
      if (sharp && !turning) bends++
      turning = sharp
      const a = naeba.pointOn(zigzag, s - 10), b = naeba.pointOn(zigzag, s + 10)
      expect(naeba.heightAt(b.x, b.z)).toBeLessThan(naeba.heightAt(a.x, a.z))
    }
    expect(bends).toBeGreaterThanOrEqual(10)
  })

  it.each(['輕鬆操控', ...BOARDS.map((b) => b.id)])('%s：放開方向鍵也會順著急彎滑完，不會衝出去', (rig) => {
    const board = BOARDS.find((b) => b.id === rig)
    const f = board ? new CarveRide(naeba, start, board.id, 'instant') : new FreeRide(naeba, start, 'instant')
    let furthest = 0
    while (f.run === zigzag && f.time < 200) {
      f.update(DT, idle)
      expect(f.clearance).toBeLessThan(1)
      expect(f.events.filter((e) => e.type === 'crash' || e.type === 'return')).toEqual([])
      f.events = []
      const here = naeba.near(f.x, f.z).find((n) => n.run === zigzag)
      if (here) furthest = Math.max(furthest, here.along)
    }
    expect(f.run).toBe(slope)
    expect(furthest).toBeGreaterThan(zigzag.length - 60)
  })
})
