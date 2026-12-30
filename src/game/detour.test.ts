import { describe, expect, it } from 'vitest'
import { BOARDS } from './carve'
import { CarveRide } from './carve-ride'
import { FreeRide } from './freeride'
import { loadResort } from './resorts/local'

/** 黑谷 2 繞道：林子裡來回折的窄路，照官方地圖補上的綠線。 */
const nekoma = loadResort('nekoma')
const runNamed = (name: string) => nekoma.runs.find((r) => r.name === name)!
const detour = runNamed('黑谷 2 繞道'), black = runNamed('黑谷 2')
const idle = { steer: 0, up: false, down: false, jump: false }

describe('黑谷 2 繞道', () => {
  it('從黑谷 3 進去，比黑谷 2 的入口還上面；接回黑谷 2 時已經過了最陡的上半段', () => {
    const { junctions } = nekoma.outlook(runNamed('黑谷 3'), 0, 600), far = (run: typeof detour) => junctions.find((j) => j.run === run)!.far
    expect(far(detour)).toBeLessThan(far(black))
    const end = nekoma.ending(detour)!
    expect(end.run).toBe(black)
    expect(nekoma.levelAt(black, end.along)).toBe('easy')
  })

  it.each(['輕鬆操控', ...BOARDS.map((b) => b.id)])('%s：不管多快進來，放開方向鍵都不會撞到樹', (rig) => {
    const board = BOARDS.find((b) => b.id === rig), start = { ...nekoma.starts[0], run: detour, along: 0 }, p = nekoma.pointOn(detour, 0)
    for (const speed of [2, 6, 10, 14]) {
      const f = board ? new CarveRide(nekoma, start, board.id, 'instant') : new FreeRide(nekoma, start, 'instant')
      Object.assign(f, { x: p.x, z: p.z, y: nekoma.heightAt(p.x, p.z), heading: p.heading, speed })
      while (f.visited.at(-1) !== black && f.time < 80) {
        f.update(1 / 60, idle)
        expect(f.crash, `${speed}`).toBe(0)
      }
      expect(f.visited).toEqual([detour, black])
    }
  })
})

describe('分段的難度', () => {
  it('照官方地圖：同一條的上段和下段可以不一樣', () => {
    const levels = (name: string) => nekoma.stagesOf(runNamed(name)).map((s) => s.level)
    expect(levels('祖奈 1')).toEqual(['easy', 'intermediate'])
    expect(levels('黑谷 2')).toEqual(['advanced', 'easy'])
    expect(levels('山頂 3')).toEqual(['intermediate', 'advanced'])
    expect(levels('深雪貓 2')).toEqual(['advanced', 'intermediate'])
    expect(levels('山頂 2')).toEqual(['intermediate'])
  })

  it('地圖上的路線照分段上色，前後接得起來', () => {
    const legs = nekoma.wayDown(black, 0)
    expect(legs.slice(0, 2).map((l) => l.level)).toEqual(['advanced', 'easy'])
    expect(legs[1].path[0]).toEqual(legs[0].path.at(-1))
  })

  it('滑過的距離也照分段算', () => {
    const f = new FreeRide(nekoma, { ...nekoma.starts[0], run: black, along: 0 }, 'instant'), p = nekoma.pointOn(black, 0)
    Object.assign(f, { x: p.x, z: p.z, y: nekoma.heightAt(p.x, p.z), heading: p.heading })
    while (nekoma.near(f.x, f.z).find((n) => n.run === black)!.along < 500 && f.time < 60) f.update(1 / 60, idle)
    expect(f.log.share.advanced).toBeGreaterThan(200)
    expect(f.log.share.advanced).toBeLessThan(300)
    expect(f.log.share.easy).toBeGreaterThan(200)
  })
})
