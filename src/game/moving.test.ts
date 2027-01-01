import { afterEach, describe, expect, it, vi } from 'vitest'
import { labelled } from './parcel'
import { moveIn, splitMove, unwrap, wrap } from './moving'
import { earn, parseSave, type SaveData } from './save'

const save = (patch: Partial<SaveData>): SaveData => ({ ...parseSave(null), ...patch })
const rich = (patch: Partial<SaveData>, coins: number) => save({ ...patch, ...earn(save(patch), coins) })
const TODAY = 9800
const old = labelled(rich({ taught: true, name: '小美', times: { 'naeba-第5高速リフト': 61.5 }, traces: { 'naeba-第5高速リフト': [0, 30, 61.5] }, ghosts: { 'naeba-第5高速リフト': 'abc' }, owned: ['courier', 'mint'], outfit: 'mint', muted: true }, 300), 'old')
const carry = async (from: SaveData) => (await unwrap(splitMove(await wrap(from, 'zh'))!.code))!
afterEach(() => { vi.unstubAllGlobals() })

describe('從舊網址搬到新網址', () => {
  it('沒在新網址玩過就整份照舊的，影子和設定也在', async () => {
    expect(moveIn(null, await carry(old), 'new', TODAY)).toEqual(old)
  })

  it('兩邊都玩過就合在一起，來幾次金幣都不會重複算', async () => {
    const here = rich({ times: { 'naeba-第5高速リフト': 70, 'nekoma-a': 40 } }, 50)
    const once = moveIn(here, await carry(old), 'new', TODAY)
    expect(once).toMatchObject({ coins: 350, times: { 'naeba-第5高速リフト': 61.5, 'nekoma-a': 40 }, ghosts: old.ghosts, muted: false })
    expect(moveIn(once, await carry(old), 'other', TODAY)).toEqual(once)
  })

  it('登入過的人在新網址要重新登入，進度先帶著', async () => {
    expect(moveIn(null, await carry({ ...old, owner: 'someone', nudged: true }), 'new', TODAY)).toMatchObject({ owner: '', nudged: false, coins: 300 })
  })

  it('後面接著的朋友連結留著', async () => {
    const hash = await wrap(old, 'ja')
    expect(splitMove(hash)!.rest).toBe('')
    for (const rest of ['#d=ABC123', '#s=23456789', '#duel']) expect(splitMove(hash + rest)!.rest).toBe(rest)
    expect(splitMove('#d=ABC123')).toBeNull()
  })

  it('不會壓縮的舊瀏覽器也帶得走', async () => {
    vi.stubGlobal('CompressionStream', undefined)
    const hash = await wrap(old, 'zh')
    expect(hash).toMatch(/^#m=zh\.r/)
    expect(await unwrap(splitMove(hash)!.code)).toEqual(old)
  })

  it('太長時不帶影子，成績還在', async () => {
    let seed = 1
    const noise = () => Array.from({ length: 1500 }, () => String.fromCharCode(97 + (seed = (seed * 48271) % 2147483647) % 26)).join('')
    const ghosts = Object.fromEntries(Array.from({ length: 80 }, (_, i) => [`naeba-${i}`, noise()]))
    const moved = await carry({ ...old, ghosts })
    expect(moved.ghosts).toEqual({})
    expect(moved.times).toEqual(old.times)
  })

  it('壞掉的網址不會讀進來', async () => {
    const { code } = splitMove(await wrap(old, 'zh'))!
    for (const bad of ['z', 'zabc', 'rabc', code.slice(0, -8), `z${'a'.repeat(70000)}`]) expect(await unwrap(bad)).toBeNull()
  })
})
