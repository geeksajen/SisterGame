import { describe, expect, it } from 'vitest'
import { ARRIVE, arriving, rehearse, SHOT } from './entrance'
import { LESSON } from './lesson'
import { loadResort } from './resorts/local'

const resort = loadResort(LESSON.resort), start = resort.starts.find((s) => s.id === LESSON.start)!

describe('首頁的開場', () => {
  it.each([null, 'regular', 'goofy'] as const)('第一次來的人站的起點，看得到人壓彎滑過，不會摔（%s）', (stance) => {
    const { stunt, passes } = rehearse(resort, { run: start.run, along: start.along, heading: 0 }, start, stance)!
    expect(passes.length).toBeGreaterThan(10)
    expect(stunt.shown).toBeGreaterThanOrEqual(0)
    let deepest = 0
    while (!stunt.done) {
      stunt.step(1 / 60)
      expect(stunt.sim.crash).toBeLessThanOrEqual(0)
      expect(stunt.sim.speed).toBeGreaterThan(10)
      deepest = Math.max(deepest, Math.abs(stunt.sim.steer))
    }
    expect(deepest).toBeGreaterThan(0.8)
  })

  it('整段不到四秒，最後停在起點', () => {
    expect(SHOT + ARRIVE).toBeLessThan(4)
    expect(arriving(0).far).toBeGreaterThan(5)
    expect(arriving(ARRIVE)).toEqual({ far: 0, speed: 0 })
    expect(arriving(ARRIVE * 2)).toEqual({ far: 0, speed: 0 })
  })
})
