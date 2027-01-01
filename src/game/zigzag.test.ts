import { describe, expect, it } from 'vitest'
import { BOARDS } from './carve'
import { CarveRide } from './carve-ride'
import { Crowd } from './crowd'
import { FreeRide } from './freeride'
import type { Run } from './resort'
import { loadResort } from './resorts/local'

const naeba = loadResort('naeba')
const runNamed = (name: string) => naeba.runs.find((r) => r.name === name)!
const zigzag = runNamed('之字滑道'), slope = runNamed('大斜面・一般滑道')
const playful = runNamed('雀躍滑道')
const skyline = runNamed('筍山天際線'), woods = runNamed('挑戰滑道')
const start = { ...naeba.starts.find((s) => s.name === '王子第 2 纜車')!, run: zigzag, along: 0 }
const idle = { steer: 0, up: false, down: false, jump: false }
const DT = 1 / 60

/** 20 公尺內轉超過 85 度的彎有幾個。 */
function bendsOf(run: Run) {
  let bends = 0, turning = false
  for (let s = 10; s < run.length - 10; s += 5) {
    const d = naeba.pointOn(run, s + 10).heading - naeba.pointOn(run, s - 10).heading
    const sharp = Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) > 1.5
    if (sharp && !turning) bends++
    turning = sharp
  }
  return bends
}
/** 沿路每 20 公尺最多要往上爬幾公尺；一路下坡就是 0。 */
function climbOf(run: Run) {
  let climb = 0
  for (let s = 20; s < run.length; s += 5) {
    const a = naeba.pointOn(run, s - 20), b = naeba.pointOn(run, s)
    climb = Math.max(climb, naeba.heightAt(b.x, b.z) - naeba.heightAt(a.x, a.z))
  }
  return climb
}

describe('照空拍圖重描的滑道', () => {
  it('大斜面很寬，下面的一般滑道收回原本的寬度', () => {
    let widest = 0
    for (let s = 0; s < 500; s += 10) widest = Math.max(widest, naeba.widthAt(slope, s) * 2)
    expect(widest).toBeGreaterThan(55)
    expect(naeba.widthAt(slope, 900)).toBe(slope.width)
  })

  it('之字滑道又窄又長，有十個以上的急彎，一路都是下坡', () => {
    expect(zigzag.width * 2).toBeLessThanOrEqual(10)
    // 官方寫 1519 公尺，滑到海拔 1249 公尺
    expect(zigzag.length).toBeGreaterThan(1400)
    const end = zigzag.path.at(-1)!
    expect(naeba.heightAt(...end) + naeba.base).toBeLessThan(1256)
    expect(bendsOf(zigzag)).toBeGreaterThanOrEqual(10)
    expect(climbOf(zigzag)).toBe(0)
  })

  it('雀躍滑道上段是窄的急彎，下段是寬的，中間不用爬坡', () => {
    expect(bendsOf(playful)).toBeGreaterThanOrEqual(6)
    expect(naeba.widthAt(playful, 400) * 2).toBeLessThan(11)
    expect(naeba.widthAt(playful, 900)).toBe(playful.width)
    expect(climbOf(playful)).toBeLessThan(0.5)
  })

  it('筍山天際線是一條窄路，有四個急彎，一路都是下坡', () => {
    expect(skyline.width * 2).toBeLessThanOrEqual(12)
    expect(bendsOf(skyline)).toBeGreaterThanOrEqual(3)
    expect(climbOf(skyline)).toBeLessThan(0.5)
  })

  it('挑戰滑道在林間只有一條路寬，出了樹林是寬的草坡，中間不用爬坡', () => {
    expect(naeba.widthAt(woods, 500) * 2).toBeLessThan(18)
    // 樹林裡兩旁都是樹，草坡上旁邊還是壓過的雪
    const beside = (s: number, d: number) => { const p = naeba.pointOn(woods, s); return naeba.clearance(p.x + Math.cos(p.heading) * d, p.z + Math.sin(p.heading) * d) }
    expect(Math.min(beside(500, -14), beside(500, 14))).toBeGreaterThan(2)
    for (const [x, z] of [[395, -625], [500, -545], [575, -545]]) expect(naeba.clearance(x, z)).toBeLessThan(-3)
    expect(climbOf(woods)).toBeLessThan(0.5)
  })

  it('窄的急彎上沒有其他人，寬的下段才有', () => {
    const narrow = Math.max(...playful.widths!.map((w, i) => (w < 7 ? playful.reach[i] : 0)))
    for (const seed of [1, 2, 3]) {
      const { groups } = new Crowd(naeba, 'busy', seed)
      expect(groups.some((g) => g.home === zigzag)).toBe(false)
      const spots = groups.filter((g) => g.home === playful).map((g) => g.people[0].along)
      expect(spots.length).toBeGreaterThan(3)
      expect(Math.min(...spots)).toBeGreaterThan(narrow)
    }
  })

  it.each([zigzag, playful, skyline, woods].flatMap((run) => ['放鬆', ...BOARDS.map((b) => b.id)].map((rig) => ({ name: run.name, run, rig }))))('$name，$rig：放開方向鍵也會順著急彎滑完，不會衝出去', ({ run, rig }) => {
    const from = { ...start, run }
    const board = BOARDS.find((b) => b.id === rig)
    const f = board ? new CarveRide(naeba, from, board.id, 'instant') : new FreeRide(naeba, from, 'instant')
    let furthest = 0
    while (f.run === run && f.finishTime === null && f.time < 200) {
      f.update(DT, idle)
      expect(f.clearance).toBeLessThan(1)
      expect(f.events.filter((e) => e.type === 'crash' || e.type === 'return')).toEqual([])
      f.events = []
      const here = naeba.near(f.x, f.z).find((n) => n.run === run)
      if (here) furthest = Math.max(furthest, here.along)
    }
    // 之字滑道到大斜面雙人纜椅的山腳接挑戰滑道，雀躍滑道直接到山腳，另外兩條接到別的滑道
    if (run === zigzag) {
      expect(naeba.nearestDock(f.x, f.z).dock.lift.name).toBe('大斜面雙人纜椅')
      while (f.finishTime === null && f.time < 300) f.update(DT, idle)
      expect(f.visited).toContain(woods)
      expect(f.finishTime).not.toBeNull()
      expect(f.crash).toBe(0)
    }
    else if (run === playful) expect(f.finishTime).not.toBeNull()
    expect(furthest).toBeGreaterThan(run.length - 70)
  })
})
