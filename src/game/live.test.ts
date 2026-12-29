import { describe, expect, it } from 'vitest'
import { Live } from './live'

const START = { x: 0, z: 0, heading: 0 }
/** 對手的路線：一邊左右彎一邊往山下 */
const path = (t: number) => ({ x: Math.sin(t * 1.4) * 6, z: -t * 16 })

/** 每 0.2 秒收到一筆，lag 是每一筆在路上花幾秒；回傳每一幀看到的樣子。 */
function watch(seconds: number, lag: (i: number) => number) {
  const live = new Live(START), seen: { t: number; x: number; z: number; speed: number }[] = []
  let next = 1
  for (let t = 0; t < seconds; t += 1 / 60) {
    while (next * 0.2 + lag(next) <= t) {
      live.add({ t: next * 0.2, ...path(next * 0.2), lift: 0 })
      next++
    }
    const { x, z, speed } = live.seek(t)
    seen.push({ t, x, z, speed })
  }
  return { live, seen }
}
const steps = (seen: { x: number; z: number }[]) => seen.slice(1).map((p, i) => Math.hypot(p.x - seen[i].x, p.z - seen[i].z))

describe('正在比賽的對手', () => {
  it('還沒有消息時站在起點', () => {
    expect(new Live({ x: 3, z: 4, heading: 1 }).seek(5)).toMatchObject({ x: 3, z: 4, heading: 1, speed: 0 })
  })
  it('網路忽快忽慢，也照著對手的路線走，不會一跳一跳的', () => {
    const { seen } = watch(12, (i) => 0.08 + (i % 3) * 0.05), later = seen.filter((p) => p.t > 2)
    for (const p of later) expect(Math.abs(p.x - path(-p.z / 16).x)).toBeLessThan(0.6)
    expect(Math.max(...steps(later))).toBeLessThan(0.6)
    expect(Math.min(...steps(later))).toBeGreaterThan(0.1)
  })
  it('比真的位置只晚半秒左右', () => {
    const { seen } = watch(10, () => 0.1)
    expect(seen.at(-1)!.t + seen.at(-1)!.z / 16).toBeLessThan(0.7)
  })
  it('停了很久才又有消息，直接跳過去', () => {
    const { live } = watch(3, () => 0.1)
    for (const t of [9, 9.2, 9.4]) live.add({ t, ...path(t), lift: 0 })
    expect(live.seek(3.1).z).toBeLessThan(path(8.9).z)
  })
  it('被帶回賽道時不會從中間滑過去，順序錯的不算', () => {
    const live = new Live(START)
    live.add({ t: 0.2, x: 0, z: -3, lift: 0 })
    live.add({ t: 0.4, x: 80, z: -3, lift: 0 })
    live.add({ t: 0.3, x: 500, z: 500, lift: 0 })
    for (let t = 0; t < 2; t += 1 / 60) {
      const { x } = live.seek(t)
      expect(x === 0 || x === 80).toBe(true)
    }
    expect(live.now.x).toBe(80)
  })
})
