import { expect, it } from 'vitest'
import { nextStamp, passport } from './passport'
import { STARTS } from './resorts/starts'
import { recordKey } from './save'

const [first, second] = STARTS.naeba.map(([id]) => id)
const all = (id: keyof typeof STARTS) => Object.fromEntries(STARTS[id].map(([start]) => [start, 60]))

it('不管用什麼操控、有沒有人，滑過就有章，時間留最快的', () => {
  const [naeba, nekoma] = passport({ [first]: 90, [recordKey(first, true)]: 80, [recordKey(first, true, 'gs')]: 85, [recordKey(second, false, 'all')]: 70 })
  expect(naeba.done).toBe(2)
  expect(naeba.stamps.slice(0, 3).map((s) => s.time)).toEqual([80, 70, null])
  expect(nekoma.done).toBe(0)
})

it('不認得的起點不會多算', () => {
  expect(passport({ 'somewhere-else': 50 }).every((p) => p.done === 0)).toBe(true)
})

it('下一個章先滑完現在這座，從簡單的開始', () => {
  const next = nextStamp(passport({}), 'naeba')!
  expect(next.resort.id).toBe('naeba')
  expect(next.stamp.level).toBe('easy')
})

it('這座滑完了就換滑得最多的那座，全部滑完就沒有下一個', () => {
  const rusutsu = STARTS.rusutsu[0][0]
  expect(nextStamp(passport({ ...all('naeba'), [rusutsu]: 60 }), 'naeba')!.resort.id).toBe('rusutsu')
  expect(nextStamp(passport({ ...all('naeba'), ...all('nekoma'), ...all('rusutsu'), ...all('kiroro') }), 'naeba')).toBeNull()
})

it('小發現找到了才收進護照，但不影響有沒有全滑過', () => {
  const pageOf = (found: string[]) => passport(all('nekoma'), found).find((p) => p.resort.id === 'nekoma')!
  const [find] = pageOf([]).finds
  expect(find.found).toBe(false)
  expect(pageOf([find.id, 'nekoma-以後才有的']).finds.map((f) => f.found)).toEqual([true])
  expect(pageOf([]).done).toBe(pageOf([]).stamps.length)
})
