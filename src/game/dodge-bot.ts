import { Crowd, type CrowdLevel } from './crowd'
import { FreeRide } from './freeride'
import type { Start } from './resort'
import { loadResort } from './resorts/local'
import type { Input, SimEvent } from './skater'

/** 只給測試用：在有人的雪場開一趟，以及一個會看路的假人。 */

export const naeba = loadResort('naeba')
export const idle: Input = { steer: 0, up: false, down: false, jump: false }
export const DT = 1 / 60
export const startNamed = (name: string) => naeba.starts.find((s) => s.name === name)!

export function open(start: Start, level: CrowdLevel, seed: number) {
  const f = new FreeRide(naeba, start, 'instant')
  f.crowd = new Crowd(naeba, level, seed)
  f.crowd.clear(f.x, f.z)
  return f
}

/** 像真人一樣看路：盯著前方幾秒內會碰到的人，往比較空的那一側繞。 */
export function careful(f: FreeRide): Input {
  const sin = Math.sin(f.heading), cos = -Math.cos(f.heading)
  const reach = Math.max(18, f.speed * 2.4)
  const edge = f.run ? naeba.near(f.x, f.z).find((n) => n.run === f.run) : undefined
  const centre = edge && naeba.pointOn(edge.run, edge.along + f.speed)
  // 每個方向各看一條路，挑離人最遠、又不會出滑道的
  let best = 0, bestCost = Infinity
  for (const turn of [0, -0.12, 0.12, -0.25, 0.25, -0.4, 0.4, -0.6, 0.6]) {
    const s = Math.sin(f.heading + turn), c = -Math.cos(f.heading + turn)
    let cost = Math.abs(turn) * 1.2
    for (const p of f.crowd!.near) {
      const dx = p.x - f.x, dz = p.z - f.z
      if (dx * sin + dz * cos < -1 || Math.hypot(dx, dz) > reach) continue
      const seconds = Math.max(0, dx * s + dz * c) / Math.max(4, f.speed)
      const px = dx + Math.sin(p.heading) * p.speed * seconds, pz = dz - Math.cos(p.heading) * p.speed * seconds
      const gap = Math.hypot(px - s * f.speed * seconds, pz - c * f.speed * seconds)
      cost += Math.max(0, 4 - gap) * 3
    }
    const x = f.x + s * reach * 0.6, z = f.z + c * reach * 0.6
    cost += Math.max(0, naeba.clearance(x, z) + 1.5) * 1.4
    if (centre) cost += Math.hypot(centre.x - x, centre.z - z) * 0.05
    if (cost < bestCost) {
      bestCost = cost
      best = turn
    }
  }
  return { ...idle, steer: Math.abs(best) > 0.05 ? Math.sign(best) : 0, down: bestCost > 5 && f.speed > 9 }
}

export function ride(f: FreeRide, limit: number, drive: (f: FreeRide) => Input) {
  const events: SimEvent[] = []
  let input = idle
  for (let i = 0; f.finishTime === null && f.time < limit; i++) {
    // 真人也不是每一幀都在反應，每 0.1 秒看一次路
    if (i % 6 === 0) input = drive(f)
    f.update(DT, input)
    events.push(...f.events)
    f.events = []
  }
  return events
}
