import { describe, expect, it } from 'vitest'
import { BOARDS, boardsOf, findBoard } from './carve'
import { earn, hasCarved, isUndecided, parseSave, pay, recordKey, stanceOn, takeBoard } from './save'

describe('存檔', () => {
  it('沒有存檔時給預設值', () => {
    expect(parseSave(null)).toEqual({
      best: 0, bestDistance: 0, coins: 0, owned: ['courier'], outfit: 'courier', muted: false, jumpMode: 'instant',
      taught: false, mode: 'solo', sky: 'dawn', resort: 'naeba', start: '', times: {}, traces: {}, farthest: 0, finds: [], hud: 'pro', crowd: 'normal',
      board: 'gs', spare: 'all', picked: false, stance: 'regular', races: {}, streak: { day: 0, count: 0 }, shadow: true, oneHand: true, hand: 'left', ghosts: {}, name: '', challenge: '', shelved: false, tries: 0,
      purses: {}, purse: '', owner: '', lookAt: 0, nudged: false, glances: 0, mapHints: 0, medals: {}, deeds: {}, admired: 0, viewed: [], groups: [],
    })
  })

  it('存進去的內容讀得回來', () => {
    const save = {
      best: 500, bestDistance: 300, coins: 42, owned: ['courier', 'mint'], outfit: 'mint', muted: true, jumpMode: 'charge',
      taught: true, mode: 'gates', sky: 'night', resort: 'nekoma', start: 'naeba-x', times: { 'naeba-x': 83.25 },
      traces: { 'naeba-x': [0, 1.5, 3.2, 83.25] }, farthest: 31, finds: ['nekoma-x'], hud: 'simple', crowd: 'busy',
      board: 'hh', spare: 'dh', picked: true, stance: 'goofy', races: { 'naeba-gs+dh': { time: 61.4, missed: 1, splits: [2.4, 10.05, 61.4], marks: 'cm' } }, streak: { day: 9857, count: 3 },
      shadow: false, oneHand: false, hand: 'right', ghosts: { 'naeba-gs+dh': 'BAb-_9a' }, name: '小美', challenge: 'BAx-_7a', shelved: true, tries: 3,
      purses: { a1: [150, 150], b2: [42, 0] }, purse: 'a1', owner: 'winter', lookAt: 1798000000000, nudged: true, glances: 1, mapHints: 2,
      medals: { daily: [2, 1798000000000] }, deeds: { streak: 7 }, admired: 1, viewed: ['fox'], groups: [{ id: 'K7Q4MX2P', name: '週末滑雪團', seen: 1408 }],
    }
    expect(parseSave(JSON.stringify(save))).toEqual(save)
  })

  it('徽章壞掉的不收，不認得的留著', () => {
    expect(parseSave('{"medals":{"first":[1,5],"future":[2,9],"spin":[0,1],"king":"x","soak":[1.5,2]},"deeds":{"run":1,"spin":-1,"streak":"9"}}')).toMatchObject({ medals: { first: [1, 5], future: [2, 9] }, deeds: { run: 1 } })
  })

  it('加入帳號以前的存檔，花掉的金幣從買過的造型算，剩下的不變', () => {
    const save = parseSave('{"coins":42,"owned":["courier","mint","sakura"]}')
    expect(save).toMatchObject({ coins: 42, purses: { '': [492, 450] } })
    expect(earn(save, 8).coins).toBe(50)
    expect(pay(save, 40)).toEqual({ coins: 2, purses: { '': [492, 490] } })
    expect(parseSave('{"coins":9,"purses":{"a":[5,-1],"b":"x","c":[7,2]}}')).toMatchObject({ coins: 5, purses: { c: [7, 2] } })
  })

  it('加入競速練習以前的存檔，原本的紀錄都還在', () => {
    const old = {
      best: 500, bestDistance: 300, coins: 42, owned: ['courier', 'mint'], outfit: 'mint', muted: true, jumpMode: 'charge',
      mode: 'resort', sky: 'night', resort: 'nekoma', start: 'naeba-x', times: { 'naeba-x': 83.25 },
      traces: { 'naeba-x': [0, 1.5, 3.2, 83.25] }, farthest: 31, hud: 'simple', crowd: 'busy',
    }
    expect(parseSave(JSON.stringify(old))).toEqual({ ...old, taught: true, board: 'gs', spare: 'all', picked: false, stance: 'regular', races: {}, streak: { day: 0, count: 0 }, shadow: true, oneHand: true, hand: 'left', ghosts: {}, name: '', challenge: '', shelved: false, tries: 0, purses: { '': [192, 150] }, purse: '', owner: '', lookAt: 0, nudged: false, glances: 0, mapHints: 0, finds: [], medals: {}, deeds: {}, admired: 0, viewed: [], groups: [] })
  })

  it('加入教學以前就玩過的人不用從頭教，沒玩過的才要', () => {
    const race = { time: 5, missed: 0, splits: [1, 5] }
    for (const played of [{ best: 500 }, { coins: 3 }, { times: { 'naeba-x': 83.25 } }, { races: { 'naeba-gs+sl': race } }, { owned: ['courier', 'mint'] }]) {
      expect(parseSave(JSON.stringify(played)).taught, JSON.stringify(played)).toBe(true)
    }
    for (const fresh of [{}, { muted: true, sky: 'night' }, { best: -5, times: { a: 'x' } }]) expect(parseSave(JSON.stringify(fresh)).taught).toBe(false)
    // 在設定按過「重新看教學」，紀錄再多也要教
    expect(parseSave('{"best":500,"taught":false}').taught).toBe(false)
    expect(parseSave('{"best":500,"taught":"no"}').taught).toBe(true)
  })

  it('還沒選過雙板或單板的人問一次，以前玩過的也是；選過或在滑單板的不問', () => {
    for (const asked of [null, '{}', '{"taught":true,"hud":"simple","times":{"naeba-x":83.25}}', '{"board":"sl","spare":"all"}', '{"picked":"yes"}']) expect(isUndecided(parseSave(asked)), String(asked)).toBe(true)
    for (const settled of ['{"picked":true}', '{"taught":true,"board":"all","spare":"gs"}']) expect(isUndecided(parseSave(settled)), settled).toBe(false)
  })

  it('面板預設是專業；自己選了簡潔的不變', () => {
    expect(parseSave('{}').hud).toBe('pro')
    expect(parseSave('{"coins":3}').hud).toBe('pro')
    expect(parseSave('{"hud":"pro"}').hud).toBe('pro')
    expect(parseSave('{"coins":3,"hud":"simple"}').hud).toBe('simple')
  })

  it('以前雪場可以選競速，那時的存檔照樣讀得出來', () => {
    const old = { mode: 'gates', resort: 'nekoma', times: { 'naeba-x': 83.25 }, board: 'sl', races: { 'naeba-gs+sl': { time: 5, missed: 0, splits: [1, 5], marks: 'c' } } }
    const read = parseSave(JSON.stringify({ ...old, handling: 'race' }))
    expect(read).toMatchObject(old)
    expect(read).not.toHaveProperty('handling')
  })

  it('損壞或不合理的內容不會讓遊戲壞掉', () => {
    for (const raw of ['{{{', 'null', '[]', '"x"', '3']) expect(parseSave(raw).outfit).toBe('courier')
    const odd = parseSave('{"coins":-5,"best":"999","owned":["nope",7],"outfit":"bunny","jumpMode":"fly","mode":"moon","sky":3,"resort":"moon","start":9,"times":{"a":-1,"b":"x","c":5},"traces":{"a":[0,3,2,9],"b":"x","c":[0,1,2,5],"d":[1,2,3]},"farthest":-3,"hud":"huge","crowd":7,"handling":"wild","board":"tray","spare":"dh","stance":"sideways"}')
    expect(odd).toMatchObject({ coins: 0, best: 0, owned: ['courier'], outfit: 'courier', jumpMode: 'instant', mode: 'solo', sky: 'dawn', resort: 'naeba', start: '', times: { c: 5 }, traces: { c: [0, 1, 2, 5] }, farthest: 0, hud: 'pro', crowd: 'normal', board: 'gs', spare: 'all', stance: 'regular' })
  })

  it('雙板和單板各記得上次用的板，切換時換回來', () => {
    let save = parseSave('{"board":"dh"}')
    const switchTo = () => { save = { ...save, ...takeBoard(save, save.spare) } }, pick = (id: 'sl' | 'hh') => { save = { ...save, ...takeBoard(save, id) } }
    expect([save.board, save.spare, stanceOn(save.board, save.stance)]).toEqual(['dh', 'all', null])
    switchTo()
    expect([save.board, save.spare, stanceOn(save.board, save.stance)]).toEqual(['all', 'dh', 'regular'])
    pick('hh')
    expect([save.board, save.spare]).toEqual(['hh', 'dh'])
    switchTo()
    pick('sl')
    expect([save.board, save.spare]).toEqual(['sl', 'hh'])
    // 直接選另一種運動的板也一樣，例如接受朋友的挑戰
    pick('hh')
    expect([save.board, save.spare]).toEqual(['hh', 'sl'])
    // 存檔裡的兩塊板一定不同種
    for (const { id, sport } of BOARDS) {
      const { board, spare } = parseSave(JSON.stringify({ board: id, spare: id }))
      expect(board).toBe(id)
      expect(BOARDS.find((b) => b.id === spare)!.sport).not.toBe(sport)
    }
  })

  it('雪場成績依人潮分開記；舊存檔裡用競速滑的留著，不會弄丟', () => {
    expect(recordKey('naeba-x', false)).toBe('naeba-x')
    expect(recordKey('naeba-x', true)).toBe('naeba-x+people')
    const keys = ['naeba-x', 'naeba-x+people', ...BOARDS.flatMap(({ id }) => [`naeba-x+${id}`, `naeba-x+people+${id}`])]
    const times = Object.fromEntries(keys.map((k, i) => [k, i + 1]))
    expect(parseSave(JSON.stringify({ times })).times).toEqual(times)
  })

  it('競速滑過一趟，就不用再提醒按鍵', () => {
    const save = parseSave(null)
    expect(hasCarved(save)).toBe(false)
    expect(hasCarved({ ...save, times: { [recordKey('naeba-x', true)]: 60 } })).toBe(false)
    expect(hasCarved({ ...save, times: { 'naeba-x+people+dh': 60 } })).toBe(true)
    const raced = { ...save, races: { 'naeba-gs+sl': { time: 5, missed: 0, splits: [1, 5], marks: '' } } }
    expect([hasCarved(raced), hasCarved(raced, [findBoard('sl')]), hasCarved(raced, [findBoard('dh')]), hasCarved(raced, [findBoard('psl')])]).toEqual([true, true, false, false])
    expect([hasCarved(raced, boardsOf('ski')), hasCarved(raced, boardsOf('board'))]).toEqual([true, false])
  })

  it('競速成績只留合理的：時間愈來愈大，最後一項就是成績', () => {
    const good = { time: 5, missed: 0, splits: [1, 2, 5], marks: '' }
    const races = {
      good, extra: { ...good, note: 'x' }, empty: null, text: 'x', half: { time: 5, missed: 0 }, back: { ...good, splits: [1, 3, 2, 5] }, start: { ...good, splits: [0, 2, 5] },
      other: { ...good, time: 4 }, minus: { ...good, missed: -1 }, part: { ...good, missed: 0.5 }, words: { ...good, splits: [1, 'x', 5] }, list: [1, 2],
    }
    expect(parseSave(JSON.stringify({ races })).races).toEqual({ good, extra: good })
    // 每一門的記號對不上就不要，成績還是留著
    for (const marks of [undefined, 'c', 'ccc', 'cx', 7]) expect(parseSave(JSON.stringify({ races: { a: { ...good, marks } } })).races).toEqual({ a: good })
    for (const streak of [undefined, null, 'x', { day: -4, count: 'x' }]) expect(parseSave(JSON.stringify({ streak })).streak).toEqual({ day: 0, count: 0 })
    for (const bad of [[], 'x', 3, null]) expect(parseSave(JSON.stringify({ races: bad })).races).toEqual({})
  })

  it('影子的內容不像挑戰碼就丟掉', () => {
    expect(parseSave(JSON.stringify({ ghosts: { a: 'AbC-_9', b: 3, c: '<b>', d: '', e: null, f: 'x'.repeat(20000) } })).ghosts).toEqual({ a: 'AbC-_9' })
    for (const bad of ['x', 3, null, [1, 2]]) expect(parseSave(JSON.stringify({ ghosts: bad })).ghosts).toEqual({})
    for (const bad of ['<b>', 3, null, 'x'.repeat(20000)]) expect(parseSave(JSON.stringify({ challenge: bad })).challenge).toBe('')
    for (const bad of ['yes', 1, null]) expect(parseSave(JSON.stringify({ shelved: bad })).shelved).toBe(false)
    for (const bad of ['3', -1, null]) expect(parseSave(JSON.stringify({ tries: bad })).tries).toBe(0)
  })

  it('名字太長或有奇怪的字，讀檔時就整理好', () => {
    expect(parseSave(JSON.stringify({ name: '  一二三四五六七八九十甲乙丙\n' })).name).toBe('一二三四五六七八九十甲乙')
    for (const bad of [3, null, ['x']]) expect(parseSave(JSON.stringify({ name: bad })).name).toBe('')
  })

  it('舊版存檔的人數會換成對應的玩法', () => {
    expect(parseSave('{"players":2}').mode).toBe('duo')
    expect(parseSave('{"players":1}').mode).toBe('solo')
  })
})
