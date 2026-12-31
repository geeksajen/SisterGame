import { describe, expect, it } from 'vitest'
import { findChallenge, LINK, type Challenge } from '../game/challenge'
import { EVENTS } from '../game/gates'
import { manner, margin, messageFor, placeOf, squares } from './invite'

const line = Array.from({ length: 51 }, (_, i) => i)
const race: Challenge = {
  name: '小美', outfit: 'courier', board: 'gs', stance: null, course: { event: EVENTS[0].id }, time: 15, missed: 1, splits: [2, 9, 15], marks: 'cm',
  route: { gap: 0.2, x: line.map((v) => Math.round(Math.sin(v / 3) * 80) / 10 + 0), z: line.map((v) => v * -2 + 0), lift: line.map(() => 0) },
}
const ride: Challenge = { ...race, board: null, course: { resort: 'nekoma', start: 77, crowded: true }, time: 10, missed: 0, splits: [], marks: '' }

describe('傳給朋友的訊息', () => {
  it('把整段訊息貼回遊戲，讀出來是同一個挑戰；有沒有網址都行', () => {
    for (const run of [race, ride]) {
      for (const site of ['', 'https://example.com/snow/']) {
        const { words, tail } = messageFor(run, { site, start: '黑谷快速纜椅' })
        expect(findChallenge(`${words}\n${tail}`)).toEqual(run)
        expect(tail.startsWith(site + (site && LINK))).toBe(true)
        // 沒有網址可以按，就要說怎麼打開
        expect(words.includes('Ctrl+V')).toBe(!site)
      }
    }
  })

  it('說清楚在哪裡、用什麼滑，贏了才說贏多少', () => {
    const say = (beaten?: Challenge) => messageFor({ ...race, marks: '' }, { site: 'https://example.com/', beaten }).words
    expect(say()).toBe('我在《雪崩快遞》滑出 0:15.00。苗場的男子大迴轉，大迴轉板，MISS 1 門。換你來挑戰！')
    expect(say({ ...race, time: 15.35 })).toMatch(/^我贏你 0\.35 秒！/)
    expect(say({ ...race, time: 14.9 })).toBe(say())
    expect(placeOf(ride, '黑谷快速纜椅')).toBe('貓魔，從黑谷快速纜椅滑到山腳')
    expect(placeOf(ride)).toBe('貓魔，滑到山腳')
    expect(manner(ride)).toBe('雙板，雪場裡有其他人')
    expect(manner({ ...ride, board: 'sl', course: { resort: 'nekoma', start: 77, crowded: false } })).toBe('雙板，清場')
    // 滑單板的話要寫出來，光看板名認不出來
    expect(manner({ ...race, board: 'hh', stance: 'goofy' })).toBe('單板（錘頭板），MISS 1 門')
    expect(manner({ ...ride, stance: 'regular' })).toBe('單板，雪場裡有其他人')
  })

  it('有代號時網址很短，沒有就整串寫在網址裡；沒有網址時一定是整串', () => {
    const site = 'https://example.com/'
    expect(messageFor(race, { site, short: 'K7Q4MX2P' }).tail).toBe(`${site}#s=K7Q4MX2P`)
    expect(messageFor(race, { site, short: '' }).tail).toMatch(/#c=[\w-]{80,}$/)
    expect(messageFor(race, { site: '', short: 'K7Q4MX2P' }).tail).toMatch(/^[\w-]{80,}$/)
  })

  it('每日賽道寫日期和地點，每一門一個方塊', () => {
    const daily: Challenge = { ...race, course: { event: 'daily-9857' } }, { words, tail } = messageFor(daily, { site: 'https://example.com/' })
    expect(words).toBe('我在《雪崩快遞》滑出 0:15.00。12/27 的每日賽道，貓魔的黑谷 1，超級大迴轉，大迴轉板，MISS 1 門。\n🟩🟥\n換你來挑戰！')
    expect(findChallenge(`${words}\n${tail}`)).toEqual(daily)
    // 太長就分成差不多長的幾行，手機的聊天視窗才放得下
    expect(squares('c'.repeat(12)).split('\n').map((row) => [...row].length)).toEqual([12])
    expect(squares('csm'.repeat(7)).split('\n').map((row) => [...row].length)).toEqual([11, 10])
    expect(squares('ccm')).toBe('🟩🟩🟥')
  })

  it('差多少秒，算到百分之一秒', () => {
    expect([margin(31.07, 31.42, '小美'), margin(31.42, 31.42, '小美'), margin(32, 31.42, '小美')]).toEqual(['比小美快 0.35 秒', '和小美一樣快', '比小美慢 0.58 秒'])
  })
})
