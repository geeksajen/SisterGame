import { expect, it } from 'vitest'
import { clean, describe as written, finish, mustForget, setOff } from './track'

it('送出去的網址不帶朋友的名字、路線和廣告代號', () => {
  const sent = clean({
    uuid: '1', event: '$pageview', properties: { $current_url: 'https://powshi.com/dare/?fbclid=abc#c=secret', $pathname: '/dare/', 玩法: '雪場自由滑' },
    $set_once: { $initial_current_url: 'https://powshi.com/#d=ROOM' }, $set: { $current_url: 'https://powshi.com/#r=x' },
  })!
  expect(sent.properties).toEqual({ $current_url: 'https://powshi.com/dare/', $pathname: '/dare/', 玩法: '雪場自由滑' })
  expect(JSON.stringify(sent)).not.toMatch(/secret|ROOM|fbclid|#/)
})

it('歐洲不在裝置上留代號，台灣和日本會留', () => {
  expect(['Europe/Paris', 'Europe/London', 'Atlantic/Reykjavik', 'Asia/Nicosia'].every(mustForget)).toBe(true)
  expect(['Asia/Taipei', 'Asia/Tokyo', 'America/New_York', 'UTC'].some(mustForget)).toBe(false)
})

it('一趟寫成看得懂的中文，不管玩家用哪種語言', () => {
  expect(written({ mode: 'resort', from: 'lift', board: 'psl', resort: 'naeba', start: 'naeba-第8高速リフト' }))
    .toEqual({ 玩法: '雪場自由滑', 從哪裡開始: '搭纜車再滑', 板子: '單板', 教學: false, 雪場: '苗場', 起點: '第 8 快速纜椅' })
})

it('沒有公開的網頁時，呼叫了也沒事', () => {
  expect(() => { setOff({ mode: 'road', from: 'entry', board: 'all' }); finish(12) }).not.toThrow()
})
