import { describe, expect, it } from 'vitest'
import { Alight } from './alight'
import { Ascent } from './ascent'
import { loopOf, onLoop, type Dock, type Resort, type Way } from './resort'
import { loadResort, RESORTS } from './resorts/local'

const DT = 1 / 60
/** 從這一站下車，可能要滑去的每一個入口。 */
const waysOut = (resort: Resort, { start }: Dock): Way[] => {
  const ways = resort.waysFrom(start)
  return ways.length > 1 ? ways : [{ run: start.run, along: start.along, heading: 0 }]
}
const finish = (ride: { done: boolean; update(dt: number): void }) => {
  let seconds = 0
  for (; !ride.done && seconds < 60; seconds += DT) ride.update(DT)
  return seconds
}

describe.each(RESORTS.map(({ id }) => loadResort(id)))('$name的車站', (resort) => {
  it('兩頭都有車站，或是開進大房子裡', () => {
    for (const { name, supports, ends } of resort.lifts) {
      for (const [i, end] of [supports[0], supports.at(-1)!].entries()) {
        if (resort.outside(end.x, end.z) > -40) continue
        expect(!!ends[i] || !!resort.buildingAt(end.x, end.z), `${name} ${i}`).toBe(true)
      }
    }
  })

  it('車廂繞著轉輪回頭，不會突然跳到另一側，也不會碰到雪', () => {
    for (const lift of resort.lifts) {
      const loop = loopOf(lift)
      for (const [i, middle] of [0, loop / 2].entries()) {
        const t = lift.ends[i]
        if (!t) continue
        let last = onLoop(lift, middle - 20)
        for (let s = middle - 19.5; s < middle + 20; s += 0.5) {
          const p = onLoop(lift, s)
          expect(Math.hypot(p.x - last.x, p.z - last.z), `${lift.name} ${s}`).toBeLessThan(0.62)
          expect(Math.cos(p.heading - last.heading), `${lift.name} ${s}`).toBeGreaterThan(0.9)
          if (Math.hypot(p.x - t.x, p.z - t.z) < 3) expect(p.y - resort.heightAt(p.x, p.z), `${lift.name} ${s}`).toBeGreaterThan(3.5)
          last = p
        }
      }
    }
  })

  it('每一站下車都會自己滑到雪道入口，沿路不撞東西，幾秒就到', () => {
    // 轉乘的第一條不在這裡下車
    for (const dock of resort.docks.filter((d) => !d.then)) {
      for (const way of waysOut(resort, dock)) {
        const name = `${dock.lift.name} → ${way.run.name}`, ride = new Alight(resort, dock, way, false)
        let seconds = 0
        for (let last = { ...ride }; !ride.done && seconds < 20; seconds += DT) {
          ride.update(DT)
          expect(Math.hypot(ride.x - last.x, ride.y - last.y, ride.z - last.z), name).toBeLessThan(0.4)
          expect(ride.y, name).toBeGreaterThan(resort.heightAt(ride.x, ride.z) - 0.01)
          expect(resort.postAt(ride.x, ride.z, 0.3), name).toBeNull()
          // 從大房子走出來的，前兩公尺還在門裡
          if (!dock.door || Math.hypot(ride.x - dock.door.x, ride.z - dock.door.z) > 2) expect(resort.buildingAt(ride.x, ride.z), name).toBeNull()
          last = { ...ride }
        }
        expect(seconds, name).toBeLessThan(10)
        const { x, z } = resort.pointOn(way.run, way.along + 8)
        if (ride.arrived) expect(Math.hypot(ride.x - x, ride.z - z), name).toBeLessThan(0.5)
        expect(ride.y - resort.heightAt(ride.x, ride.z), name).toBeLessThan(0.05)
      }
      // 入口就在車站旁邊的，看得到一路滑過去，不用跳接
      const top = dock.lift.supports.at(-1)!
      for (const way of waysOut(resort, dock)) {
        const { x, z } = resort.pointOn(way.run, way.along + 8)
        if (Math.hypot(x - top.x, z - top.z) < 35) expect(resort.leadOut(dock, way).length, `${dock.lift.name} → ${way.run.name}`).toBeLessThan(55)
      }
    }
  })

  it('滑到一半換一條，會順順地轉過去，沿路不撞東西', () => {
    for (const dock of resort.docks.filter((d) => !d.then)) {
      const ways = resort.waysFrom(dock.start)
      for (const from of ways) for (const to of ways) for (const part of from === to ? [] : [0.1, 0.5]) {
        const name = `${dock.lift.name}：${from.run.name} → ${to.run.name} ${part}`, ride = new Alight(resort, dock, from, false)
        while (ride.progress < part) ride.update(DT)
        ride.turnTo(to)
        let seconds = 0
        for (let last = { ...ride }; !ride.done && seconds < 20; seconds += DT) {
          ride.update(DT)
          expect(Math.hypot(ride.x - last.x, ride.z - last.z), name).toBeLessThan(0.4)
          expect(resort.postAt(ride.x, ride.z, 0.3), name).toBeNull()
          if (!dock.door || Math.hypot(ride.x - dock.door.x, ride.z - dock.door.z) > 2) expect(resort.buildingAt(ride.x, ride.z), name).toBeNull()
          last = { ...ride }
        }
        expect(seconds, name).toBeLessThan(12)
        const { x, z } = resort.pointOn(to.run, to.along + 8)
        if (ride.arrived) expect(Math.hypot(ride.x - x, ride.z - z), name).toBeLessThan(0.5)
      }
    }
  })

  it('其他人下車後去小木屋的路上，沒有柱子也沒有房子', () => {
    expect(resort.stations.length).toBeGreaterThan(5)
    for (const { lift, path, ...lodge } of resort.stations) {
      // 最後幾步是走進小木屋的門
      if (lift.ends[1]) for (const [x, z] of path.points) if (Math.hypot(x - lodge.x, z - lodge.z) > 3.2) expect(resort.postAt(x, z, 0.1) ?? resort.buildingAt(x, z), lift.name).toBeNull()
    }
  })
})

describe('下車的時機', () => {
  const resort = loadResort('naeba'), chair = resort.docks.find((d) => d.lift.kind === 'chair')!
  const arrive = (press: (ride: Ascent) => boolean) => {
    const ride = new Ascent(chair)
    ride.press()
    for (let i = 0; !ride.done && i < 60 * 20; i++) {
      if (press(ride)) ride.press()
      ride.update(DT)
    }
    return ride
  }

  it('沒按、太早按，都會自己下車；提示出現後按才算抓準', () => {
    expect(arrive(() => false).timed).toBeNull()
    expect(arrive(({ now }) => now).timed).toBe(true)
    // 先亂按的，後面再按也不算
    expect(arrive(({ near }) => near).timed).toBe(false)
  })

  it('抓準時機比較快滑到入口', () => {
    const [way] = waysOut(resort, chair)
    expect(finish(new Alight(resort, chair, way, true))).toBeLessThan(finish(new Alight(resort, chair, way, false)) - 0.3)
  })

  it('纜車是先扛著雪板走出來，穿上再滑', () => {
    const dock = resort.docks.find((d) => d.lift.kind === 'gondola' && !d.door)!, ride = new Alight(resort, dock, waysOut(resort, dock)[0], false), gaits: string[] = []
    while (!ride.done) {
      ride.update(DT)
      if (gaits.at(-1) !== ride.gait) gaits.push(ride.gait)
    }
    expect(gaits).toEqual(['walk', 'fit', 'ski'])
  })
})
