import { describe, expect, it } from 'vitest'
import { DT, idle, open } from './carve-bot'
import { CarveRide } from './carve-ride'
import { FreeRide } from './freeride'
import { GateRide } from './gate-ride'
import { EVENTS, layTrack } from './gates'
import { loadResort } from './resorts/local'
import { Sim } from './sim'
import type { Input, JumpMode, SimEvent, Skater, Stance } from './skater'

const naeba = loadResort('naeba')
const start = naeba.starts.find((s) => s.name === '王子第 2 纜車')!
const JUMPS: JumpMode[] = ['instant', 'charge']

function run<T extends Skater>(f: T, seconds: number, drive: (f: T) => Partial<Input> = () => idle, until: (f: T) => boolean = () => false) {
  const events: SimEvent[] = []
  for (let t = 0; t < seconds && !until(f); t += DT) {
    f.update(DT, { ...idle, ...drive(f) })
    events.push(...f.events)
    f.events = []
  }
  return events
}
/** 跳起來以後往 steer 轉，轉到 enough 弧度就放開，一直到落地後一下子。 */
function spin(f: Skater, steer: number, enough: number) {
  let up = false, landed = false
  return run(f, 4, () => {
    if (f.airborne) up = true
    else if (up) landed = true
    if (landed) return idle
    if (!up) return { jump: f.jumpMode === 'instant' || f.charge < 0.95 }
    return { jump: f.jumpMode === 'instant' && f.airTime < 0.3, steer: Math.abs(f.spin) < enough ? steer : 0 }
  }, () => landed)
}
const names = (events: SimEvent[]) => events.flatMap((e) => (e.type === 'trick' ? [e.name] : e.type === 'crash' ? ['摔'] : []))

/** 在輕鬆操控滑到有速度，前面也沒有東西擋著。 */
function easy(stance: Stance | null, jumpMode: JumpMode = 'instant') {
  const f = new FreeRide(naeba, start, jumpMode)
  f.stance = stance
  run(f, 4)
  return f
}

describe.each(JUMPS)('單板的站法，跳法 %s', (jumpMode) => {
  it('空中轉半圈也站得穩，落地後換另一隻腳在前；再轉半圈就換回來', () => {
    const f = easy('regular', jumpMode)
    expect(names(spin(f, 1, 2.4))).toEqual(['轉體 180'])
    expect([f.stance, f.switched, f.natural, f.tricks]).toEqual(['goofy', true, 'regular', 0.5])
    run(f, 1)
    expect(names(spin(f, -1, 2.4))).toEqual(['轉體 180'])
    expect([f.stance, f.switched, f.tricks]).toEqual(['regular', false, 1])
  })

  it('雙板轉半圈會摔，不然就是收回來；轉滿一圈兩種都站得穩，也都不用換腳', () => {
    const ski = easy(null, jumpMode)
    expect(names(spin(ski, 1, 2.4))).not.toContain('轉體 180')
    expect([ski.stance, ski.switched]).toEqual([null, false])
    for (const stance of [null, 'goofy'] as const) {
      const f = easy(stance, jumpMode)
      expect(names(spin(f, 1, 5.3)), `${stance}`).toEqual(['轉體 360'])
      expect([f.stance, f.switched, f.tricks]).toEqual([stance, false, 1])
    }
  })
})

describe('單板的站法', () => {
  it('整塊板橫著落地會摔；爬起來以後，習慣的那隻腳在前', () => {
    const f = easy('regular')
    spin(f, 1, 2.4)
    expect(f.switched).toBe(true)
    run(f, 1)
    // 快落地時還差四分之一圈
    f.airborne = true
    f.vy = -20
    f.y = naeba.heightAt(f.x, f.z) + 0.05
    f.spin = Math.PI / 2
    expect(names(run(f, 0.1, () => ({ steer: 0 })))).toEqual(['摔'])
    run(f, 2)
    expect([f.crash, f.stance, f.switched]).toEqual([0, 'regular', false])
  })

  it('回到滑道時重新站好', () => {
    const f = easy('goofy')
    spin(f, -1, 2.4)
    expect([f.stance, f.natural]).toEqual(['regular', 'goofy'])
    f.returnToRun()
    expect([f.stance, f.switched]).toEqual(['goofy', false])
  })

  it('輕鬆操控的速度和轉向，單板和雙板完全一樣，成績才能一起比', () => {
    const [board, ski] = (['regular', null] as const).map((stance) => {
      const f = new FreeRide(naeba, start, 'instant')
      f.stance = stance
      run(f, 40, ({ time }) => ({ steer: Math.sign(Math.sin(time * 1.3)), up: time % 5 < 2, down: time % 7 < 0.6 }), ({ finished }) => finished)
      return f
    })
    expect([board.x, board.z, board.speed, board.time]).toEqual([ski.x, ski.z, ski.speed, ski.time])
  })

  it('雪崩山路也能滑單板，轉半圈得一半的分數', () => {
    const f = new Sim(1, 'instant')
    f.stance = 'regular'
    run(f, 0.5)
    const events = spin(f, 1, 2.4)
    expect(events).toContainEqual({ type: 'trick', name: '轉體 180', points: 75 })
    expect([f.stance, f.tricks]).toEqual(['goofy', 0.5])
  })
})

describe('競速操控的單板', () => {
  /** 滑到有速度、離開滑道邊緣。 */
  function rolling(board: CarveRide['board']['id'], stance: Stance = 'regular') {
    const f = open(naeba, start, board)
    f.equip(board, stance)
    run(f, 30, () => idle, () => f.speed > 16 && f.clearance < -8 && !f.airborne)
    return f
  }

  it('換板的時候站法跟著換，雙板沒有前後刃', () => {
    const f = open(naeba, start, 'all')
    expect([f.stance, f.toe]).toEqual(['regular', 1])
    f.equip('hh', 'goofy')
    expect([f.stance, f.toe]).toEqual(['goofy', -1])
    f.equip('sl', 'goofy')
    expect([f.stance, f.toe]).toEqual([null, 0])
  })

  it('煞車時板往後刃那一側橫過來，方向不變', () => {
    for (const [stance, side] of [['regular', -1], ['goofy', 1]] as const) {
      const f = rolling('all', stance), { speed } = f
      run(f, 0.5, () => ({ down: true }))
      expect(f.speed).toBeLessThan(speed - 3)
      expect((f.pointing - f.heading) * side).toBeGreaterThan(0.9)
      run(f, 0.4)
      expect(Math.abs(f.pointing - f.heading)).toBeLessThan(0.05)
    }
  })

  it('只有公園板自己跳起來可以轉體，落地倒著滑，前後刃跟著對調', () => {
    const park = rolling('park')
    expect(names(spin(park, 1, 2.4))).toEqual(['轉體 180'])
    expect([park.stance, park.toe, park.tricks]).toEqual(['goofy', -1, 0.5])
    // 倒著滑還是一樣順著滑道
    expect(names(run(park, 6))).toEqual([])
    const all = rolling('all')
    expect(names(spin(all, 1, 2.4))).toEqual([])
    expect([all.stance, all.tricks]).toEqual(['regular', 0])
  })

  it('公園板被地形彈起來時，按著方向鍵不會變成特技', () => {
    const f = rolling('park')
    f.airborne = true
    f.vy = 6
    let most = 0
    run(f, 0.5, () => { most = Math.max(most, Math.abs(f.spin)); return { steer: 1 } })
    expect(most).toBe(0)
  })

  it('公園板跳得比平行大迴轉板高', () => {
    const top = (board: 'park' | 'pgs') => {
      const f = rolling(board)
      let most = 0
      run(f, 1.2, ({ airTime }) => { most = Math.max(most, f.y - naeba.heightAt(f.x, f.z)); return { jump: airTime < 0.3 } })
      return most
    }
    expect(top('park')).toBeGreaterThan(top('pgs') + 0.6)
  })

  it('競速練習時不做特技；過終點用後刃停下來，面向山下', () => {
    const track = layTrack(naeba, EVENTS[0])
    for (const [stance, side] of [['regular', -1], ['goofy', 1]] as const) {
      const ride = new GateRide(track, 'park', 'instant')
      ride.equip('park', stance)
      ride.go()
      run(ride, 2.5)
      const events = spin(ride, 1, 2.4)
      expect(events.some((e) => e.type === 'trick' || e.type === 'crash')).toBe(false)
      run(ride, 90, () => idle, () => ride.finished)
      run(ride, 3)
      expect([ride.finished, ride.speed]).toEqual([true, 0])
      expect(ride.slip * side).toBeGreaterThan(0.8)
    }
  })
})
