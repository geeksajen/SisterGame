import { expect, it } from 'vitest'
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
