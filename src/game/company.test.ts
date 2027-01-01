import { describe, expect, it } from 'vitest'
import { findChallenge, findTogether, isTogether, LINK, markOf, pending, readChallenge, startOf, writeChallenge, type Challenge } from './challenge'
import { AHEAD, Company, entryOf } from './company'
import { FreeRide } from './freeride'
import type { Entry, Resort } from './resort'
import { RESORTS, type ResortId } from './resorts'
import { loadResort } from './resorts/local'

const HANDS_OFF = { steer: 0, up: false, down: false, jump: false, jumpTapped: false } as const
const DT = 1 / 30

const setOff = (place: Resort, { start, way, midway }: Entry) => {
  const ride = new FreeRide(place, start, 'instant')
  ride.standAt(way)
  ride.leave()
  ride.midway = midway ? way.run : null
  return ride
}
/** 放著不管滑到山腳，做成傳給朋友的那一段。 */
function record(place: Resort, entry: Entry, watch?: (r: FreeRide) => void) {
  const ride = setOff(place, entry)
  while (!ride.finished && ride.time < 400) {
    ride.update(DT, HANDS_OFF)
    watch?.(ride)
  }
  const route = ride.log.recorder.route
  if (ride.finishTime === null || !route) return null
  return writeChallenge({ name: '小美', outfit: 'mint', board: null, stance: null, course: { resort: place.id as ResortId, start: markOf(ride.start.id), crowded: false, together: true }, time: ride.finishTime, missed: 0, splits: [], marks: '', route })
}
const naeba = loadResort('naeba'), first = naeba.entryTo(naeba.runs.find((r) => naeba.shareable(r) && naeba.starts.some((s) => s.choices.includes(r)))!)
const code = record(naeba, first)!, sample = readChallenge(code) as Challenge

describe('揪朋友一起滑的連結', () => {
  it('和挑戰分得開：首頁不會當成挑戰，原本的挑戰寫法也不變', () => {
    expect(isTogether(sample)).toBe(true)
    expect(findTogether(`來滑！https://example.com/${LINK}${code}`)).toEqual(sample)
    expect(pending(LINK + code, '')).toBeNull()
    const dare: Challenge = { ...sample, course: { resort: 'naeba', start: (sample.course as { start: number }).start, crowded: true } }
    expect(findTogether(LINK + writeChallenge(dare))).toBeNull()
    expect(findChallenge(LINK + writeChallenge(dare))).toEqual(dare)
    // 第一個字是版本：舊的遊戲還讀得懂挑戰
    expect(writeChallenge(dare)[0]).not.toBe(code[0])
  })

  it.each(RESORTS.map((r) => r.id))('%s：從每一條雪道出發，朋友都站在同一條的同一個地方', (id) => {
    const place = loadResort(id)
    for (const run of place.trails.filter((r) => place.shareable(r))) {
      const entry = place.entryTo(run), ride = setOff(place, entry), { x, z } = ride
      for (let t = 0; t < 15; t += DT) ride.update(DT, HANDS_OFF)
      const again = entryOf(ride.log.recorder.route!, entry.start, place)
      expect(again?.way.run.name, run.name).toBe(run.name)
      const there = setOff(place, again!)
      expect(Math.hypot(there.x - x, there.z - z), run.name).toBeLessThan(15)
    }
  }, 120000)
})

describe('一起滑的朋友', () => {
  const start = () => ({ mate: new Company(sample.route), me: setOff(naeba, entryOf(sample.route, startOf(sample, naeba)!, naeba)!) })
  const go = ({ mate, me }: ReturnType<typeof start>, seconds: number, watch?: () => void) => {
    for (let t = 0; t < seconds; t += DT) {
      me.update(DT, HANDS_OFF)
      mate.update(DT, me)
      watch?.()
    }
  }

  it('一開始就在前面看得到的地方，一路都在附近，最後也滑到山腳', () => {
    const both = start()
    expect(both.mate.lead).toBe(AHEAD)
    let most = 0, least = Infinity
    while (!both.me.finished) go(both, DT, () => {
      most = Math.max(most, both.mate.lead)
      least = Math.min(least, both.mate.lead)
    })
    expect(most).toBeLessThan(35)
    expect(least).toBeGreaterThan(-15)
    go(both, 8)
    expect(both.mate.done).toBe(true)
  })

  it('玩家停下來，朋友也在看得到的地方停下來等，再出發就一起走', () => {
    const both = start()
    go(both, 12)
    // 煞車還會慢慢往下滑，這裡直接停住
    const still = { ...both.me, x: both.me.x, z: both.me.z, heading: both.me.heading, speed: 0 }
    for (let t = 0; t < 15; t += DT) both.mate.update(DT, still)
    expect(both.mate.waiting).toBe(true)
    expect(both.mate.lead).toBeLessThan(35)
    const { x, z } = both.mate.now
    for (let t = 0; t < 5; t += DT) both.mate.update(DT, still)
    expect(Math.hypot(both.mate.now.x - x, both.mate.now.z - z)).toBeLessThan(1)
    go(both, 12)
    expect(both.mate.waiting).toBe(false)
    expect(both.mate.lead).toBeLessThan(40)
  })

  it('玩家滑得快很多，朋友會跟上來', () => {
    const mate = new Company(sample.route), { x, z } = sample.route, me = { x: x[0], z: z[0], heading: 0, speed: 0 }
    let at = 0, worst = 0
    // 沿著朋友的路線，用 1.6 倍的速度滑
    for (let t = 0; at < x.length - 20; t += DT) {
      at = (t * 1.6) / sample.route.gap
      const i = Math.floor(at), f = at - i, px = x[i] + (x[i + 1] - x[i]) * f, pz = z[i] + (z[i + 1] - z[i]) * f
      me.speed = Math.hypot(px - me.x, pz - me.z) / DT
      me.x = px
      me.z = pz
      mate.update(DT, me)
      worst = Math.min(worst, mate.lead)
    }
    expect(worst).toBeGreaterThan(-25)
  })

  it('玩家靠過來時讓到旁邊，旁邊站不下就不讓', () => {
    for (const [free, least, most] of [[true, 1.5, 4.5], [false, 0, 0.3]] as const) {
      const mate = new Company(sample.route), ghost = new Company(sample.route)
      for (let t = 0; t < 3; t += DT) {
        const { x, z, heading } = ghost.update(DT, { ...ghost.now, x: ghost.now.x + 1e4 })
        mate.update(DT, { x, z, heading, speed: ghost.now.speed }, () => free)
      }
      // 玩家貼著路線滑；朋友離那條路線的中間多遠
      const beside = Math.abs((mate as unknown as { aside: number }).aside)
      expect(beside).toBeGreaterThanOrEqual(least)
      expect(beside).toBeLessThan(most)
    }
  })

  it('玩家去滑別的地方，朋友自己滑到山腳；回來又一起滑', () => {
    const mate = new Company(sample.route), away = { x: 1e4, z: 1e4, heading: 0, speed: 10 }
    for (let t = 0; t < 5; t += DT) mate.update(DT, away)
    expect(mate.apart).toBe(true)
    const { x, z } = mate.now
    mate.update(DT, { x, z, heading: 0, speed: 10 })
    expect(mate.apart).toBe(false)
    for (let t = 0; t < sample.time + 10; t += DT) mate.update(DT, away)
    expect(mate.done).toBe(true)
  })
})
