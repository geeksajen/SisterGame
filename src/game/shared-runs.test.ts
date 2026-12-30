import { describe, expect, it } from 'vitest'
import { FreeRide } from './freeride'
import { RESORTS } from './resorts'
import { loadResort } from './resorts/local'

const HANDS_OFF = { steer: 0, up: false, down: false, jump: false, jumpTapped: false } as const

describe('打開朋友分享的雪道', () => {
  it.each(RESORTS.map((r) => r.id))('%s 的每一條都站在自己的入口，放著不管也滑得到山腳或車站，不會摔倒', (id) => {
    const place = loadResort(id)
    for (const run of place.trails.filter((r) => place.shareable(r))) {
      const { start, way, midway } = place.entryTo(run), ride = new FreeRide(place, start, 'instant')
      expect(way.run).toBe(run)
      expect(midway).toBe(!start.choices.includes(run))
      ride.standAt(way)
      ride.leave()
      expect(place.near(ride.x, ride.z).some((n) => n.run === run) || place.groveAt(ride.x, ride.z)?.grove === run).toBe(true)
      while (!ride.finished && !(ride.dock && ride.speed < 1) && ride.time < 400 && !ride.crash) ride.update(1 / 30, HANDS_OFF)
      expect(ride.crash, run.name).toBe(0)
      expect(ride.finished || !!ride.dock, run.name).toBe(true)
      expect(ride.visited, run.name).toContain(run)
    }
  }, 120000)
})
