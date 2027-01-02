import { glide, type BoardId, type Glide } from './carve'
import { CarveRide } from './carve-ride'
import { Crowd, type CrowdLevel } from './crowd'
import type { Resort, Start } from './resort'
import type { Input, SimEvent } from './skater'
import { clamp } from './terrain'

/** 只給測試用：用競速在雪場滑，以及一個會看路的假人。 */

export const idle: Input = { steer: 0, up: false, down: false, jump: false }
export const DT = 1 / 60
/** 在腦中試滑時每一步幾秒、往前想幾步 */
const THINK = 1 / 10
const STEPS = 26

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

/** 腦中試的按法：左右按多久再放開，要不要一起煞車。 */
const KEYS: { steer: number; until: number; down: boolean }[] = [false, true].flatMap((down) => [
  { steer: 0, until: 0, down }, ...[1, -1].flatMap((steer) => [0.3, 0.8].map((until) => ({ steer, until, down }))),
])

/**
 * 像真人一樣看路：知道雪板轉不急，先想好接下來兩秒多怎麼滑，挑離人最遠、又不會出滑道的。
 * 別人接下來會往哪邊擺動並不知道，所以看得愈遠、留的空間愈多。
 */
export function careful(f: CarveRide): Input {
  const { resort } = f, sin = Math.sin(f.heading), cos = -Math.cos(f.heading), reach = f.speed * THINK * STEPS + 12
  const people = f.crowd?.near.filter((p) => (p.x - f.x) * sin + (p.z - f.z) * cos > -2 && Math.hypot(p.x - f.x, p.z - f.z) < reach) ?? []
  const slope = resort.slopeAt(f.x, f.z)
  let best = KEYS[0], low = Infinity
  for (const keys of KEYS) {
    if (keys.down && f.speed < 7) continue
    const me: Glide = { x: f.x, z: f.z, speed: f.speed, heading: f.heading, slip: f.slip, edge: f.edge, tuck: f.tuck, load: 0, bite: 0, scrub: 0, sweep: f.sweep, facing: f.facing, toe: f.toe }
    let bad = (keys.down ? 1.5 : 0) + (keys.steer ? 0.3 : 0), out = Math.max(0, f.clearance)
    for (let i = 1; i <= STEPS && bad < low; i++) {
      const t = i * THINK
      glide(me, f.board, THINK, { steer: t <= keys.until ? keys.steer : 0, up: false, down: keys.down && t < 0.8 }, 0, { ...slope, deep: clamp(out / 7, 0, 1) })
      const room = 1.6 + Math.min(2.6, t * 1.7)
      for (const p of people) {
        const gap = Math.hypot(p.x + Math.sin(p.heading) * p.speed * t - me.x, p.z - Math.cos(p.heading) * p.speed * t - me.z)
        if (gap < room) bad += (room - gap) * 5
      }
      if (i % 4) continue
      out = resort.clearance(me.x, me.z)
      bad += Math.max(0, out + 1.5) * 1.5
    }
    if (bad >= low) continue
    // 滑完這一段還是要朝著滑道的方向
    const here = f.run && resort.near(me.x, me.z).find((n) => n.run === f.run)
    if (here) bad += (1 - Math.cos(wrap(resort.pointOn(here.run, here.along + 15).heading - me.heading))) * 14 + here.gap * 0.08
    if (bad >= low) continue
    low = bad
    best = keys
  }
  return { ...idle, steer: best.steer, down: best.down }
}

/** 開一趟。給了 seed 才有人。 */
export function open(resort: Resort, start: Start, board: BoardId, level: CrowdLevel = 'empty', seed = 0) {
  const f = new CarveRide(resort, start, board, 'instant')
  if (level === 'empty') return f
  f.crowd = new Crowd(resort, level, seed)
  f.crowd.clear(f.x, f.z)
  return f
}

export function ride(f: CarveRide, limit: number, drive: (f: CarveRide) => Input = () => idle) {
  const events: SimEvent[] = []
  let input = idle
  for (let i = 0; f.finishTime === null && f.time < limit; i++) {
    // 真人也不是每一幀都在反應，每 0.15 秒看一次路
    if (i % 9 === 0) input = drive(f)
    f.update(DT, input)
    events.push(...f.events)
    f.events = []
  }
  return events
}
