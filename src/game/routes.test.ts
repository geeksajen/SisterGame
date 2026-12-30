import { describe, expect, it } from 'vitest'
import { RESORTS } from './resorts'
import { loadResort } from './resorts/local'

// 手機選起點的地圖上，從選好的起點畫到山腳的路線
describe.each(RESORTS.map((r) => r.id))('%s：地圖上的路線', (id) => {
  const resort = loadResort(id)
  /** 離哪一條終點線不到 40 公尺。 */
  const finished = (x: number, z: number) => resort.finishes.some((line) => line.slice(1).some(([bx, bz], i) => {
    const [ax, az] = line[i], dx = bx - ax, dz = bz - az
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)))
    return Math.hypot(ax + dx * t - x, az + dz * t - z) < 40
  }))
  it.each(resort.starts.map((s) => ({ name: s.name, start: s })))('$name：每條雪道都從入口接到終點線', ({ start }) => {
    const legs = resort.routesFrom(start), ways = resort.waysFrom(start)
    const near = (a: readonly number[], x: number, z: number, reach: number) => Math.hypot(a[0] - x, a[1] - z) < reach
    for (const { run, along } of ways.length ? ways : [start]) {
      const { x, z } = resort.pointOn(run, along)
      expect(legs.some((l) => l.path.some((p) => near(p, x, z, 31)))).toBe(true)
    }
    // 每一段的尾巴不是接到另一段，就是已經在終點線
    for (const { path } of legs) {
      const [x, z] = path.at(-1)!
      const joined = legs.some((l) => l.path !== path && l.path.some((p) => near(p, x, z, 60)))
      expect(joined || finished(x, z)).toBe(true)
    }
    expect(legs.some((l) => finished(...l.path.at(-1)!))).toBe(true)
  })
  // 滑到一半的大地圖，從現在的位置畫到山腳
  it('從每條雪道和樹林區的中間往下，路線都一路接到終點線', () => {
    for (const run of [...resort.runs.filter((r) => r.name), ...resort.groves]) {
      const from = run.through / 2, legs = resort.wayDown(run, from), { x, z } = resort.pointOn(run, from)
      expect(legs[0].path[0], run.name).toEqual([x, z])
      legs.slice(1).forEach((l, i) => {
        const [ax, az] = legs[i].path.at(-1)!, [bx, bz] = l.path[0]
        expect(Math.hypot(ax - bx, az - bz), run.name).toBeLessThan(60)
      })
      expect(finished(...legs.at(-1)!.path.at(-1)!), run.name).toBe(true)
    }
  })
})
