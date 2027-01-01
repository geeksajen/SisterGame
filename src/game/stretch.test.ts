import { describe, expect, it } from 'vitest'
import { readChallenge, markOf, writeChallenge } from './challenge'
import { Company, entryOf } from './company'
import { FreeRide } from './freeride'
import { GAP, Recorder } from './ghost'
import type { Resort, Run } from './resort'
import type { ResortId } from './resorts'
import { loadResort } from './resorts/local'
import { cut, FRESH, LONGEST, Stretches, type Stretch } from './stretch'

const HANDS_OFF = { steer: 0, up: false, down: false, jump: false, jumpTapped: false } as const
const DT = 1 / 30
const A = { ja: 'あ', name: '甲' } as Run, B = { ja: 'い', name: '乙' } as Run, LINK = { ja: '', name: '' } as Run

/** 照劇本滑：每一段是在哪裡、幾秒；'woods' 是自己鑽進樹林。 */
function play(...script: [Run | 'woods' | 'grove', number][]) {
  const s = new Stretches()
  let at = 0
  for (const [where, seconds] of script) for (let t = 0; t < seconds; t += GAP) {
    at++
    const wild = where === 'woods', grove = where === 'grove'
    s.update(at, { x: at, z: 0, clearance: wild || grove ? 5 : 0, run: wild || grove ? null : where as Run, grove: grove ? { grove: B } : null, roaming: wild, safe: { run: A } })
  }
  return s
}
const seconds = ({ from, to }: Stretch) => (to - from) * GAP

describe('剛剛那一段', () => {
  it('滑完一條、進到下一條，剛滑完的就能分享；過一陣子換成現在這條', () => {
    expect(play([A, 5]).recent).toBeNull()
    expect(play([A, 20]).done).toBeNull()
    expect(play([A, 20]).recent).toMatchObject({ names: ['甲'], wild: false })
    const s = play([A, 20], [B, 4])
    expect(s.done).toMatchObject({ names: ['甲'], wild: false })
    expect(seconds(s.done!)).toBeCloseTo(20, 0)
    expect(play([A, 20], [B, FRESH + 5]).done).toBeNull()
    expect(play([A, 20], [B, FRESH + 5]).recent!.names).toEqual(['乙'])
  })

  it('只是橫越別條，或中間經過聯絡道，還是同一段', () => {
    expect(play([A, 20], [B, 1], [A, 10]).done).toBeNull()
    expect(seconds(play([A, 20], [B, 1], [A, 10]).recent!)).toBeCloseTo(31, 0)
    const s = play([A, 20], [LINK, 15], [B, 4])
    expect(seconds(s.done!)).toBeCloseTo(20, 0)
  })

  it('官方樹林也算一段', () => {
    expect(play([A, 20], ['grove', 15], [A, 4]).done).toMatchObject({ names: ['乙'], wild: false })
  })

  it('自己鑽樹林：從離開雪道前一點開始，到接上新的雪道', () => {
    const s = play([A, 20], ['woods', 15], [B, 4]).done!
    expect(s).toMatchObject({ names: ['甲', '乙'], wild: true })
    expect(seconds(s)).toBeCloseTo(20, 0)
    expect(play([A, 20], ['woods', 15], [A, 4]).done).toMatchObject({ names: ['甲'], wild: true })
    // 只切過彎角的不算
    expect(play([A, 20], ['woods', 3], [A, 4]).done).toBeNull()
  })

  it('太長只留 3 分鐘：雪道留最後，鑽樹林的留開頭', () => {
    const recorder = new Recorder()
    for (let i = 0; i <= 2000; i++) recorder.add(i * GAP, i, 0, 1)
    const run = cut(recorder, { names: [], wild: false, from: 0, to: 2000 }, () => true)!, wild = cut(recorder, { names: [], wild: true, from: 100, to: 2000 }, () => true)!
    expect((run.x.length - 1) * run.gap).toBeCloseTo(LONGEST, 0)
    expect(run.x.at(-1)).toBeGreaterThan(1995)
    expect(wild.x[0]).toBeCloseTo(100, 0)
    expect([run.lift[0], run.lift.at(-1)]).toEqual([0, 0])
    // 站不上去的地方就晚一點開始
    expect(cut(recorder, { names: [], wild: false, from: 0, to: 500 }, (r) => r.x[0] >= 50)!.x[0]).toBeCloseTo(50, 0)
  })
})

/** 滑到剛好有一段可以分享。steer 決定左右。 */
function until(place: Resort, from: string, steer: (r: FreeRide) => number, want: (s: Stretch) => boolean) {
  const entry = place.entryTo(place.trails.find((r) => r.name === from)!), ride = new FreeRide(place, entry.start, 'instant')
  ride.standAt(entry.way)
  ride.leave()
  while (!ride.finished && ride.time < 300) {
    ride.update(DT, { ...HANDS_OFF, steer: steer(ride) })
    const { done } = ride.log.stretches
    if (done && want(done)) break
  }
  return ride
}
function send(place: Resort, ride: FreeRide) {
  const s = ride.log.stretches.done!, route = cut(ride.log.recorder, s, (r) => !!entryOf(r, ride.start, place))!
  const code = writeChallenge({ name: '小美', outfit: 'mint', board: null, stance: null, course: { resort: place.id as ResortId, start: markOf(ride.start.id), crowded: false, together: true }, time: (route.x.length - 1) * route.gap, missed: 0, splits: [], marks: '', route })
  const got = readChallenge(code)
  if (typeof got === 'string') throw new Error(got)
  // 資料庫只收這個長度
  expect(code.length).toBeGreaterThanOrEqual(80)
  expect(code.length).toBeLessThan(1500)
  return { got, entry: entryOf(got.route, ride.start, place)! }
}

describe('真的雪場', () => {
  it.each(['naeba', 'nekoma', 'rusutsu', 'kiroro'] as const)('%s：每個起點放著滑，路上滑完的每一段朋友都站得上去，停在那一段的最後', (id) => {
    const place = loadResort(id)
    let count = 0
    for (const start of place.starts) {
      const ride = new FreeRide(place, start, 'instant'), seen = new Set<Stretch>()
      ride.leave()
      while (!ride.finished && ride.time < 400) {
        ride.update(DT, HANDS_OFF)
        const { done } = ride.log.stretches
        if (!done || seen.has(done)) continue
        seen.add(done)
        count++
        const { got, entry } = send(place, ride), me = new FreeRide(place, start, 'instant'), { route } = got
        me.standAt(entry.way)
        expect(Math.hypot(me.x - route.x[0], me.z - route.z[0]), `${start.name} ${done.names}`).toBeLessThan(40)
        // 帶到最後就停下來，不會衝過頭
        const mate = new Company(route, true), from = { x: route.x.at(-1)!, z: route.z.at(-1)! }
        for (let t = 0; t < 300 && !mate.done; t += DT) {
          const { x, z, heading } = mate.now
          mate.update(DT, { x: x - Math.sin(heading) * 7, z: z + Math.cos(heading) * 7, heading, speed: 15 })
        }
        expect(mate.done, `${start.name} ${done.names}`).toBe(true)
        for (let t = 0; t < 5; t += DT) mate.update(DT, { ...from, heading: 0, speed: 0 })
        expect(mate.now.speed).toBe(0)
        expect(Math.hypot(mate.now.x - from.x, mate.now.z - from.z)).toBeLessThan(10)
      }
    }
    expect(count).toBeGreaterThan(0)
  }, 120000)

  it('自己從雪道旁邊鑽進樹林，滑到別條雪道，就是一段新發現的路', () => {
    const place = loadResort('nekoma')
    let found = 0
    for (const run of place.runs.filter((r) => place.shareable(r)).slice(0, 12)) for (const side of [-1, 1]) {
      const ride = until(place, run.name, (r) => (r.time > 8 && r.time < 10.5 ? side : 0), (s) => s.wild)
      const { done } = ride.log.stretches
      if (!done?.wild) continue
      found++
      const { got, entry } = send(place, ride)
      expect(done.names[0]).toBeTruthy()
      // 先站在雪道上
      expect(place.clearance(got.route.x[0], got.route.z[0]), run.name).toBeLessThan(6)
      expect(entry).toBeTruthy()
    }
    expect(found).toBeGreaterThan(0)
  }, 120000)
})
