import { describe, expect, it } from 'vitest'
import { Company } from './company'
import { FreeRide } from './freeride'
import { actOf, hopAt, leadRoute } from './host'
import { LESSON } from './lesson'
import type { Resort, Start } from './resort'
import { RESORTS } from './resorts'
import { loadResort } from './resorts/local'

const DT = 1 / 30
const home = loadResort(LESSON.resort), first = home.starts.find((s) => s.id === LESSON.start)!

/** 玩家從起點滑下去，小甯在旁邊帶；steer 是玩家怎麼按。 */
function follow(place: Resort, start: Start, all: boolean, steer: (t: number) => number, down: (t: number) => boolean = () => false) {
  const me = new FreeRide(place, start, 'instant')
  // 教學時不會滑出雪道
  me.roams = !all
  me.leave()
  const route = leadRoute(place, me.safe, all)!
  const mate = new Company(route, true, true), { run } = me.safe, leads: number[] = [], gaps: number[] = []
  for (let t = 0; !me.finished && t < 200; t += DT) {
    me.update(DT, { steer: steer(t), up: false, down: down(t), jump: false })
    me.events.length = 0
    const { x, z } = mate.update(DT, me, (px, pz) => !place.solidAt(px, pz))
    // 快到山腳時她會先過去等
    if (me.safe.run === run && me.safe.along < run.through - 180) leads.push(mate.lead)
    gaps.push(Math.hypot(x - me.x, z - me.z))
  }
  return { me, mate, leads, gaps, route }
}

describe('小甯帶路', () => {
  it.each([['放著不按', () => 0, undefined], ['左右轉', (t: number) => (t % 2 < 1 ? -1 : 1), undefined], ['一直煞車', () => 0, (t: number) => t % 3 < 2]] as const)('第一趟一路帶到山腳，一直在玩家前面看得到的地方（%s）', (_, steer, down) => {
    const { leads, gaps, route, me } = follow(home, first, true, steer, down)!
    expect(me.finished).toBe(true)
    expect(home.toFinish(route.x.at(-1)!, route.z.at(-1)!).gap).toBeLessThan(20)
    const settled = leads.slice(3 / DT)
    expect(Math.min(...settled)).toBeGreaterThan(1)
    expect(Math.max(...settled)).toBeLessThan(20)
    // 不會疊在玩家身上
    expect(Math.min(...gaps)).toBeGreaterThan(1.5)
  })

  it.each(RESORTS.map((r) => r.id))('%s 的每個起點，平常只送一小段就停在路邊', (id) => {
    const place = loadResort(id)
    for (const start of place.starts) {
      const me = new FreeRide(place, start, 'instant'), route = leadRoute(place, me.safe, false)
      if (!route) continue
      me.leave()
      const mate = new Company(route, true, true)
      for (let t = 0; t < 25 && !mate.done; t += DT) {
        me.update(DT, { steer: 0, up: false, down: false, jump: false })
        me.events.length = 0
        mate.update(DT, me, (x, z) => !place.solidAt(x, z))
        expect(place.solidAt(mate.now.x, mate.now.z), start.id).toBe(false)
      }
      expect(mate.done, start.id).toBe(true)
    }
  })

  it('教哪一招就先做哪一招，學會了就不做，到山腳歡呼', () => {
    const going = { done: false }
    expect(actOf({ step: 'brake', at: 1, praised: false }, going)).toBe('brake')
    expect(actOf({ step: 'brake', at: 1, praised: true }, going)).toBeNull()
    expect(actOf({ step: 'free', at: 3, praised: false }, going)).toBeNull()
    expect(actOf(null, { done: true })).toBe('cheer')
    expect(actOf(null, null)).toBeNull()
  })

  it('示範跳躍時落得回雪面', () => {
    const heights = Array.from({ length: 240 }, (_, i) => hopAt(i / 60))
    expect(Math.max(...heights)).toBeGreaterThan(0.8)
    expect(Math.min(...heights)).toBe(0)
    expect(heights.filter((h) => h === 0).length).toBeGreaterThan(120)
  })
})
