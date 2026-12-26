import { describe, expect, it } from 'vitest'
import { parseSave } from './save'

describe('存檔', () => {
  it('沒有存檔時給預設值', () => {
    expect(parseSave(null)).toEqual({ best: 0, bestDistance: 0, coins: 0, owned: ['courier'], outfit: 'courier', muted: false, jumpMode: 'instant', players: 1 })
  })

  it('存進去的內容讀得回來', () => {
    const save = { best: 500, bestDistance: 300, coins: 42, owned: ['courier', 'mint'], outfit: 'mint', muted: true, jumpMode: 'charge', players: 2 }
    expect(parseSave(JSON.stringify(save))).toEqual(save)
  })

  it('損壞或不合理的內容不會讓遊戲壞掉', () => {
    for (const raw of ['{{{', 'null', '[]', '"x"', '3']) expect(parseSave(raw).outfit).toBe('courier')
    const odd = parseSave('{"coins":-5,"best":"999","owned":["nope",7],"outfit":"bunny","jumpMode":"fly","players":7}')
    expect(odd).toMatchObject({ coins: 0, best: 0, owned: ['courier'], outfit: 'courier', jumpMode: 'instant', players: 1 })
  })
})
