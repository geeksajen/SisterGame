import { describe, expect, it } from 'vitest'
import { BOARDS, type BoardId } from './carve'
import { idle } from './carve-bot'
import { CarveRide } from './carve-ride'
import { Crowd } from './crowd'
import { FreeRide } from './freeride'
import { PACKED, packedMiddle, powderDepth } from './powder'
import type { Resort } from './resort'
import { loadResort } from './resorts/local'
import type { ResortId } from './resorts'

const DT = 1 / 60
const HANDS: (BoardId | null)[] = [null, ...BOARDS.map((b) => b.id)]

/** 一段鬆雪滑道該有的樣子。很花時間，所以分在好幾個測試檔一起跑。 */
export function checkPowder(id: ResortId, pick: (i: number) => boolean) {
  const fields = loadResort(id).powder.map((field, i) => ({ id, i, name: field.run.name })).filter(({ i }) => pick(i))
  describe.each(fields)('$name 的鬆雪', check)
}

function check({ id, i }: { id: ResortId; i: number }) {
  const resort = loadResort(id), field = resort.powder[i], { run, from, to, flat } = field
  // 從別條雪道岔出去的，沒有起點直接到，所以站在鬆雪前面出發
  const own = resort.starts.find((s) => s.choices.includes(run)), start = own ?? resort.starts[0]
  const way = own ? resort.waysFrom(own).find((w) => w.run === run)! : { run, along: Math.max(0, from - 24), heading: 0 }
  /** 短的路段差一兩步就差很多，只看大概 */
  const long = to - from > 300
  /** 飛濺雪碗寬 60 公尺，壓平的那條在最外圈，和以前切直線的走法差比較多 */
  const wide = Math.max(...[0.25, 0.5, 0.75].map((t) => resort.widthAt(run, from + (to - from) * t))) > 20
  const groomed: Resort = Object.create(resort, { powder: { value: [] } })
  const place = (along: number, side: number) => {
    const p = resort.pointOn(run, along)
    return { x: p.x + Math.cos(p.heading) * side, z: p.z + Math.sin(p.heading) * side }
  }

  /** 放開方向鍵滑到山腳。packed 是一出發就站在壓平的那條上；回傳在這段路花的時間和遇到的雪。 */
  function ride(board: BoardId | null, on = resort, packed = false) {
    const f = board ? new CarveRide(on, start, board, 'instant') : new FreeRide(on, start, 'instant')
    f.standAt(way)
    f.leave()
    if (packed) {
      f.standAt({ ...way, along: from + 20 })
      Object.assign(f, place(from + 28, packedMiddle(flat, resort.widthAt(run, from))))
      f.leave()
    }
    let took = 0, deepest = 0, wrong = 0
    while (f.finishTime === null && f.time < 300) {
      const here = resort.near(f.x, f.z).find((n) => n.run === run)
      if (here && here.along > from + 30 && here.along < to - 20) took += DT
      if (here && here.along >= from && here.along <= to) deepest = Math.max(deepest, f.powder?.depth ?? 0)
      f.update(DT, idle)
      wrong += f.events.filter((e) => e.type === 'crash' || e.type === 'return').length
      f.events = []
    }
    return { f, took, deepest, wrong }
  }
  const loose = new Map(HANDS.map((b) => [b, ride(b)])), before = new Map(HANDS.map((b) => [b, ride(b, groomed)])), packed = new Map(HANDS.map((b) => [b, ride(b, resort, true)])), usual = new Map(HANDS.map((b) => [b, ride(b, groomed, true)]))

  it('中間是鬆雪，一側留著壓平的路，頭尾慢慢變實', () => {
    for (let s = from + 20; s < to - 20; s += 10) {
      const half = resort.widthAt(run, s)
      expect(powderDepth(field, s, 0, half)).toBe(1)
      for (let d = 0; d < PACKED; d++) expect(powderDepth(field, s, flat * (half - d), half)).toBe(0)
    }
    expect(powderDepth(field, from, 0, 13)).toBe(0)
    expect(powderDepth(field, to, 0, 13)).toBe(0)
  })
  it('只有這段路上有，地形沒有變', () => {
    const p = place((from + to) / 2, 0)
    expect(resort.powderAt(p.x, p.z)?.depth).toBe(1)
    expect(resort.heightAt(p.x, p.z)).toBe(resort.slopeHeight(p.x, p.z))
    for (const other of resort.runs) if (!resort.powder.some((p) => p.run === other)) {
      const q = resort.pointOn(other, other.length / 2)
      expect(resort.powderAt(q.x, q.z)?.depth ?? 0).toBe(0)
    }
  })
  it('沒有別人，只有自己的雪痕', () => {
    expect(new Crowd(resort, 'busy', 1).groups.some((g) => g.home === run)).toBe(false)
  })
  it.each(HANDS)('放開方向鍵，鬆雪和壓平的路都滑得到山腳，不會撞到東西（%s）', (board) => {
    for (const r of [loose, packed]) {
      const { f, wrong } = r.get(board)!
      expect(f.finishTime).not.toBeNull()
      expect(wrong).toBe(0)
    }
    expect(loose.get(board)!.deepest).toBe(1)
  })
  it.each(HANDS)('壓平的那條上放開方向鍵，不會被帶進鬆雪，也和以前差不多快（%s）', (board) => {
    const { deepest, took } = packed.get(board)!
    expect(deepest).toBeLessThan(0.1)
    // 短的路段，以前會滑到別的地方去，只看有沒有變慢
    if (long) expect(Math.abs(took / usual.get(board)!.took - 1)).toBeLessThan(wide ? 0.2 : 0.05)
    else expect(took).toBeLessThan(usual.get(board)!.took * 1.15)
  })
  it('鬆雪慢一點；放鬆只慢一點點', () => {
    for (const board of HANDS) expect(loose.get(board)!.took, `${board}`).toBeGreaterThan(before.get(board)!.took * 1.02)
    expect(loose.get(null)!.took).toBeLessThan(before.get(null)!.took * 1.25)
  })
  it('粉雪板最好滑，全能板第二', () => {
    if (!long) return expect(loose.get('pow')!.took).toBeLessThan(loose.get('sl')!.took)
    const order = BOARDS.map((b) => b.id).sort((a, b) => loose.get(a)!.took - loose.get(b)!.took)
    expect(order.slice(0, 2)).toEqual(['pow', 'all'])
    expect(loose.get('sl')!.took).toBeGreaterThan(loose.get('pow')!.took * 1.2)
  })
}
