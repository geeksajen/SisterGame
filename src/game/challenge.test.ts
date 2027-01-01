import { describe, expect, it } from 'vitest'
import { BitReader, BitWriter } from './bits'
import { BOARDS, boardsOf } from './carve'
import { idle, open, ride } from './carve-bot'
import { cleanName, findChallenge, LINK, markOf, outcome, pending, readChallenge, resortOf, SOMEONE, startOf, weakest, writeChallenge, type Challenge } from './challenge'
import { EDITION } from './daily'
import { FreeRide } from './freeride'
import { NOVICE, race } from './gate-bot'
import { EVENTS, layTrack } from './gates'
import { Ghost, Recorder, readRoute, writeRoute, type Route } from './ghost'
import { homeOf, LESSON } from './lesson'
import { OUTFITS } from './outfits'
import { loadResort, RESORTS } from './resorts/local'
import { traceOf } from './ride-log'
import { parseSave } from './save'

const again = (route: Route) => {
  const to = new BitWriter()
  writeRoute(to, route)
  return readRoute(new BitReader(to.toString()))
}
const hundredths = (t: number) => Math.round(t * 100) / 100

/** 假人真的滑一趟，做成挑戰。 */
const [event] = EVENTS, track = layTrack(loadResort(event.resort), event)
const { ride: done } = race(track, 'gs', NOVICE)
const splits = done.splits.map(hundredths)
const sample: Challenge = {
  name: '小美', outfit: 'mint', board: 'gs', stance: null, course: { event: event.id }, time: splits.at(-1)!, missed: done.missed, splits, marks: done.marks, route: again(done.log.recorder.route!),
}
const code = writeChallenge(sample)

describe('把數字寫成網址用的字', () => {
  it('寫進去的數字，讀出來都一樣', () => {
    const lists = [[], [0], [0, 0, 0, 0], [1, -1, 2, -2, 3], [100000, -99999, 0, 5], Array.from({ length: 300 }, (_, i) => Math.round(Math.sin(i) * 40) + 0)]
    const to = new BitWriter()
    lists.forEach((list) => to.series(list))
    to.raw(5, 3)
    const text = to.toString(), from = new BitReader(text)
    expect(text).toMatch(/^[\w-]*$/)
    for (const list of lists) expect(from.series(list.length).map((v) => v + 0)).toEqual(list)
    expect(from.raw(3)).toBe(5)
  })

  it('放不下的數字和讀到底都會說出來，不會默默寫錯', () => {
    for (const bad of [8, -1, 1.5, NaN]) expect(() => new BitWriter().raw(bad, 3)).toThrow(RangeError)
    expect(() => new BitReader('AB').raw(13)).toThrow(RangeError)
    expect(() => new BitReader('A?').raw(12)).toThrow(RangeError)
  })
})

describe('影子', () => {
  it('更新率不同，記下來的位置還是在同樣的時刻', () => {
    const at = (t: number) => [Math.sin(t) * 20, t * -15, 0] as const
    const slow = new Recorder(), quick = new Recorder()
    for (let i = 0; i <= 300; i++) slow.add(i / 30, ...at(i / 30))
    for (let i = 0; i <= 1440; i++) quick.add(i / 144, ...at(i / 144))
    expect(slow.route!.x.length).toBe(51)
    slow.route!.x.forEach((x, i) => {
      expect(Math.abs(x - at(i * 0.2)[0])).toBeLessThan(0.02)
      expect(Math.abs(quick.route!.x[i] - x)).toBeLessThan(0.02)
    })
  })

  it('重播時和本人滑的幾乎一樣：位置、方向和身體傾斜', () => {
    const { route } = sample, ghost = new Ghost(route), seen: number[][] = []
    race(track, 'gs', NOVICE, { watch: (r) => { if (!r.finished && r.countdown <= 0) seen.push([r.time, r.x, r.z, r.heading, r.speed, r.bite]) } })
    let turn = 0, bite = 0
    for (const [t, x, z, heading, speed, push] of seen) {
      const now = ghost.seek(t)
      expect(Math.hypot(now.x - x, now.z - z)).toBeLessThan(0.3)
      if (speed < 5) continue
      turn += Math.abs(Math.sin(now.heading - heading)) / seen.length
      if (Math.abs(push) > 8 && Math.abs(now.bite) > 8) bite += Math.sign(push) === Math.sign(now.bite) ? 1 : -1
    }
    expect(turn).toBeLessThan(0.04)
    expect(bite).toBeGreaterThan(200)
  })

  it('滑完以後慢慢停在終點後面，不會消失或亂跑', () => {
    const { route } = sample, ghost = new Ghost(route), end = (route.x.length - 1) * route.gap
    const line = { ...ghost.seek(end) }, stopped = { ...ghost.seek(end + 6) }
    expect(line.still).toBe(false)
    expect(stopped.still).toBe(true)
    expect(Math.hypot(stopped.x - line.x, stopped.z - line.z)).toBeLessThan(45)
    expect(ghost.seek(end + 60)).toMatchObject({ x: stopped.x, z: stopped.z })
  })

  it('被帶回滑道時直接換位置，不會咻一下飛過去', () => {
    const route: Route = { gap: 0.2, x: [0, 1, 2, 90, 91, 92], z: [0, 0, 0, 0, 0, 0], lift: [0, 0, 0, 0, 0, 0] }, ghost = new Ghost(route)
    for (let t = 0; t < 1; t += 0.01) {
      const { x, speed } = ghost.seek(t)
      expect(x < 2.6 || x > 89.4).toBe(true)
      expect(speed).toBeLessThan(10)
    }
  })

  it('跳起來的高度也會留著', () => {
    const lift = [0, 0, 1.2, 2.5, 1.1, 0, 0, 0.4, 0], route: Route = { gap: 0.4, x: lift.map((_, i) => i * 8), z: lift.map((_, i) => -i), lift }
    expect(again(route).lift).toEqual(lift)
    expect(new Ghost(route).seek(1.2).lift).toBeCloseTo(2.5)
  })

  it('滑得久就記得疏一點，久到不像話就不留', () => {
    const long = (seconds: number) => {
      const r = new Recorder()
      for (let t = 0; t <= seconds; t += 0.1) r.add(t, t * 3, t * -2, 0)
      return r.route
    }
    expect(long(60)!.gap).toBeCloseTo(0.2)
    expect(long(300)!.gap).toBeCloseTo(0.6)
    expect(long(300)!.x.length).toBeLessThanOrEqual(500)
    expect(long(1200)).toBeNull()
    expect(new Recorder().route).toBeNull()
  })
})

describe('挑戰', () => {
  it('寫成一串字再讀回來，內容都一樣，而且短到貼得進聊天軟體', () => {
    expect(readChallenge(code)).toEqual(sample)
    expect(code).toMatch(/^[\w-]+[a-z]$/)
    expect(code.length).toBeLessThan(700)
  })

  it('每日賽道只寫日期；日期一樣但賽道改過了，就說不一樣', () => {
    const daily: Challenge = { ...sample, course: { event: 'daily-9857' } }, text = writeChallenge(daily)
    expect(readChallenge(text)).toEqual(daily)
    expect(resortOf(daily)).toBe('nekoma')
    // 種類後面 4 個位元是賽道的版本
    const other = (edition: number) => {
      const from = new BitReader(text), to = new BitWriter()
      to.raw(from.raw(6), 6)
      to.raw(from.raw(2), 2)
      from.raw(4)
      to.raw(edition, 4)
      // 日期之後再抄 2 個位元，剛好湊滿 5 個字
      to.raw(from.raw(18), 18)
      return readChallenge(to.toString() + text.slice(to.toString().length))
    }
    expect(other(EDITION)).toEqual(daily)
    expect(other(EDITION + 1)).toBe('newer')
  })

  it('雪場自由滑也可以：放鬆和競速都行', () => {
    const resort = loadResort('naeba'), start = resort.starts.find((s) => s.name === '第 4 雙人纜椅')!
    const easy = new FreeRide(resort, start, 'instant'), carving = open(resort, start, 'sl')
    while (!easy.finished) easy.update(1 / 60, { ...idle, jump: Math.floor(easy.time) % 5 === 0 })
    ride(carving, 200)
    for (const [f, board, crowded] of [[easy, null, true], [carving, 'sl', false]] as const) {
      const challenge: Challenge = {
        name: '爸爸', outfit: 'bear', board, stance: null, course: { resort: 'naeba', start: markOf(start.id), crowded },
        time: hundredths(f.finishTime!), missed: 0, splits: [], marks: '', route: again(f.log.recorder.route!),
      }
      const text = writeChallenge(challenge)
      expect(readChallenge(text)).toEqual(challenge)
      expect(text.length).toBeLessThan(1900)
    }
    expect(Math.max(...easy.log.recorder.route!.lift)).toBeGreaterThan(0.8)
  })

  it('單板會寫哪塊板、哪隻腳在前；放鬆也看得出是單板', () => {
    const easy: Challenge = { ...sample, board: null, missed: 0, splits: [], marks: '', time: hundredths(done.finishTime!), course: { resort: 'nekoma', start: 1, crowded: false } }
    for (const stance of ['regular', 'goofy'] as const) {
      for (const run of [{ ...easy, stance }, ...boardsOf('board').map((b) => ({ ...sample, board: b.id, stance }))]) expect(readChallenge(writeChallenge(run))).toEqual(run)
    }
    // 板和站法對不起來就不收
    expect(readChallenge(writeChallenge({ ...sample, stance: 'goofy' }))).toBe('broken')
    expect(readChallenge(writeChallenge({ ...sample, board: 'hh' }))).toBe('broken')
  })

  it('加上單板以前做的挑戰和影子還讀得出來', () => {
    const still = [0, 0, 0, 0, 0, 0]
    expect(readChallenge('BFMDFm4JChuWwj-e-jgAr4CCi4K8QDQAAF_QAEAACfzgAAAAAAYn6a')).toEqual({
      name: '小美', outfit: 'mint', board: 'gs', stance: null, course: { event: 'naeba-gs' }, time: 7.02, missed: 1, splits: [2.4, 7.02], marks: '',
      route: { gap: 0.4, x: [0, 1.5, 3, 4.5, 6, 7.5], z: [0, -6, -12, -18, -24, -30], lift: still },
    })
    expect(readChallenge('BtFvqp-AAHoxgAAaQAACAaAAAv_AAEAAB_0AAAARzEov22Ja')).toEqual({
      name: SOMEONE, outfit: 'courier', board: null, stance: null, course: { resort: 'naeba', start: 43679, crowded: true }, time: 2.1, missed: 0, splits: [], marks: '',
      route: { gap: 0.4, x: [0, 2, 4, 6, 8, 10], z: [0, 3, 6, 9, 12, 15], lift: [0, 0, 1.2, 0.8, 0, 0] },
    })
  })

  it('加上每一門過得怎樣以前做的挑戰還讀得出來', () => {
    expect(readChallenge('CFMDKliCQoblsI_nvo4AK-AgouCvEA0AABf0ABAAAn84AAAAAASUta')).toMatchObject({ name: '小美', board: 'hh', stance: 'goofy', time: 7.02, missed: 1, splits: [2.4, 7.02], marks: '' })
    // 沒有記到的，寫進去也是空的；MISS 的數目對不起來就不收
    expect(readChallenge(writeChallenge({ ...sample, marks: '' }))).toEqual({ ...sample, marks: '' })
    expect(sample.marks).toHaveLength(splits.length - 1)
    expect(readChallenge(writeChallenge({ ...sample, marks: sample.marks.replace('c', 'm') }))).toBe('broken')
  })

  it('少一個字、錯一個字都看得出來，不會讓遊戲出錯', () => {
    for (let i = 0; i < code.length - 1; i++) {
      expect(typeof readChallenge(code.slice(0, i)), `只剩 ${i} 個字`).toBe('string')
      const wrong = code.slice(0, i) + (code[i] === 'Q' ? 'R' : 'Q') + code.slice(i + 1)
      expect(typeof readChallenge(wrong), `第 ${i} 個字錯了`).toBe('string')
    }
    for (const junk of ['', '?', 'A', 'hello', '一二三', '-'.repeat(900), 'z'.repeat(900), 'B'.repeat(900)]) expect(typeof readChallenge(junk), junk).toBe('string')
  })

  it('不合理的成績不收', () => {
    const bad: Partial<Challenge>[] = [
      { time: sample.time - 10 }, { splits: splits.map((t, i) => (i === 3 ? 1 : t)) }, { splits: [] }, { missed: sample.missed + 3 }, { board: null },
      { route: { ...sample.route, x: sample.route.x.slice(0, 50), z: sample.route.z.slice(0, 50), lift: sample.route.lift.slice(0, 50) } },
    ]
    for (const change of bad) expect(readChallenge(writeChallenge({ ...sample, ...change })), JSON.stringify(Object.keys(change))).toBe('broken')
  })

  it('新版遊戲做的、或賽道已經拿掉的，會分開說明', () => {
    expect(readChallenge('F' + code.slice(1))).toBe('newer')
    expect(readChallenge(writeChallenge({ ...sample, course: { event: 'moon-gs' } }))).toBe('gone')
    expect(readChallenge(writeChallenge({ ...sample, board: 'tray' as 'gs' }))).toBe('gone')
    // 造型不認得沒關係，換成預設的
    expect(readChallenge(writeChallenge({ ...sample, outfit: 'dragon' }))).toMatchObject({ outfit: 'courier', name: '小美' })
  })

  it('整則訊息貼上也找得到，網址被斷行也沒關係', () => {
    const link = `https://example.com/snow/${LINK}${code}`
    const broken = link.replace(/.{70}/g, '$&\n')
    const encoded = link.replace('#', '%23').replace('=', '%3D')
    for (const text of [code, link, encoded, `我滑出 31.42 秒，換你來挑戰！\n${link}`, `${link} 快點來`, `打開遊戲貼上這串：\n${code}\n加油`, broken, `${LINK}${code}`]) {
      expect(findChallenge(text), text.slice(0, 40)).toEqual(sample)
    }
    for (const text of ['', '今天天氣很好', 'https://example.com/?q=1', 'x'.repeat(50)]) expect(findChallenge(text)).toBeNull()
    expect(findChallenge(link.slice(0, -20))).toBe('broken')
  })

  it('剛打開的連結優先，不然就接著上次還沒比完的', () => {
    const other = writeChallenge({ ...sample, name: '爸爸' })
    expect(pending(LINK + code, other)?.name).toBe('小美')
    for (const hash of ['', '#', '#about', LINK, LINK + code.slice(9)]) expect(pending(hash, other)?.name, hash).toBe('爸爸')
    expect(pending('', '')).toBeNull()
    expect(pending('', 'AAAA')).toBeNull()
  })

  it('有人挑戰時，首頁就是比賽的那座雪場', () => {
    const fresh = parseSave(null), save = { ...fresh, taught: true, resort: 'nekoma' as const }
    const ride: Challenge = { ...sample, board: null, splits: [], marks: '', course: { resort: 'nekoma', start: 1, crowded: false } }
    expect([homeOf(fresh, null), homeOf(save, null), homeOf(save, sample), homeOf(fresh, ride)]).toEqual([LESSON.resort, 'nekoma', event.resort, 'nekoma'])
    expect([resortOf(sample), resortOf(ride)]).toEqual([event.resort, 'nekoma'])
  })

  it('自由滑的挑戰找得到同一個起點；雪場不對或起點不在了就是沒有', () => {
    const naeba = loadResort('naeba'), nekoma = loadResort('nekoma')
    for (const start of naeba.starts) {
      const ride: Challenge = { ...sample, course: { resort: 'naeba', start: markOf(start.id), crowded: true } }
      expect(startOf(ride, naeba)).toBe(start)
      expect(startOf(ride, nekoma)).toBeNull()
    }
    expect(startOf({ ...sample, course: { resort: 'naeba', start: 0, crowded: true } }, naeba)).toBeNull()
    expect(startOf(sample, naeba)).toBeNull()
  })

  it('輸贏算到百分之一秒，差不到一秒是差一點', () => {
    expect([outcome(31.41, 31.42), outcome(31.42, 31.42), outcome(31.421, 31.42), outcome(31.43, 31.42), outcome(32.42, 31.42), outcome(32.43, 31.42)])
      .toEqual(['won', 'tied', 'tied', 'close', 'close', 'lost'])
  })

  it('說得出輸在哪幾門', () => {
    const steady = Array.from({ length: 12 }, (_, i) => (i + 1) * 2)
    // 第 6 門卡住 1.5 秒，其他地方一樣快
    const stuck = steady.map((t, i) => t + (i >= 5 ? 1.5 : 0)), worst = weakest(stuck, steady)!
    expect(worst.seconds).toBeCloseTo(1.5)
    expect(worst.from).toBeLessThanOrEqual(6)
    expect(worst.to).toBeGreaterThanOrEqual(6)
    // 一直比較快、旗門數不同，就說不出來
    expect(weakest(steady, stuck)).toBeNull()
    expect(weakest(steady, steady)).toBeNull()
    expect(weakest(stuck, steady.slice(1))).toBeNull()
  })

  it('從影子的路線算出來的分段時間，和本人記下來的差不多', () => {
    const resort = loadResort('naeba'), start = resort.starts.find((s) => s.name === '第 4 雙人纜椅')!, f = open(resort, start, 'gs')
    ride(f, 200)
    const trace = traceOf(again(f.log.recorder.route!), f.finishTime!, resort)
    expect(trace.length).toBe(f.log.marks.length + 1)
    expect(trace.at(-1)).toBe(f.finishTime)
    f.log.marks.forEach((t, i) => expect(Math.abs(trace[i] - t), `第 ${i} 段`).toBeLessThan(0.5))
  })

  it('名字只留看得到的字，太長就切掉，沒寫就叫朋友', () => {
    expect(cleanName('  小  美\n\u202e\u0000 ')).toBe('小 美')
    expect([...cleanName('一二三四五六七八九十甲乙丙丁')]).toHaveLength(12)
    expect(cleanName('⛷️⛷️')).toContain('⛷')
    const named = (name: string) => (readChallenge(writeChallenge({ ...sample, name })) as Challenge).name
    expect(named('Ａｎｎａ🐻的媽媽')).toBe('Ａｎｎａ🐻的媽媽')
    expect(named('🐻'.repeat(20))).toBe('🐻'.repeat(12))
    expect(named('  ')).toBe(SOMEONE)
    // 內容照原樣留著，顯示的地方不能當成網頁來解讀
    expect(named('<b>x</b>')).toBe('<b>x</b>')
  })

  it('每一樣東西的記號都不同', () => {
    for (const list of [EVENTS, BOARDS, OUTFITS, RESORTS, ...RESORTS.map((r) => loadResort(r.id).starts)]) {
      const marks = list.map((item) => markOf(item.id))
      expect(new Set(marks).size).toBe(marks.length)
      expect(marks).not.toContain(0)
    }
  })
})
