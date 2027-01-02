import { expect, it } from 'vitest'
import { finaleOf } from './finale'
import { isOpen } from './podium'
import { loadResort, RESORTS } from './resorts/local'

it('每座雪場不管從哪裡滑到山腳，回頭看鏡頭的地方都沒有被樹、柱子或房子擋住', () => {
  for (const { id } of RESORTS) {
    const resort = loadResort(id), blocked = new Set<string>()
    for (const start of resort.starts) for (const { run } of resort.waysFrom(start)) {
      const [x, z] = resort.wayDown(run, 0).at(-1)!.path.at(-1)!, last = resort.near(x, z)[0]?.run ?? run
      for (const on of [last, null]) if (!isOpen(resort, finaleOf(resort, x, z, on))) blocked.add(`${id} ${start.name} ${last.name}`)
    }
    expect([...blocked]).toEqual([])
  }
})
