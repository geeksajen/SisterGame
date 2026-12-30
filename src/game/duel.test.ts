import { beforeEach, describe, expect, it } from 'vitest'
import { AWAY, type Duel, enterRoom, findRoom, HOLD, openRoom, peek, readRoom, ROOM_LINK, type Gear, type Runner, type Wire } from './duel'
import { EVENTS } from './gates'
import { COUNT_IN } from './gate-ride'

/** 放在記憶體裡的房間，代替 Firebase：寫下去，兩邊馬上都收到。 */
class Hub {
  rooms: Record<string, unknown> = {}
  time = 1e12
  private readonly ears = new Set<() => void>()

  wire(me: string) {
    const read = (code: string) => structuredClone(this.rooms[code] ?? null)
    const wire = {
      me, memo: '', tally: '', online: true as boolean, now: () => this.time,
      read: async (code: string) => read(code),
      write: async (code: string, values: Record<string, unknown>) => {
        for (const [path, value] of Object.entries(values)) this.put([code, ...path.split('/').filter(Boolean)], value)
        ;[...this.ears].forEach((tell) => tell())
      },
      watch: (code: string, tell: (room: unknown) => void) => {
        const ear = () => { if (wire.online) tell(read(code)) }
        this.ears.add(ear)
        return () => { this.ears.delete(ear) }
      },
      attend: () => () => {},
    } satisfies Wire
    return wire
  }
  private put(path: string[], value: unknown) {
    let at = this.rooms
    for (const key of path.slice(0, -1)) at = (at[key] ??= {}) as Record<string, unknown>
    if (value === null) delete at[path.at(-1)!]
    else at[path.at(-1)!] = structuredClone(value)
  }
}

const ANNA: Gear = { name: '安娜', outfit: 'courier', board: 'gs', stance: null }
const BEN: Gear = { name: '小班', outfit: 'mint', board: 'all', stance: null }
const START = { x: 0, z: 0, heading: 0 }
const FRAME = 0.1

let hub: Hub, wires: ReturnType<Hub['wire']>[], anna: Duel, ben: Duel
beforeEach(async () => {
  hub = new Hub()
  wires = [hub.wire('a'), hub.wire('b')]
  anna = await openRoom(wires[0], EVENTS[0], ANNA)
  ben = await enterRoom(wires[1], anna.code, BEN)
})
const both = () => [anna, ben]
function start() {
  both().forEach((d) => d.setReady(true))
  both().forEach((d) => d.tick(FRAME))
  both().forEach((d) => d.begin(START))
}
const runner = (more: Partial<Runner> = {}): Runner => ({ x: 0, z: 0, speed: 10, lift: 0, splits: [], marks: '', missed: 0, finished: false, ...more })
/** 每位玩家滑幾秒；沒有寫的人一動也不動，也不傳消息。 */
function pass(seconds: number, ...who: Duel[]) {
  for (let t = 0; t < seconds; t += FRAME) for (const d of who) {
    d.tick(FRAME)
    d.report(FRAME, runner({ z: -t * 10 }))
  }
}
const finish = (d: Duel, ...splits: number[]) => d.report(FRAME, runner({ splits, marks: 'c'.repeat(splits.length - 1), finished: true, speed: 0 }))

describe('房間', () => {
  it('兩個人看得到對方的名字和雪板', () => {
    expect(anna.snapshot()).toMatchObject({ hosting: true, friend: { name: '小班', board: 'all', ready: false } })
    expect(ben.snapshot()).toMatchObject({ hosting: false, friend: { name: '安娜', board: 'gs', ready: false } })
  })
  it('第三個人進不來', async () => {
    await expect(enterRoom(hub.wire('c'), anna.code, BEN)).rejects.toMatchObject({ trouble: 'full' })
  })
  it('重新整理以後回得來', async () => {
    const back = await enterRoom(wires[0], anna.code, ANNA)
    expect(back.snapshot()).toMatchObject({ hosting: true, friend: { name: '小班' } })
  })
  it('客人離開，可以換別人進來；房主離開，房間就關掉', async () => {
    ben.leave()
    expect(anna.snapshot().friend).toBeNull()
    const cat = await enterRoom(hub.wire('c'), anna.code, { ...BEN, name: '小貓' })
    expect(anna.snapshot().friend?.name).toBe('小貓')
    anna.leave()
    expect(cat.snapshot().closed).toBe(true)
    expect(hub.rooms).toEqual({})
    await expect(peek(wires[1], anna.code)).rejects.toMatchObject({ trouble: 'gone' })
  })
  it('太舊的房間和不同版本的房間都不能進', () => {
    const room = hub.rooms[anna.code] as { info: Record<string, unknown> }
    expect(readRoom(room, hub.time + 2 * 864e5)).toBe('gone')
    expect(readRoom({ ...room, info: { ...room.info, version: 99 } }, hub.time)).toBe('version')
    expect(readRoom({ ...room, info: { ...room.info, event: '不存在' } }, hub.time)).toBe('version')
  })
  it('對方亂寫的內容不會讓遊戲壞掉', () => {
    for (const junk of [null, 3, 'x', [], { info: 1 }, { info: {} }]) expect(typeof readRoom(junk, 0)).toBe('string')
    const { info } = hub.rooms[anna.code] as { info: unknown }
    const room = readRoom({ info, guest: 'b', players: { a: 5, b: { name: 9, outfit: {}, board: 'nope' } }, heat: { n: 'x' }, runs: { b: { heat: 1, spot: { t: 'x' }, splits: [300, 200, null], end: { splits: 'x' } } } }, hub.time)
    expect(room).toMatchObject({ heat: null })
    expect(typeof room === 'object' && room.runs.get('b')).toEqual({ heat: 1, spot: null, splits: [3], end: null })
  })
})

describe('房主關掉遊戲', () => {
  /** 關掉以後，伺服器記下時間；同一台裝置再打開時代號和記住的字都還在。 */
  const close = async (me: string, code: string) => {
    const wire = wires[me === 'a' ? 0 : 1]
    wire.online = false
    await wire.write(code, { [`players/${me}/gone`]: hub.time })
  }
  const reopen = () => Object.assign(hub.wire('a'), { memo: wires[0].memo })
  const wait = (seconds: number) => { hub.time += seconds * 1000 }
  /** 客人的畫面跑一下，等他問清楚房主在不在。 */
  const settle = async (d: Duel) => {
    d.tick(FRAME)
    await new Promise((done) => setTimeout(done))
  }
  let room: Duel
  beforeEach(async () => {
    wires[0].memo = ''
    room = await openRoom(wires[0], EVENTS[0], ANNA)
  })

  it(`還沒有人加入，${HOLD} 秒內點自己的連結就回得來，還是房主`, async () => {
    await close('a', room.code)
    wait(HOLD - 1)
    const back = await enterRoom(reopen(), room.code, ANNA)
    expect(back.snapshot()).toMatchObject({ hosting: true, closed: false, holding: null })
    expect(hub.rooms[room.code]).not.toHaveProperty('players.a.gone')
  })
  it('超過時間，誰點連結都說關掉了，房主點的時候順便清掉', async () => {
    await close('a', room.code)
    wait(HOLD)
    await expect(enterRoom(wires[1], room.code, BEN)).rejects.toMatchObject({ trouble: 'gone' })
    await expect(enterRoom(reopen(), room.code, ANNA)).rejects.toMatchObject({ trouble: 'gone' })
    expect(hub.rooms[room.code]).toBeUndefined()
  })
  it('房主不在時朋友先加入：看得到倒數，房主回來就停', async () => {
    await close('a', room.code)
    wait(30)
    const guest = await enterRoom(hub.wire('c'), room.code, BEN)
    expect(guest.snapshot().holding).toBe(HOLD - 30)
    wait(60)
    await settle(guest)
    expect(guest.snapshot()).toMatchObject({ holding: HOLD - 90, closed: false })
    const back = await enterRoom(reopen(), room.code, ANNA)
    expect(back.snapshot()).toMatchObject({ hosting: true, friend: { name: '小班' } })
    expect(guest.snapshot()).toMatchObject({ holding: null, closed: false, friend: { gone: false } })
  })
  it('朋友等到時間數完，房間就關掉', async () => {
    await close('a', room.code)
    const guest = await enterRoom(hub.wire('c'), room.code, BEN)
    wait(HOLD)
    await settle(guest)
    expect(guest.snapshot().closed).toBe(true)
  })
  it(`兩個人都到過，只等 ${AWAY} 秒；房主自己也回不來`, async () => {
    await close('a', anna.code)
    expect(ben.snapshot().holding).toBe(AWAY)
    wires[0].memo = `${anna.code}+`
    wait(AWAY)
    await expect(peek(reopen(), anna.code)).rejects.toMatchObject({ trouble: 'gone' })
    expect(ben.snapshot().closed).toBe(true)
  })
  it('朋友來過又離開，就再等得了兩分鐘', async () => {
    const guest = await enterRoom(hub.wire('c'), room.code, BEN)
    expect(wires[0].memo).toBe(`${room.code}+`)
    guest.leave()
    expect(wires[0].memo).toBe(room.code)
  })
  it('頁面還開著，只是切出去太久才連回來，房間一樣關掉', async () => {
    await close('a', room.code)
    wait(HOLD + 1)
    wires[0].online = true
    await wires[0].write(room.code, {})
    expect(room.snapshot().closed).toBe(true)
    expect(hub.rooms[room.code]).toBeUndefined()
  })
  it('切出去一下就回來，房間還在', async () => {
    await close('a', room.code)
    wait(HOLD - 10)
    wires[0].online = true
    await wires[0].write(room.code, {})
    expect(room.snapshot().closed).toBe(false)
    expect(hub.rooms[room.code]).not.toHaveProperty('players.a.gone')
  })
  it('房主其實已經回來、只是消息還沒到，不會把房間關掉', async () => {
    const wire = hub.wire('c'), guest = await enterRoom(wire, room.code, BEN)
    await close('a', room.code)
    wire.online = false
    wait(AWAY + 5)
    await hub.wire('a').write(room.code, { 'players/a/gone': null })
    await settle(guest)
    expect(guest.snapshot().closed).toBe(false)
  })
  it('再開一間時，把自己上次的房間清掉', async () => {
    const next = await openRoom(wires[0], EVENTS[0], ANNA)
    expect(Object.keys(hub.rooms).sort()).toEqual([anna.code, next.code].sort())
  })
})

describe('房間連結', () => {
  it('從網址或整段訊息裡找得到代號', () => {
    expect(findRoom(`${ROOM_LINK}${anna.code}`)).toBe(anna.code)
    expect(findRoom(`來對戰！\nhttps://example.com/${ROOM_LINK}${anna.code}\n快點`)).toBe(anna.code)
    expect(findRoom(`https://example.com/%23d%3D${anna.code}`)).toBe(anna.code)
  })
  it('不像的不算，朋友的挑戰也不算', () => {
    for (const t of ['', '#d=短', '#c=AAAAAAAAAAAA', `#d=${anna.code}更多`.replace('更多', 'xx')]) expect(findRoom(t)).toBeNull()
  })
})

describe('一起出發', () => {
  it('兩個人都準備好才會叫出發，時間一樣，而且還來得及倒數', () => {
    anna.setReady(true)
    both().forEach((d) => d.tick(FRAME))
    expect(anna.call).toBeNull()
    ben.setReady(true)
    both().forEach((d) => d.tick(FRAME))
    expect(anna.call).toBe(ben.call)
    expect(anna.call! - hub.time).toBeGreaterThan(COUNT_IN * 1000 + 1000)
  })
  it('取消準備或換了雪板，就要重新按', () => {
    anna.setReady(true)
    anna.setReady(false)
    ben.setReady(true)
    ben.dress({ ...BEN, board: 'sl' })
    expect(anna.snapshot()).toMatchObject({ ready: false, friend: { ready: false, board: 'sl' } })
  })
  it('對方斷線時不會出發', () => {
    both().forEach((d) => d.setReady(true))
    void wires[1].write(anna.code, { 'players/b/gone': 5 })
    // 小班還連著，所以馬上會清掉；這裡假裝他真的斷線了
    wires[1].online = false
    void wires[1].write(anna.code, { 'players/b/gone': 5 })
    anna.tick(FRAME)
    expect(anna.call).toBeNull()
  })
})

describe('比賽', () => {
  beforeEach(start)

  it('兩個人都滑完才有結果，兩邊看到的一樣', () => {
    pass(1, anna, ben)
    finish(anna, 10, 20.5)
    expect(anna.snapshot().match).toMatchObject({ settled: false, theirs: null })
    ben.report(FRAME, runner({ splits: [11] }))
    expect(anna.snapshot().match!.passed).toBe(1)
    finish(ben, 11, 20.25)
    expect(anna.snapshot().match).toMatchObject({ settled: true, out: null, mine: { time: 20.5 }, theirs: { time: 20.25 } })
    expect(ben.snapshot().match).toMatchObject({ settled: true, out: null, mine: { time: 20.25 }, theirs: { time: 20.5 } })
  })
  it('再來一場要兩個人都按，上一場的成績不會混進來', () => {
    finish(anna, 10, 20)
    finish(ben, 11, 21)
    anna.setReady(true)
    anna.tick(FRAME)
    expect(anna.call).toBeNull()
    start()
    expect(anna.snapshot().match).toMatchObject({ settled: false, mine: null, theirs: null, passed: 0 })
    finish(anna, 9, 19)
    expect(ben.snapshot().match).toMatchObject({ settled: false, theirs: { time: 19 } })
  })
  it('自己放棄，對方可以滑完', () => {
    ben.giveUp()
    expect(ben.snapshot().match).toMatchObject({ out: 'me', settled: true })
    expect(anna.snapshot().match).toMatchObject({ out: 'friend', settled: true })
  })
  it(`對方 ${AWAY} 秒沒有消息才算棄權`, () => {
    pass(AWAY - 1, anna)
    expect(anna.snapshot().match!.out).toBeNull()
    pass(2, anna)
    expect(anna.snapshot().match!.out).toBe('friend')
    expect(ben.snapshot().match!.out).toBe('me')
  })
  it('切出去一下再回來可以繼續，太久才算棄權', () => {
    pass(1, anna, ben)
    ben.tick(AWAY - 2)
    expect(ben.snapshot().match!.out).toBeNull()
    ben.tick(AWAY + 1)
    expect(ben.snapshot().match!.out).toBe('me')
    expect(anna.snapshot().match!.out).toBe('friend')
  })
  it('自己斷線太久是自己棄權，不會怪對方', () => {
    wires[1].online = false
    for (let t = 0; t < AWAY + 1; t += FRAME) ben.tick(FRAME)
    expect(ben.snapshot().match!.out).toBe('me')
  })
  it('自己先滑完，對方才離開：自己的成績還在', () => {
    finish(anna, 10, 20)
    ben.leave()
    expect(anna.snapshot()).toMatchObject({ friend: null, match: { out: 'friend', settled: true, mine: { time: 20 } } })
  })
  it('都滑完以後才離開，結果不會變成棄權', () => {
    finish(anna, 10, 20)
    finish(ben, 11, 21)
    anna.leave()
    expect(ben.snapshot()).toMatchObject({ closed: true, match: { out: null, settled: true, theirs: { time: 20 } } })
  })
})

describe('連戰比分', () => {
  const heat = (a: number, b: number) => {
    start()
    finish(anna, a)
    finish(ben, b)
  }
  const scores = () => both().map((d) => d.snapshot().score)
  it('兩邊的比分對得起來，平手不加分', () => {
    heat(50, 60)
    expect(scores()).toEqual([{ mine: 1, theirs: 0 }, { mine: 0, theirs: 1 }])
    heat(60, 50)
    heat(50, 50)
    heat(60, 50)
    expect(scores()).toEqual([{ mine: 1, theirs: 2 }, { mine: 2, theirs: 1 }])
  })
  it('還在滑的時候，是前面幾場的比分', () => {
    heat(50, 60)
    start()
    finish(ben, 50)
    expect(scores()[0]).toEqual({ mine: 1, theirs: 0 })
  })
  it('棄權算對方贏；後來兩個人都滑完，就看時間', () => {
    start()
    ben.giveUp()
    expect(scores()).toEqual([{ mine: 1, theirs: 0 }, { mine: 0, theirs: 1 }])
    finish(anna, 60)
    finish(ben, 50)
    expect(scores()).toEqual([{ mine: 0, theirs: 1 }, { mine: 1, theirs: 0 }])
  })
  it('重新載入網頁，比分還在', async () => {
    heat(50, 60)
    anna = await enterRoom(wires[0], anna.code, ANNA)
    expect(anna.snapshot().score).toEqual({ mine: 1, theirs: 0 })
    heat(50, 60)
    expect(scores()).toEqual([{ mine: 2, theirs: 0 }, { mine: 0, theirs: 2 }])
  })
  it('換一個朋友就重新算', async () => {
    heat(50, 60)
    ben.leave()
    ben = await enterRoom(hub.wire('c'), anna.code, BEN)
    heat(60, 50)
    expect(scores()).toEqual([{ mine: 0, theirs: 1 }, { mine: 1, theirs: 0 }])
  })
})
