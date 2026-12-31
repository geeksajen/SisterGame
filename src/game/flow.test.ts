import { expect, it } from 'vitest'
import { CarveRide } from './carve-ride'
import { EASY, Flow, judge, tier } from './flow'
import { FreeRide } from './freeride'
import { loadResort } from './resorts/local'
import { Sim } from './sim'
import type { Input, SimEvent, Skater } from './skater'

/** 每種玩法共用的節奏和落地；不能只有雪場有。 */

const naeba = loadResort('naeba'), start = naeba.starts.find((s) => s.name.includes('第 8'))!
const none: Input = { steer: 0, up: false, down: false, jump: false }
const KINDS = {
  雪場: () => new FreeRide(naeba, start, 'instant'),
  競速: () => new CarveRide(naeba, start, 'gs', 'instant'),
  雪崩山路: () => {
    const sim = new Sim(1, 'instant', 99999), chunk = sim.course.chunk.bind(sim.course)
    // 只看滑起來怎麼樣，路上不放東西
    sim.course.chunk = (i) => Object.assign(chunk(i), { obstacles: [], ramps: [] })
    return sim
  },
}
type Kind = keyof typeof KINDS
const ALL: Kind[] = ['雪場', '競速', '雪崩山路']

/** 每 half 秒換一次邊滑 seconds 秒；jump 是每幾秒跳一次。 */
function go(kind: Kind, half: number, seconds = 20, jump = 0) {
  const sim: Skater = KINDS[kind](), seen: SimEvent[] = []
  let best = 0, sum = 0, n = 0
  for (let i = 0; i < seconds * 60; i++) {
    const t = i / 60
    sim.update(1 / 60, { ...none, steer: half ? (Math.floor(t / half) % 2 ? 1 : -1) : 0, jump: jump ? t % jump < 0.05 : false })
    seen.push(...sim.events)
    sim.events = []
    best = Math.max(best, sim.flow.streak)
    if (t > 5) {
      sum += sim.speed
      n++
    }
  }
  return { best, speed: sum / n, seen }
}

it.each(ALL)('%s：換邊時機剛好會連起來，太快或太慢都沒有', (kind) => {
  const { best, seen } = go(kind, kind === '競速' ? 0.9 : 0.6)
  expect(best).toBeGreaterThan(8)
  expect(seen.filter((e) => e.type === 'flow').length).toBeGreaterThan(8)
  for (const half of [0.2, 2.6]) expect(go(kind, half).best).toBeLessThan(2)
})

it.each(ALL)('%s：放著不動沒有節奏，一直小跳也不會快很多', (kind) => {
  const still = go(kind, 0)
  expect(still.best).toBe(0)
  const hops = go(kind, 0, 20, 1.2)
  expect(hops.best).toBeLessThan(2)
  expect(hops.speed).toBeLessThan(still.speed + 1.5)
})

it.each(ALL)('%s：摔倒就重新算', (kind) => {
  const sim = KINDS[kind]()
  sim.flow.streak = 6
  ;(sim as unknown as { doCrash(kind: string): void }).doCrash('tree')
  expect(sim.flow.streak).toBe(0)
})

it.each(ALL)('%s：煞車停得下來', (kind) => {
  const sim = KINDS[kind]()
  for (let i = 0; i < 480; i++) sim.update(1 / 60, none)
  const fast = sim.speed
  for (let i = 0; i < 150; i++) sim.update(1 / 60, { ...none, down: true })
  expect(sim.speed).toBeLessThan(fast * 0.5)
})

it('落地：對準又在下坡才會快，歪了或太平會重', () => {
  expect(judge(0.1, 0.25, 1.5, true)).toMatchObject({ verdict: 'sweet', heavy: 0 })
  expect(judge(0.1, 0.25, 0.8, false).push).toBeLessThan(0.6)
  expect(judge(1.2, 0.25, 1, true).verdict).toBe('crooked')
  expect(judge(0, 0, 1.2, false).verdict).toBe('flat')
  // 小小一跳不評
  expect(judge(1.2, 0, 0.2, false).verdict).toBe('plain')
})

/** 往 steer 那邊壓 seconds 秒，回傳換得漂亮幾次。 */
const press = (flow: Flow, seconds: number, steer: number, skid = false) => {
  let hits = 0
  for (let i = 0; i < seconds * 90; i++) if (flow.step(1 / 90, steer, steer / 90, skid, true, EASY).hit) hits++
  return hits
}

it('放開太久、打滑就重新算', () => {
  const flow = new Flow()
  press(flow, 0.7, 1)
  expect(press(flow, 0.7, -1)).toBe(1)
  press(flow, 0.5, 0)
  expect(press(flow, 0.7, 1)).toBe(0)
  expect(press(flow, 0.7, -1, true)).toBe(1)
  expect(press(flow, 0.7, 1)).toBe(0)
})

it('漂亮落地接在彎後面算同一串；原地一直跳不會愈連愈多，太久沒有下一拍就重算', () => {
  const flow = new Flow()
  for (const way of [1, -1, 1]) press(flow, 0.7, way)
  expect(flow.streak).toBe(2)
  expect(flow.land(false, EASY)).toBeGreaterThan(1)
  expect(flow.streak).toBe(3)
  flow.land(false, EASY)
  expect(flow.streak).toBe(3)
  flow.land(true, EASY)
  expect(flow.streak).toBe(4)
  press(flow, 0.7, 1)
  press(flow, 0.7, -1)
  expect(flow.streak).toBe(5)
  press(flow, 3, 0)
  expect(flow.streak).toBe(0)
})

it('連續次數分五級，十次就到最高級', () => {
  expect([0, 1, 2, 3, 4, 5, 6, 7, 9, 10, 40].map(tier)).toEqual([0, 0, 1, 2, 2, 3, 3, 4, 4, 5, 5])
})
