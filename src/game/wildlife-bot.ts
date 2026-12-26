import { Crowd } from './crowd'
import { DT, idle, naeba, startNamed } from './dodge-bot'
import { FreeRide } from './freeride'
import type { Input, SimEvent } from './skater'
import { Wildlife, type Animal } from './wildlife'

/** 只給測試用：帶著動物滑一趟，以及故意追著動物跑的假人。 */

export const gapTo = (a: Animal, p: { x: number; z: number }) => Math.hypot(a.x - p.x, a.z - p.z)

/** 滑一趟，每一步都交給 look 檢查。 */
export function ride(name: string, seed: number, drive: (f: FreeRide) => Input, look: (f: FreeRide, w: Wildlife) => void, people = false) {
  const f = new FreeRide(naeba, startNamed(name), 'instant'), w = new Wildlife(naeba, seed), events: SimEvent[] = []
  f.wildlife = w
  w.clear(f.x, f.z)
  if (people) {
    f.crowd = new Crowd(naeba, 'normal', seed)
    f.crowd.clear(f.x, f.z)
  }
  let input = idle
  for (let i = 0; f.finishTime === null && f.time < 260; i++) {
    if (i % 6 === 0) input = drive(f)
    f.update(DT, input)
    look(f, w)
    events.push(...f.events)
    f.events = []
  }
  return { f, w, events }
}

/** 故意去追最近的動物。 */
export function chase(f: FreeRide): Input {
  const target = [...f.wildlife!.near].sort((a, b) => gapTo(a, f) - gapTo(b, f))[0]
  if (!target || gapTo(target, f) > 90) return idle
  const off = Math.atan2(target.x - f.x, -(target.z - f.z)) - f.heading, turn = Math.atan2(Math.sin(off), Math.cos(off))
  return { ...idle, steer: Math.abs(turn) > 1.6 ? 0 : Math.max(-1, Math.min(1, turn * 4)), up: true }
}
