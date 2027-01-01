import { describe, expect, it } from 'vitest'
import { gateCoins, rideCoins } from './wages'

describe('滑雪賺金幣', () => {
  it('雪場照下降多少算，沒有下降就沒有', () => {
    expect(rideCoins(183)).toBe(18)
    expect(rideCoins(889)).toBe(89)
    expect(rideCoins(-3)).toBe(0)
  })
  it('過一門一枚，打滑也算，漏門不算', () => {
    expect(gateCoins('ccsmc')).toBe(4)
    expect(gateCoins('')).toBe(0)
  })
})
