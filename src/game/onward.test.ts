import { describe, expect, it } from 'vitest'
import { LESSON } from './lesson'
import { loadResort, RESORTS } from './resorts/local'

it('沒選過起點的人，每座雪場都有初級道可以滑，而且不會太短', () => {
  for (const { id } of RESORTS) {
    const { gentlest: { name, choices, drop }, starts } = loadResort(id)
    expect(choices.some((r) => r.level === 'easy'), `${id} ${name}`).toBe(true)
    expect(drop, `${id} ${name}`).toBeGreaterThan(Math.max(...starts.map((s) => s.drop)) * 0.3)
  }
  const { gentlest } = loadResort('naeba')
  expect([gentlest.name, ...gentlest.choices.map((r) => r.level)]).toEqual(['王子第 1 纜車', 'easy'])
})

describe('滑完一趟，接下來去哪裡', () => {
  it('教學的山腳會推薦更高、又有初級道的地方', () => {
    const resort = loadResort(LESSON.resort), start = resort.starts.find((s) => s.id === LESSON.start)!
    const here = resort.docks.find((d) => d.start === start)!, there = resort.onward(here, start, 'easy')!
    expect(there.start.drop).toBeGreaterThan(start.drop * 2)
    expect(there.start.choices.some((r) => r.level === 'easy')).toBe(true)
  })

  it('推薦的一定不是眼前這條，也不是剛滑過的起點，而且是往山上走', () => {
    for (const { id } of RESORTS) {
      const resort = loadResort(id)
      for (const here of resort.docks) for (const from of resort.starts) {
        const there = resort.onward(here, from, 'intermediate')
        if (!there) continue
        expect(there.start === here.start || there.start === from, `${id} ${here.lift.name}`).toBe(false)
        expect(there.start.height).toBeGreaterThan(resort.base + resort.heightAt(there.x, there.z))
      }
    }
  })

  it('照著推薦一直滑，不會只在同一條短坡上繞', () => {
    const resort = loadResort(LESSON.resort), start = resort.starts.find((s) => s.id === LESSON.start)!
    let from = start
    const seen = new Set([from])
    // 每次都假設停在教學的山腳
    for (let i = 0; i < 4; i++) {
      from = resort.onward(resort.docks.find((d) => d.start === start)!, from, 'easy')!.start
      seen.add(from)
    }
    expect(seen.size).toBeGreaterThan(2)
  })
})
