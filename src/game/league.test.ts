import { describe, expect, it } from 'vitest'
import { dayIn, dayOf } from './daily'
import { writeChallenge, type Challenge } from './challenge'
import { addRun, climbOf, joined, placeOf, prizes, readGroup, readJoined, readWeek, targetOf, type Member } from './league'
import { daysLeft, findGroup, weekOf, weeklyEvent } from './league-link'


const at = (text: string) => Date.parse(`${text}+08:00`), WEEK = weekOf(at('2027-01-04T00:00'))
const trail = (time: number, step: number) => Array.from({ length: Math.round(time / 0.2) + 1 }, (_, i) => i * step)
const run = (name: string, time: number): Challenge => ({
  name, outfit: 'courier', board: 'gs', stance: null, course: { event: weeklyEvent(WEEK).id }, time, missed: 0, splits: [10, time], marks: 'c',
  route: { gap: 0.2, x: trail(time, 0), z: trail(time, -3), lift: trail(time, 0) },
})
const member = (uid: string, time: number, first = time, runs = 1): Member => ({ uid, run: run(uid, time), first, runs })
const ROWS = [member('a', 40), member('b', 42, 50, 3), member('c', 45, 46, 7)]

describe('每週賽道', () => {
  it('台灣時間星期一 0:00 換，和玩家在哪裡無關', () => {
    expect(weekOf(at('2027-01-03T23:59'))).toBe(WEEK - 1)
    expect(weekOf(at('2027-01-10T23:59'))).toBe(WEEK)
    expect(daysLeft(at('2027-01-04T00:00'))).toBe(7)
    expect(daysLeft(at('2027-01-10T23:59'))).toBe(1)
  })
  it('借用前一天的每日賽道，但是名字不同，每週都換', () => {
    const event = weeklyEvent(WEEK)
    expect(dayIn(event.id)).toBe(dayOf(new Date(2027, 0, 3)))
    expect(event.name).toBe('本週賽道')
    expect(`${weeklyEvent(WEEK + 1).resort}${weeklyEvent(WEEK + 1).run}`).not.toBe(event.resort + event.run)
  })
  it('從網址和訊息裡找得到群組', () => {
    expect(findGroup('滑滑看 https://powshi.com/week/#w=K7Q4MX2P')).toBe('K7Q4MX2P')
    expect(findGroup('#w=k7q4mx2p')).toBe('K7Q4MX2P')
    for (const bad of ['#w=K7Q4MX2', '#w=K7Q4MX20', '#s=K7Q4MX2P', '']) expect(findGroup(bad)).toBeNull()
  })
})

describe('排名', () => {
  it('追前一名；還沒滑過的先追最後一名，第一名不用追', () => {
    expect(targetOf(ROWS, 'c')!.uid).toBe('b')
    expect(targetOf(ROWS, 'new')!.uid).toBe('c')
    expect(targetOf(ROWS, 'a')).toBeNull()
    expect(targetOf([], 'new')).toBeNull()
  })
  it('只留最快的一趟，趟數照算，名字換成現在的', () => {
    const slow = addRun(ROWS, 'c', run('新名字', 60)), mine = slow.find((m) => m.uid === 'c')!
    expect(mine).toMatchObject({ runs: 8, first: 46, run: { time: 45, name: '新名字' } })
    expect(placeOf(addRun(ROWS, 'c', run('c', 41)), 'c')).toBe(2)
  })
  it('知道超過了誰', () => {
    const go = (uid: string, time: number) => climbOf(ROWS, addRun(ROWS, uid, run(uid, time)), uid)
    expect(go('c', 41)).toEqual({ from: 3, to: 2, passed: 'b' })
    expect(go('c', 44)).toEqual({ from: 3, to: 3, passed: null })
    expect(go('new', 43)).toEqual({ from: null, to: 3, passed: 'c' })
    expect(go('new', 99)).toEqual({ from: null, to: 4, passed: null })
  })
  it('進步最多和滑最多趟；沒有人重滑就沒有', () => {
    expect(prizes(ROWS)).toEqual({ gain: { name: 'b', score: 8 }, runs: { name: 'c', score: 7 } })
    expect(prizes([member('a', 40)])).toEqual({ gain: null, runs: null })
  })
})

describe('資料庫裡的內容', () => {
  const row = (time: number, more = {}) => ({ week: WEEK, code: writeChallenge(run('小明', time)), first: time, runs: 1, ...more })
  it('照快慢排，壞掉的和別條賽道的不算', () => {
    const other = { ...run('x', 30), course: { event: weeklyEvent(WEEK - 1).id } }
    const rows = readWeek({ b: row(42), a: row(40), junk: 3, bad: row(1, { code: 'abc' }), none: row(39, { runs: 0 }), odd: row(38, { first: 1 }), old: row(30, { code: writeChallenge(other) }) }, WEEK)
    expect(rows.map((m) => m.uid)).toEqual(['a', 'b'])
    expect(readWeek(null, WEEK)).toEqual([])
  })
  it('群組的名字清乾淨，沒有名字的不算', () => {
    expect(readGroup('K7Q4MX2P', { name: ' 山友\n會 ', made: at('2027-01-05T10:00') })).toEqual({ id: 'K7Q4MX2P', name: '山友會', made: WEEK })
    expect(readGroup('K7Q4MX2P', { name: ' ', made: 1 })).toBeNull()
    expect(readGroup('K7Q4MX2P', null)).toBeNull()
  })
  it('去過的群組排最前面，不重複', () => {
    const list = joined(joined([], { id: 'K7Q4MX2P', name: '甲', made: 1 }, 5), { id: 'K7Q4MX2Q', name: '乙', made: 1 }, 5)
    expect(joined(list, { id: 'K7Q4MX2P', name: '甲', made: 1 }, 6).map((g) => [g.name, g.seen])).toEqual([['甲', 6], ['乙', 5]])
    expect(readJoined([...list, { id: 'x' }, null])).toEqual(list)
    expect(readJoined('x')).toEqual([])
  })
})
