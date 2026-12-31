import { expect, it } from 'vitest'
import { CarveRide } from './carve-ride'
import { FreeRide } from './freeride'
import { loadResort } from './resorts/local'
import type { Input } from './skater'

const resort = loadResort('naeba'), idle: Input = { steer: 0, up: false, down: false, jump: false }
const KINDS = ['雙板', '單板', '競速雙板', '競速單板'] as const
type Kind = (typeof KINDS)[number]

/** 從 1.5 公尺高的地方飛出去，空中照 keys 按；longer 是往上的速度，愈大飛愈久。 */
function fly(kind: Kind, keys: (t: number) => Partial<Input>, longer = 7) {
  const carve = kind.startsWith('競速'), start = resort.starts[0]
  const f = carve ? new CarveRide(resort, start, kind === '競速雙板' ? 'gs' : 'all', 'instant') : new FreeRide(resort, start, 'instant')
  if (kind === '單板') f.stance = 'regular'
  for (let i = 0; i < 180; i++) f.update(1 / 60, idle)
  f.update(1 / 60, { ...idle, jump: true })
  expect(f.airborne).toBe(true)
  f.vy = longer
  let t = 0, spin = 0, flip = 0, name = ''
  f.events.length = 0
  while (f.airborne && t < 5) {
    f.update(1 / 60, { ...idle, ...keys(t) })
    t += 1 / 60
    if (f.airborne) { spin = f.spin; flip = f.flip }
    for (const e of f.events) if (e.type === 'trick') name = e.name
    f.events.length = 0
  }
  for (let i = 0; i < 30; i++) f.update(1 / 60, idle)
  return { spin: Math.round((spin * 180) / Math.PI), flip: Math.round((flip * 180) / Math.PI), name, crash: f.crash, t }
}
/** 手指按下去，0.12 秒內滑 px 像素，然後按著不動 */
const swipe = (px: number) => (t: number) => ({ slide: { id: 1, x: px * Math.min(1, Math.max(0, (t - 0.1) / 0.12)) } })

it.each(KINDS)('%s：手指滑多遠就轉幾度，然後停住', (kind) => {
  for (const [px, degrees] of [[20, 13], [50, 44], [93, 90], [-50, -44]]) {
    const { spin, crash } = fly(kind, swipe(px))
    expect(Math.abs(spin - degrees), `${px} 像素轉了 ${spin} 度`).toBeLessThan(8)
    expect(crash).toBe(0)
  }
  expect(Math.abs(fly(kind, () => ({})).spin)).toBe(0)
})

it('單板滑遠一點轉半圈；雙板不能倒著落地，會轉完一圈', () => {
  expect(Math.abs(fly('單板', swipe(130), 9).spin - 184)).toBeLessThan(10)
  expect(Math.abs(fly('雙板', swipe(130), 9).spin - 360)).toBeLessThan(10)
})

it.each(KINDS)('%s：按鈕點一下 45 度，按著一格一格加', (kind) => {
  const tap = (long: number) => fly(kind, (t) => ({ steer: t > 0.1 && t < 0.1 + long ? 1 : 0 }))
  expect(tap(0.1).name).toBe('轉體 45')
  expect(tap(0.5).name).toBe('轉體 90')
})

it.each(KINDS)('%s：怎麼按都不會摔，空翻時間不夠就不開始', (kind) => {
  for (const longer of [3, 5, 7, 10]) for (const keys of [{ up: true }, { down: true }, { steer: 1 }, { steer: -1, up: true }, { steer: 1, jump: true }]) {
    const { crash } = fly(kind, (t) => (t > 0.15 ? keys : {}), longer)
    expect(crash, `${longer} ${JSON.stringify(keys)}`).toBe(0)
  }
  expect(fly(kind, (t) => ({ down: t > 0.15 }), 10).name).toContain('後空翻')
  expect(fly(kind, (t) => ({ down: t > 0.15 }), 3).flip).toBe(0)
})

it('起跳後再按一次跳是抓板', () => {
  expect(fly('雙板', (t) => ({ jump: t > 0.3 && t < 0.4 })).name).toBe('抓板')
})

it('競速操控被地形彈起來時，方向鍵不會變成特技', () => {
  const f = new CarveRide(resort, resort.starts[0], 'gs', 'instant')
  for (let i = 0; i < 180; i++) f.update(1 / 60, idle)
  Object.assign(f, { airborne: true, vy: 6, leapt: false })
  for (let i = 0; i < 20; i++) f.update(1 / 60, { ...idle, steer: 1, down: true })
  expect([f.airborne, f.spin, f.flip]).toEqual([true, 0, 0])
})
