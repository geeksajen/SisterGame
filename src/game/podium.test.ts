import { describe, expect, it } from 'vitest'
import { dailyEvent } from './daily'
import { EVENTS, layTrack, type RaceEvent } from './gates'
import { isOpen, podiumOf } from './podium'
import type { Resort } from './resort'
import { loadResort } from './resorts/local'

const resorts = new Map<string, Resort>()
const check = (event: RaceEvent) => {
  const resort = resorts.get(event.resort) ?? loadResort(event.resort)
  resorts.set(event.resort, resort)
  return isOpen(resort, podiumOf(layTrack(resort, event)))
}

describe('頒獎台', () => {
  it('每條賽道的頒獎台都沒有被樹、柱子或房子擋住', () => {
    // 每日賽道的場地大約 48 天輪完一次，多看幾天；旗門怎麼排會影響終點在哪裡
    const days = Array.from({ length: 120 }, (_, i) => dailyEvent(9800 + i))
    expect([...EVENTS, ...days].filter((event) => !check(event)).map(({ id, run }) => `${id} ${run}`)).toEqual([])
  })
})
