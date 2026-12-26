import { clamp, createRandom, lerp, trackCenter } from './terrain'
import { themeAt } from './themes'

/** 每個區塊的長度（公尺）。區塊 i 涵蓋距離 [i*CHUNK, (i+1)*CHUNK)。 */
export const CHUNK = 40

export type ObstacleKind = 'tree' | 'rock' | 'ice' | 'log' | 'cabin'

export interface Obstacle {
  kind: ObstacleKind
  x: number
  z: number
  scale: number
  rot: number
  radius: number
  /** 高於這個離地高度就能飛過去 */
  height: number
  /** 只有橫木使用：沿 x 方向的半長 */
  halfLength: number
  color: number
  passed: boolean
}

export interface Coin { x: number; z: number; lift: number; taken: boolean }
/** z 是起點（上坡側），往 -z 延伸 length。 */
export interface Ramp { x: number; z: number; width: number; length: number; height: number }
export interface Gate {
  x: number
  z: number
  cabin: Obstacle
  state: 'pending' | 'delivered' | 'missed'
}

export interface Chunk {
  index: number
  obstacles: Obstacle[]
  coins: Coin[]
  ramps: Ramp[]
  gate: Gate | null
}

export const GATE_RADIUS = 2.5
export const LOG_HEIGHT = 0.95
/** 投遞圈與跳台依固定節奏出現，每 5 個區塊一輪。 */
const CYCLE = 5

/** 0（剛出發）到 1（最難）。 */
export const difficultyAt = (distance: number) => clamp((distance - 100) / 2900, 0, 1)

export class Course {
  private chunks = new Map<number, Chunk>()
  private phase: number
  private seed: number

  constructor(seed: number) {
    this.seed = seed
    this.phase = createRandom(seed)() * Math.PI * 2
  }

  /** 保證沒有樹石的安全路線；金幣、跳台、投遞圈都放在這條線上。 */
  lane(z: number) {
    return trackCenter(z) + Math.sin(z * 0.021 + this.phase) * 6
  }

  chunk(index: number): Chunk {
    let c = this.chunks.get(index)
    if (!c) {
      c = this.generate(index)
      this.chunks.set(index, c)
    }
    return c
  }

  dropBefore(index: number) {
    for (const k of this.chunks.keys()) if (k < index) this.chunks.delete(k)
  }

  private generate(index: number): Chunk {
    const rnd = createRandom(this.seed ^ Math.imul(index + 1000, 2654435761))
    const between = (a: number, b: number) => a + (b - a) * rnd()
    const start = index * CHUNK
    const beat = ((index % CYCLE) + CYCLE) % CYCLE
    const theme = themeAt(start + CHUNK / 2).current
    const level = difficultyAt(start)
    const chunk: Chunk = { index, obstacles: [], coins: [], ramps: [], gate: null }

    const add = (kind: ObstacleKind, x: number, z: number, scale: number): Obstacle => {
      const size = {
        tree: { radius: 0.55 * scale, height: 4.4 * scale },
        rock: { radius: 0.95 * scale, height: 1.25 * scale },
        ice: { radius: 0.75 * scale, height: 2.6 * scale },
        log: { radius: 0.5, height: LOG_HEIGHT },
        cabin: { radius: 2.5 * scale, height: 5 * scale },
      }[kind]
      const o: Obstacle = {
        kind, x, z, scale, ...size,
        rot: rnd() * Math.PI * 2, halfLength: 0, color: Math.floor(rnd() * 4), passed: false,
      }
      chunk.obstacles.push(o)
      return o
    }
    const addCabin = (side: number, z: number) => {
      const c = add('cabin', trackCenter(z) + side * between(15.5, 17), z, between(1, 1.2))
      c.rot = -side * between(0.45, 0.65)
      return c
    }

    // 投遞圈與收件小屋
    if (index > 0 && beat === 3) {
      const z = -(start + 22)
      const side = rnd() < 0.5 ? -1 : 1
      chunk.gate = { x: this.lane(z), z, cabin: addCabin(side, z - 5), state: 'pending' }
    }

    // 跳台，金幣沿著飛行弧線排
    const ramp = index > 0 && (beat === 1 || (beat === 4 && level > 0.35 && rnd() < 0.5))
    if (ramp) {
      const z = -(start + 10)
      const r: Ramp = { x: this.lane(z - 3), z, width: 5, length: 6, height: 1.7 }
      chunk.ramps.push(r)
      for (let i = 0; i < 6; i++) {
        const t = 0.2 + i * 0.18
        chunk.coins.push({ x: r.x, z: z - r.length - t * 24, lift: 2.4 + 13 * t - 11 * t * t, taken: false })
      }
    }

    // 山路兩旁的小屋
    for (let i = 0; i < theme.sideCabins; i++) {
      const z = -(start + between(4, 36))
      const side = i % 2 ? -1 : 1
      const clash = chunk.obstacles.some((o) => o.kind === 'cabin' && Math.hypot(o.x - trackCenter(z) - side * 16, o.z - z) < 9)
      if (!clash) addCabin(side, z)
    }
    const cabins = chunk.obstacles.filter((o) => o.kind === 'cabin')

    // 橫木：要跳過去，或繞開
    if (index > 5 && (beat === 2 || beat === 4) && !ramp && rnd() < 0.35 + level * 0.45) {
      const z = -(start + 30)
      const log = add('log', this.lane(z) + between(-1.5, 1.5), z, 1)
      log.halfLength = between(2.6, 3.8)
      for (let i = -2; i <= 2; i++) {
        chunk.coins.push({ x: log.x, z: z - i * 1.9, lift: 2.5 - i * i * 0.32, taken: false })
      }
    } else if (!ramp && index > 0 && rnd() < 0.7) {
      const from = start + between(2, 10)
      for (let i = 0; i < 8; i++) {
        const z = -(from + i * 2.4)
        chunk.coins.push({ x: this.lane(z), z, lift: 1, taken: false })
      }
    }

    // 雪道上的樹石，永遠讓出安全路線
    if (index >= 2) {
      const count = Math.round(lerp(2.5, 8.5, level) + rnd())
      const clearance = beat === 1 || beat === 2 || beat === 3 ? 4.2 : lerp(3.6, 2.7, level)
      for (let i = 0, tries = 0; i < count && tries < 60; tries++) {
        const z = -(start + rnd() * CHUNK)
        const x = trackCenter(z) + between(-12, 12)
        if (Math.abs(x - this.lane(z)) < clearance) continue
        if (chunk.obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < o.radius + o.halfLength + 2.6)) continue
        const roll = rnd()
        const kind = theme.id === 'ice' ? (roll < 0.6 ? 'ice' : 'rock') : roll < 0.55 ? 'tree' : 'rock'
        add(kind, x, z, kind === 'tree' ? between(0.8, 1.25) : between(0.8, 1.35))
        i++
      }
    }

    // 兩側山壁的森林與冰柱
    const scenery = (kind: 'tree' | 'ice', count: number) => {
      for (let i = 0; i < count; i++) {
        const z = -(start + rnd() * CHUNK)
        const x = trackCenter(z) + (rnd() < 0.5 ? -1 : 1) * between(15, 46)
        // 不擋住小屋正面
        if (cabins.some((c) => Math.hypot(c.x - x, c.z - z) < 6.5 || (z > c.z && z < c.z + 14 && Math.abs(c.x - x) < 5))) continue
        add(kind, x, z, kind === 'tree' ? between(0.85, 1.7) : between(1, 2.3))
      }
    }
    scenery('tree', theme.sideTrees)
    scenery('ice', theme.sideIce)
    return chunk
  }
}
