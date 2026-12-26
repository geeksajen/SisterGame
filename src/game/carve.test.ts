import { describe, expect, it } from 'vitest'
import { BOARDS, carveLimit, findBoard, glide, sharpest, soar, type Board, type Glide } from './carve'

const DT = 1 / 90
const nothing = { steer: 0, up: false, down: false }
type Keys = Partial<typeof nothing>
/** 面向正下坡時的雪面；grade 是每往前一公尺降低多少，deep 是鬆雪有多深 */
const slope = (grade: number, deep = 0) => ({ east: 0, south: grade, deep })
const fresh = (speed: number): Glide => ({ x: 0, z: 0, speed, heading: 0, slip: 0, edge: 0, tuck: 0, load: 0, bite: 0, scrub: 0 })
/** 按住同一組按鍵滑 seconds 秒；most 記下雪板最橫的時候橫了多少。 */
function hold(s: Glide, b: Board, seconds: number, keys: Keys = {}, ground = slope(0)) {
  let most = 0
  for (let n = Math.round(seconds / DT); n > 0; n--) {
    glide(s, b, DT, { ...nothing, ...keys }, 0, ground)
    most = Math.max(most, Math.abs(s.slip))
  }
  return { ...s, most }
}

describe.each(BOARDS)('$name', (b) => {
  /** 高速：刃一直壓著一定會超過抓地極限 */
  const fast = carveLimit(b)

  it('左右按愈久，刃壓得愈深，轉得愈急', () => {
    const s = fresh(10), turned = [0, 0, 0].map(() => {
      const before = s.heading
      hold(s, b, 0.1, { steer: 1 })
      return s.heading - before
    })
    expect(turned[0]).toBeGreaterThan(0)
    expect(turned[1]).toBeGreaterThan(turned[0])
    expect(turned[2]).toBeGreaterThan(turned[1])
  })

  it('極限前就放開是乾淨的刻滑；一直按住會打滑，而且掉更多速度', () => {
    const clean = fresh(fast), dirty = fresh(fast)
    let most = 0
    for (let n = 0; n < 5; n++) most = Math.max(most, hold(clean, b, 0.16, { steer: 1 }).most, hold(clean, b, 0.14).most)
    const slid = hold(dirty, b, 1.5, { steer: 1 })
    expect(clean.heading).toBeGreaterThan(0.1)
    expect(most).toBeLessThan(0.03)
    expect(slid.most).toBeGreaterThan(0.08)
    expect(dirty.speed).toBeLessThan(clean.speed - 1.5)
  })

  it('打滑時放開左右鍵，雪板很快就回正', () => {
    const s = fresh(fast)
    hold(s, b, 1, { steer: 1 })
    expect(s.slip).toBeGreaterThan(0.05)
    hold(s, b, 0.5)
    expect(Math.abs(s.slip)).toBeLessThan(0.01)
    expect(Math.abs(s.edge)).toBeLessThan(0.01)
  })

  it('蹲低滑得更快，但是轉不急', () => {
    expect(hold(fresh(15), b, 6, { up: true }, slope(0.35)).speed).toBeGreaterThan(hold(fresh(15), b, 6, {}, slope(0.35)).speed + 3)
    expect(hold(fresh(12), b, 0.8, { up: true, steer: 1 }).heading).toBeLessThan(hold(fresh(12), b, 0.8, { steer: 1 }).heading * 0.7)
  })

  it('下坡會加速，煞車慢得下來；鬆雪比滑道慢', () => {
    const after = (keys: Keys, deep = 0) => hold(fresh(15), b, 1.2, keys, slope(0.35, deep)).speed
    expect(after({})).toBeGreaterThan(16)
    expect(after({ down: true })).toBeLessThan(9)
    expect(after({}, 1)).toBeLessThan(after({}) - 1.5)
  })

  it('煞車加左右是甩尾：雪板轉得比刻滑快', () => {
    const ski = (keys: Keys) => { const s = hold(fresh(11), b, 0.5, keys); return s.heading + s.slip }
    expect(ski({ steer: 1, down: true })).toBeGreaterThan(ski({ steer: 1 }))
  })

  it('往左和往右完全對稱', () => {
    const left = hold(fresh(20), b, 1.3, { steer: -1 }, slope(0.3)), right = hold(fresh(20), b, 1.3, { steer: 1 }, slope(0.3))
    expect(left.heading).toBeCloseTo(-right.heading, 10)
    expect(left.x).toBeCloseTo(-right.x, 8)
    expect(left.speed).toBeCloseTo(right.speed, 10)
  })

  it('在空中不能轉彎，但可以先把刃擺好', () => {
    const s = { ...fresh(18), slip: 0.3 }
    for (let n = 0; n < 45; n++) soar(s, b, DT, 1)
    expect(s.heading).toBe(0)
    expect(s.edge).toBeGreaterThan(0.5)
    expect(s.slip).toBeLessThan(0.1)
  })
})

describe('三塊雪板各有擅長', () => {
  const [sl, gs, dh] = (['sl', 'gs', 'dh'] as const).map(findBoard)
  it('短的小彎轉得最急，長的高速時抓得最牢', () => {
    const slow = [sl, gs, dh].map((b) => sharpest(b, 8)), quick = [sl, gs, dh].map((b) => sharpest(b, 32))
    expect(slow[0]).toBeGreaterThan(slow[1] * 1.5)
    expect(slow[1]).toBeGreaterThan(slow[2] * 1.3)
    expect(quick[2]).toBeGreaterThan(quick[1] * 1.05)
    expect(quick[1]).toBeGreaterThan(quick[0] * 1.3)
  })
  it('愈長的直線愈快，在鬆雪上也愈不會陷下去', () => {
    const straight = [sl, gs, dh].map((b) => hold(fresh(15), b, 6, {}, slope(0.35)).speed), powder = [sl, gs, dh].map((b) => hold(fresh(15), b, 2, {}, slope(0.3, 1)).speed)
    for (const speeds of [straight, powder]) expect(speeds).toEqual([...speeds].sort((a, c) => a - c))
  })
})
