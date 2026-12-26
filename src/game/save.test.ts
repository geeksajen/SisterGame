import { describe, expect, it } from 'vitest'
import { parseSave } from './save'

describe('存檔', () => {
  it('沒有存檔時給預設值', () => {
    expect(parseSave(null)).toEqual({
      best: 0, bestDistance: 0, coins: 0, owned: ['courier'], outfit: 'courier', muted: false, jumpMode: 'instant',
      mode: 'solo', sky: 'dawn', resort: 'naeba', start: '', times: {}, traces: {}, farthest: 0, hud: 'pro', crowd: 'normal',
      board: 'gs', races: {},
    })
  })

  it('存進去的內容讀得回來', () => {
    const save = {
      best: 500, bestDistance: 300, coins: 42, owned: ['courier', 'mint'], outfit: 'mint', muted: true, jumpMode: 'charge',
      mode: 'gates', sky: 'night', resort: 'nekoma', start: 'naeba-x', times: { 'naeba-x': 83.25 },
      traces: { 'naeba-x': [0, 1.5, 3.2, 83.25] }, farthest: 31, hud: 'simple', crowd: 'busy',
      board: 'dh', races: { 'naeba-gs+dh': { time: 61.4, missed: 1, splits: [2.4, 10.05, 61.4] } },
    }
    expect(parseSave(JSON.stringify(save))).toEqual(save)
  })

  it('加入競速練習以前的存檔，原本的紀錄都還在', () => {
    const old = {
      best: 500, bestDistance: 300, coins: 42, owned: ['courier', 'mint'], outfit: 'mint', muted: true, jumpMode: 'charge',
      mode: 'resort', sky: 'night', resort: 'nekoma', start: 'naeba-x', times: { 'naeba-x': 83.25 },
      traces: { 'naeba-x': [0, 1.5, 3.2, 83.25] }, farthest: 31, hud: 'simple', crowd: 'busy',
    }
    expect(parseSave(JSON.stringify(old))).toEqual({ ...old, board: 'gs', races: {} })
  })

  it('損壞或不合理的內容不會讓遊戲壞掉', () => {
    for (const raw of ['{{{', 'null', '[]', '"x"', '3']) expect(parseSave(raw).outfit).toBe('courier')
    const odd = parseSave('{"coins":-5,"best":"999","owned":["nope",7],"outfit":"bunny","jumpMode":"fly","mode":"moon","sky":3,"resort":"moon","start":9,"times":{"a":-1,"b":"x","c":5},"traces":{"a":[0,3,2,9],"b":"x","c":[0,1,2,5],"d":[1,2,3]},"farthest":-3,"hud":"huge","crowd":7,"board":"tray"}')
    expect(odd).toMatchObject({ coins: 0, best: 0, owned: ['courier'], outfit: 'courier', jumpMode: 'instant', mode: 'solo', sky: 'dawn', resort: 'naeba', start: '', times: { c: 5 }, traces: { c: [0, 1, 2, 5] }, farthest: 0, hud: 'pro', crowd: 'normal', board: 'gs' })
  })

  it('競速成績只留合理的：時間愈來愈大，最後一項就是成績', () => {
    const good = { time: 5, missed: 0, splits: [1, 2, 5] }
    const races = {
      good, extra: { ...good, note: 'x' }, empty: null, text: 'x', half: { time: 5, missed: 0 }, back: { ...good, splits: [1, 3, 2, 5] }, start: { ...good, splits: [0, 2, 5] },
      other: { ...good, time: 4 }, minus: { ...good, missed: -1 }, part: { ...good, missed: 0.5 }, words: { ...good, splits: [1, 'x', 5] }, list: [1, 2],
    }
    expect(parseSave(JSON.stringify({ races })).races).toEqual({ good, extra: good })
    for (const bad of [[], 'x', 3, null]) expect(parseSave(JSON.stringify({ races: bad })).races).toEqual({})
  })

  it('舊版存檔的人數會換成對應的玩法', () => {
    expect(parseSave('{"players":2}').mode).toBe('duo')
    expect(parseSave('{"players":1}').mode).toBe('solo')
  })
})
