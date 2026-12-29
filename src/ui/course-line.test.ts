import { describe, expect, it } from 'vitest'
import { dailyEvent } from '../game/daily'
import { EVENTS, layTrack } from '../game/gates'
import { loadResort } from '../game/resorts/local'
import { sketch, TALL, traceTrack, WIDE } from './course-line'

const spots = (path: string) => [...path.matchAll(/M([\d.-]+) ([\d.-]+)a/g)].map(([, x, y]) => ({ x: Number(x), y: Number(y) }))

describe('賽道的小地圖', () => {
  it('每一門都畫得出來，而且不會畫到格子外面', () => {
    for (const event of [EVENTS[0], ...[0, 1, 2, 3, 4, 5, 6, 7].map((n) => dailyEvent(9859 + n))]) {
      const track = layTrack(loadResort(event.resort), event), { red, blue } = traceTrack(track), dots = [...spots(red), ...spots(blue)]
      expect(dots).toHaveLength(track.gates.length)
      for (const { x, y } of dots) {
        expect(x).toBeGreaterThan(1)
        expect(x).toBeLessThan(WIDE - 1)
        expect(y).toBeGreaterThan(1)
        expect(y).toBeLessThan(TALL - 1)
      }
    }
  })
  it('從上面看，往下滑的人的右邊在畫面左邊', () => {
    const track = layTrack(loadResort('naeba'), EVENTS[0]), { red, blue } = traceTrack(track)
    // 男子大迴轉的第一門（紅）在右邊，藍門在左邊
    expect(track.gates[0].side).toBe(1)
    expect(spots(red)[0].x).toBeLessThan(spots(blue)[0].x)
  })
  it('還沒去過的賽道先畫成直的，門數和真的差不多', () => {
    for (const event of [EVENTS[0], dailyEvent(9859), dailyEvent(9860), dailyEvent(9861)]) {
      const real = layTrack(loadResort(event.resort), event).gates.length, { red, blue } = sketch(event)
      expect(Math.abs(spots(red).length + spots(blue).length - real)).toBeLessThanOrEqual(2)
    }
  })
})
