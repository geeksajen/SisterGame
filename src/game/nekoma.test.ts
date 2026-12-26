import { describe, expect, it } from 'vitest'
import { Ascent } from './ascent'
import { Crowd } from './crowd'
import { FreeRide } from './freeride'
import { loadResort } from './resorts/local'
import type { Input } from './skater'
import { Wildlife } from './wildlife'

const nekoma = loadResort('nekoma')
const idle: Input = { steer: 0, up: false, down: false, jump: false }
const DT = 1 / 60
const startNamed = (name: string) => nekoma.starts.find((s) => s.name === name)!
/** 放手滑到終點時的海拔。 */
function footOf(name: string) {
  const f = new FreeRide(nekoma, startNamed(name), 'instant')
  while (f.finishTime === null && f.time < 300) f.update(DT, idle)
  expect(f.finishTime, name).not.toBeNull()
  return f.altitude
}

describe('貓魔', () => {
  it('海拔和真實的貓魔相符', () => {
    // 官方資料：最高的纜椅約 1338 公尺；南區山腳約 730、北區約 1030
    expect(Math.abs(startNamed('深雪貓纜椅').height - 1338)).toBeLessThan(10)
  })

  it('南區、北區和霧冰谷各有終點線，滑到哪一邊就在哪一邊抵達', () => {
    expect(nekoma.finishes.length).toBe(3)
    expect(Math.abs(footOf('阿爾茲快速纜椅') - 740)).toBeLessThan(25)
    expect(Math.abs(footOf('魔鬼貓纜椅') - 1040)).toBeLessThan(25)
    expect(Math.abs(footOf('霧冰纜椅') - 1070)).toBeLessThan(35)
  })

  it('離終點的落差看的是這條滑道會到的山腳，不是直線最近的', () => {
    const run = nekoma.runs.find((r) => r.name === '黑谷 1')!, [x, z] = run.path[0]
    const goal = nekoma.toFinish(x, z, run)
    expect(nekoma.base + nekoma.heightAt(goal.x, goal.z)).toBeLessThan(800)
    expect(nekoma.toFinish(x, z).gap).toBeLessThan(goal.gap)
  })

  it('喵茲連結纜椅兩個方向都能搭，下車後接著滑到另一區', () => {
    const [up, down] = [false, true].map((back) => nekoma.docks.find((d) => d.lift.name === '喵茲連結纜椅' && !!d.lift.reverse === back)!)
    // 從南區上車，會到北區的興奮貓；從北區上車，會到南區
    expect(up.z).toBeGreaterThan(down.z)
    expect(up.start.name).toBe('興奮貓纜椅')
    expect(down.start.name).toBe('喵茲連結纜椅（南側）')
    expect(new Ascent(down).car.y).toBeGreaterThan(new Ascent(up).car.y)
    // 站在搭車處就搭得到那個方向
    for (const d of [up, down]) {
      const f = new FreeRide(nekoma, startNamed('興奮貓纜椅'), 'instant')
      Object.assign(f, { x: d.x, z: d.z, y: nekoma.heightAt(d.x, d.z), speed: 0 })
      f.update(DT, { ...idle, down: true })
      expect(f.dock).toBe(d)
    }
  })

  it('轉進補上的聯絡道後放開方向鍵，就會滑到車站', () => {
    const runNamed = (name: string) => nekoma.runs.find((r) => r.name === name)!
    // 從車站出發的那條，要從出站時的方向轉得過去
    const legs = [['往黑谷快速纜椅', '黑谷快速纜椅', null], ['往興奮貓纜椅', '興奮貓纜椅', null], ['往喵茲連結纜椅', '喵茲連結纜椅', '黑谷快速纜椅']] as const
    for (const [name, lift, from] of legs) {
      const link = runNamed(name), f = new FreeRide(nekoma, startNamed(from ?? '阿爾茲快速纜椅'), 'instant')
      if (!from) {
        const p = nekoma.pointOn(link, 5)
        Object.assign(f, { x: p.x, z: p.z, y: nekoma.heightAt(p.x, p.z), heading: p.heading, speed: 10 })
      }
      let on = !from
      for (let t = 0; t < 40 && f.dock?.lift.name !== lift; t += DT) {
        const here = nekoma.near(f.x, f.z).find((n) => n.run === link)
        on ||= !!here && here.gap < 6 && here.along > 14
        const aim = nekoma.pointOn(link, (here?.along ?? 0) + 18), turn = Math.atan2(aim.x - f.x, -(aim.z - f.z)) - f.heading
        const off = Math.atan2(Math.sin(turn), Math.cos(turn))
        f.update(DT, on || Math.abs(off) < 0.06 ? idle : { ...idle, steer: off < 0 ? -1 : 1 })
      }
      expect(f.dock?.lift.name, name).toBe(lift)
    }
  })

  it('黑谷 3 盡頭的路牌，和放開方向鍵會滑進去的滑道一致', () => {
    const f = new FreeRide(nekoma, startNamed('岩石纜椅'), 'instant')
    while (f.finishTime === null && f.time < 120 && f.visited.length < 2) f.update(DT, idle)
    expect(nekoma.ending(nekoma.runs.find((r) => r.name === '黑谷 3')!)!.run).toBe(f.visited[1])
  })

  it('滑道上有人，人不會離開滑道或進到房子裡；動物三種都有', () => {
    const start = startNamed('阿爾茲快速纜椅'), c = new Crowd(nekoma, 'busy', 9)
    for (let i = 0; i < 60 * 60; i++) {
      c.update(DT, nekoma.pointOn(start.run, start.along + i * 0.12))
      if (i % 20) continue
      for (const p of c.near) {
        if (p.gone || p.dock) continue
        expect(nekoma.clearance(p.x, p.z), `${p.group.kind} ${p.run.name}`).toBeLessThan(p.run === p.group.home ? 0.1 : 6)
        expect(nekoma.buildingAt(p.x, p.z)).toBeNull()
      }
    }
    expect(c.near.length).toBeGreaterThan(5)
    expect(new Set(new Wildlife(nekoma, 3).herds.map((h) => h.kind)).size).toBe(3)
  })
})
