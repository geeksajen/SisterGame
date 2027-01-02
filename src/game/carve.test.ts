import { describe, expect, it } from 'vitest'
import { BOARDS, boardsOf, braceTo, broadside, BROADSIDE, carveLimit, findBoard, glide, sharpest, soar, type Board, type BoardId, type Glide } from './carve'

const DT = 1 / 90
const nothing = { steer: 0, up: false, down: false }
type Keys = Partial<typeof nothing>
/** 面向正下坡時的雪面；grade 是每往前一公尺降低多少，deep 是鬆雪有多深 */
const slope = (grade: number, deep = 0) => ({ east: 0, south: grade, deep })
/** toe 是單板的前刃在哪一邊；雙板是 0 */
const standing = (speed: number, toe = 0): Glide => ({ x: 0, z: 0, speed, heading: 0, slip: 0, edge: 0, tuck: 0, load: 0, bite: 0, scrub: 0, sweep: 0, facing: 1, toe })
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
  const fast = carveLimit(b), toe = b.sport === 'board' ? 1 : 0, fresh = (speed: number) => standing(speed, toe)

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
    // 浮得起來的板，在鬆雪裡也不會慢太多
    expect(after({}, 1)).toBeLessThan(after({}) - (b.float === 1 ? 0.5 : 1.5))
  })

  it('煞車加左右是甩尾：雪板轉得比刻滑快', () => {
    const ski = (keys: Keys) => { const s = hold(fresh(11), b, 0.5, keys); return s.heading + s.slip }
    expect(ski({ steer: 1, down: true })).toBeGreaterThan(ski({ steer: 1 }))
  })

  it('往左和往右完全對稱；單板是左腳在前往左，和右腳在前往右一樣', () => {
    const left = hold(standing(20, toe), b, 1.3, { steer: -1 }, slope(0.3)), right = hold(standing(20, -toe), b, 1.3, { steer: 1 }, slope(0.3))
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

describe('三塊雙板各有擅長', () => {
  const [sl, gs, dh] = (['sl', 'gs', 'dh'] as const).map(findBoard), fresh = (speed: number) => standing(speed)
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

describe('單板和雙板不同的地方', () => {
  const boards = boardsOf('board')
  it.each(boards)('$name：後刃抓得比前刃少，同樣的速度轉得比較開', (b) => {
    const speed = carveLimit(b) * 1.1, toeside = hold(standing(speed, 1), b, 0.8, { steer: 1 }), heelside = hold(standing(speed, 1), b, 0.8, { steer: -1 })
    expect(-heelside.heading).toBeGreaterThan(toeside.heading * 0.8)
    expect(-heelside.heading).toBeLessThan(toeside.heading * 0.995)
    // 右腳在前的人，前刃在左邊
    expect(hold(standing(speed, -1), b, 0.8, { steer: -1 }).heading).toBeCloseTo(-toeside.heading, 10)
  })

  it.each(boards)('$name：煞車是整塊板橫過來，人照原本的方向滑，放開馬上轉回去接著刻', (b) => {
    const s = standing(20, 1)
    hold(s, b, 0.6, { down: true }, slope(0.3))
    expect(s.sweep).toBe(1)
    expect(s.speed).toBeLessThan(17)
    expect(Math.abs(s.heading) + Math.abs(s.x)).toBeLessThan(0.01)
    hold(s, b, 0.2, {}, slope(0.3))
    expect(s.sweep).toBe(0)
    // 不管接著往哪邊轉，都不會因為剛煞車就打滑
    for (const steer of [1, -1]) {
      const next = hold({ ...s, speed: carveLimit(b) * 0.8 }, b, 0.3, { steer }, slope(0.3))
      expect(next.heading * steer).toBeGreaterThan(0.02)
      expect(next.most).toBeLessThan(0.05)
    }
  })

  it('沒有雪杖，平路上滑得比雙板慢，但是不會停住', () => {
    const flat = (id: BoardId, toe: number) => hold(standing(6, toe), findBoard(id), 20).speed
    expect(flat('all', 1)).toBeLessThan(flat('gs', 0) - 0.5)
    expect(flat('all', 1)).toBeGreaterThan(6)
  })
})

describe('六塊單板各有擅長', () => {
  const [psl, pgs, hh, all, park, pow] = (['psl', 'pgs', 'hh', 'all', 'park', 'pow'] as const).map(findBoard)
  const best = (score: (b: Board) => number) => [...boardsOf('board')].sort((a, b) => score(b) - score(a))[0].id
  it('競速板抓得牢：平行迴轉板換刃最快，平行大迴轉板高速時轉得最急、直線也最快', () => {
    expect(best((b) => b.quick)).toBe(psl.id)
    expect(best((b) => sharpest(b, 28))).toBe(pgs.id)
    expect(best((b) => hold(standing(15, 1), b, 6, {}, slope(0.35)).speed)).toBe(pgs.id)
    expect(sharpest(hh, 20)).toBeGreaterThan(sharpest(all, 20) * 1.3)
  })
  it('公園板最靈活、跳得最高', () => {
    expect(best((b) => b.pivot)).toBe(park.id)
    expect(best((b) => b.pop)).toBe(park.id)
  })
  it('粉雪板在滑道外的鬆雪上最快，也抓得最牢；在壓過的雪道上反而不突出', () => {
    const deep = slope(0.3, 1)
    expect(best((b) => hold(standing(15, 1), b, 3, {}, deep).speed)).toBe(pow.id)
    // 一直按著轉彎，雪面最多能把人往彎內推多大力
    const firmest = (ground: ReturnType<typeof slope>) => best((b) => {
      const s = standing(16, 1)
      return Math.max(...Array.from({ length: 90 }, () => { glide(s, b, DT, { ...nothing, steer: 1 }, 0, ground); return s.bite }))
    })
    expect(firmest(deep)).toBe(pow.id)
    expect(firmest(slope(0.3))).toBe(psl.id)
  })
})

describe('單板煞車往哪一邊橫', () => {
  it('正往哪邊轉就往哪邊；放開方向鍵還按著煞車不會換邊；直直滑用後刃', () => {
    for (const toe of [1, -1]) {
      for (const way of [1, -1]) {
        expect(braceTo(way, 0, toe)).toBe(way)
        expect(braceTo(0, way, toe)).toBe(way)
        expect(braceTo(way, -way, toe)).toBe(way)
      }
      expect(braceTo(0, 0, toe)).toBe(-toe)
    }
  })

  it('放鬆的板頭最多橫過山坡，不會轉到往山上；本來就斜著走時少橫一點', () => {
    for (const side of [1, -1]) {
      expect(broadside(side, 0)).toBeCloseTo(side * BROADSIDE)
      for (let off = 0; off < 1.5; off += 0.1) {
        const nose = (side * off + broadside(side, side * off)) * side
        expect(nose).toBeGreaterThan(off)
        expect(nose).toBeLessThanOrEqual(1.61)
      }
    }
  })
})
