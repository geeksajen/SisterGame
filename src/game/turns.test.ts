import { expect, test } from 'vitest'
import { KEPT, Turns } from './turns'
const base = { airborne: false, crash: 0, edge: 0, slip: 0, bite: 0 }
const hold = (t: Turns, s: number, o: Partial<typeof base>) => { for (let i = 0; i < s * 60; i++) t.update(1 / 60, { ...base, ...o }) }
test('左右各算一彎，打滑的看得出來', () => {
  const t = new Turns()
  hold(t, 1, { edge: -0.8, bite: -17 })
  hold(t, 1, { edge: 0.8, bite: 17, slip: 0.2 })
  hold(t, 0.2, {})
  expect(t.last.map((v) => [v.side, v.grade])).toEqual([[-1, 'clean'], [1, 'skid']])
  expect(t.last[0].angle).toBeCloseTo(60, 0)
  expect(t.last[0].g).toBeCloseTo(2, 1)
})
test('太短、太淺、飛起來的不算，只留最近幾彎', () => {
  const t = new Turns()
  hold(t, 0.2, { edge: 0.8, bite: 17 }); hold(t, 1, { edge: -0.3, bite: -1 }); hold(t, 1, { edge: 0.8, bite: 17 }); hold(t, 0.3, { airborne: true })
  expect(t.count).toBe(0)
  for (let i = 0; i < 12; i++) hold(t, 0.6, { edge: i % 2 ? 0.8 : -0.8, bite: i % 2 ? 17 : -17 })
  expect(t.last.length).toBe(KEPT)
  expect(t.count).toBe(11)
})
