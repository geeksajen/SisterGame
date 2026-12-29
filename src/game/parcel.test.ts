import { describe, expect, it } from 'vitest'
import { isParcel, labelled, pack, unpack } from './parcel'
import { merge } from './progress'
import { earn, parseSave, type SaveData } from './save'

const save = (patch: Partial<SaveData>): SaveData => ({ ...parseSave(null), ...patch })
const rich = (patch: Partial<SaveData>, coins: number) => save({ ...patch, ...earn(save(patch), coins) })
const TODAY = 9800
const played = labelled(rich({ taught: true, name: '小美', best: 1200, times: { 'naeba-第5高速リフト': 61.5 }, owned: ['courier', 'mint'], outfit: 'mint', lookAt: 5 }, 300), 'line')

describe('從 LINE 帶到瀏覽器的進度', () => {
  it('寫進網址再讀出來，成績、金幣、造型和名字都在', async () => {
    const hash = await pack(played), found = await unpack(hash)
    expect(isParcel(hash)).toBe(true)
    expect(found).toMatchObject({ taught: true, name: '小美', best: 1200, times: played.times, owned: ['courier', 'mint'], outfit: 'mint', coins: 300 })
  })

  it('兩邊都玩過就合在一起，同一個連結打開幾次金幣都不會重複算', async () => {
    const here = labelled(rich({ times: { 'naeba-第5高速リフト': 70, 'nekoma-a': 40 } }, 50), 'safari')
    const once = merge(here, (await unpack(await pack(played)))!, TODAY), twice = merge(once, (await unpack(await pack(played)))!, TODAY)
    expect(once.coins).toBe(350)
    expect(once.times).toEqual({ 'naeba-第5高速リフト': 61.5, 'nekoma-a': 40 })
    expect(twice).toEqual(once)
  })

  it('給金幣記號時不會變多或變少，有了就不再換', () => {
    const guest = rich({}, 80), first = labelled(guest, 'a')
    expect(first.purses).toEqual({ a: [80, 0] })
    expect(labelled(first, 'b')).toBe(first)
  })

  it('影子不帶，網址才不會太長', async () => {
    const times = Object.fromEntries(Array.from({ length: 46 }, (_, i) => [`naeba-第${i}高速リフト+people`, 60 + i * 1.37]))
    const hash = await pack(save({ times, ghosts: { x: 'a'.repeat(5000) } }))
    expect(hash.length).toBeLessThan(2000)
    expect((await unpack(hash))!.ghosts).toEqual({})
  })

  it('不完整或亂寫的連結不會讀進來，帳號和設定也改不到', async () => {
    const hash = await pack(played)
    for (const bad of ['#p=', '#p=abc', hash.slice(0, -8), '#p=<b>', `#p=${'a'.repeat(20000)}`, '#c=abc']) expect(await unpack(bad)).toBeNull()
    const sly = await pack({ ...played, owner: 'someone', muted: true } as SaveData)
    expect(await unpack(sly)).toMatchObject({ owner: '', muted: false })
  })
})
