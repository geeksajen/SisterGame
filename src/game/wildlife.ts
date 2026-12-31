import { TREE_CELL, type Level, type Resort, type Run, type Tree } from './resort'
import { clamp, createRandom, damp, lerp } from './terrain'
import { say } from '../text'

/**
 * 雪場裡的野生動物：雪兔、狐狸和髭羚。
 * 永遠撞不到：這裡沒有碰撞判定，有人靠近牠們就先往旁邊跳開。
 * 平常待在滑道旁邊，雪兔和狐狸偶爾會趁玩家還遠的時候跑過滑道。
 */

export type Species = 'hare' | 'fox' | 'serow'
export const SPECIES: Record<Species, string> = say.names.species

export interface Animal {
  readonly herd: Herd
  readonly scale: number
  x: number
  y: number
  z: number
  heading: number
  speed: number
  /** 正要跑去的地方 */
  goal: { x: number; z: number; dash: boolean } | null
  /** 還要在原地待幾秒 */
  wait: number
  /** 跑了幾步，換算成角度，一步是一圈 */
  gait: number
  /** 跳離雪面多高 */
  lift: number
  /** 頭轉向哪邊（相對身體） */
  look: number
  /** 發現玩家、豎起耳朵的程度 0..1 */
  alert: number
  /** 狐狸一頭栽進雪裡抓老鼠：進行到哪裡 0..1，沒有在抓則為 0 */
  dive: number
  /** 過多久才能再改變逃跑的方向 */
  rethink: number
}

/** 一起行動的幾隻。 */
export interface Herd {
  readonly kind: Species
  readonly home: Run
  readonly animals: Animal[]
  /** 玩家已經遇到牠們了，走遠後會換個地方 */
  met: boolean
  /** 這次玩家靠近時，要不要跑過滑道；null 代表還沒決定 */
  crossing: boolean | null
  /** 上次往哪邊逃，同伴會跟著跑同一邊 */
  flight: number | null
}

/** 規則需要知道的人：玩家和滑道上的其他人。 */
interface Body { x: number; z: number; speed: number; heading: number }

/** 某一帶擋路的東西；查一次之後可以試很多個方向。 */
interface Around { trees: Tree[]; built: boolean }

interface Habit {
  /** 逃跑與平常走動的速度（公尺／秒） */
  dash: number
  stroll: number
  /** 一口氣跑多遠、一步多長、跳多高 */
  flight: number
  stride: number
  leap: number
  /** 離滑道邊緣多遠；負值是在滑道上 */
  out: [number, number]
  /** 玩家在多遠時會注意到、多近時會跑開 */
  notice: number
  shy: number
}
const HABITS: Record<Species, Habit> = {
  hare: { dash: 14, stroll: 2.4, flight: 22, stride: 2.7, leap: 0.75, out: [-5, 4], notice: 42, shy: 12 },
  fox: { dash: 12.5, stroll: 2.2, flight: 26, stride: 2.4, leap: 0.4, out: [-3, 5], notice: 50, shy: 13 },
  serow: { dash: 11.5, stroll: 1, flight: 24, stride: 3.2, leap: 0.7, out: [2, 7], notice: 65, shy: 14 },
}
/** 平均每隔幾公尺滑道有一群 */
const SPACING = 580
const MIX: Record<Level, [Species, number][]> = {
  easy: [['hare', 0.58], ['fox', 0.36], ['serow', 0.06]],
  intermediate: [['hare', 0.44], ['fox', 0.32], ['serow', 0.24]],
  advanced: [['hare', 0.3], ['fox', 0.2], ['serow', 0.5]],
}

/** 這個範圍內的動物才會動 */
const NEAR = 260
/** 換地方時至少離玩家這麼遠，才不會憑空冒出來 */
const HIDDEN = 230
/** 玩家靠近到這裡、又看得到牠們，就算遇到了；角度是離正前方多少 */
const MEET = 36
const IN_VIEW = 0.6
/** 玩家和動物的中心永遠至少離這麼遠 */
const KEEP = 2.2
/** 往前看幾秒，判斷會不會被撞上 */
const FORESEE = 1.5
/** 逃跑時考慮幾個方向 */
const WAYS = 20
/** 遠遠看到玩家時，有多少機會跑過滑道 */
const CROSS_CHANCE = 0.55

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const headingTo = (dx: number, dz: number) => Math.atan2(dx, -dz)

export class Wildlife {
  readonly herds: Herd[] = []
  /** 玩家附近的動物 */
  near: Animal[] = []
  /** 剛剛遇到的動物，讀過就清空 */
  private fresh: Herd[] = []
  /** 這一幀有哪些腳步踢起雪來 */
  puffs: { x: number; y: number; z: number }[] = []
  private readonly resort: Resort
  private readonly rnd: () => number
  private tick = 0
  private deal: number
  /** 這一幀已經有動物想過要往哪裡跑了，其他的等下一幀，畫面才不會頓 */
  private busy = false
  /** 查過的樹，下次不用重算 */
  private readonly known = new Map<number, Tree | null>()

  constructor(resort: Resort, seed: number) {
    this.resort = resort
    this.rnd = createRandom(seed)
    this.deal = this.rnd()
    for (const run of resort.runs) {
      if (!run.name || run.length < 200) continue
      const luck = this.rnd(), count = Math.floor(run.length / SPACING + luck)
      for (let i = 0; i < count; i++) this.addHerd(run, ((i + this.rnd()) * run.length) / count)
    }
  }

  private between(a: number, b: number) { return lerp(a, b, this.rnd()) }

  // ---- 安排動物 ----
  private addHerd(run: Run, along: number) {
    // 照黃金比例輪流抽，每一種都會照比例出現，不會剛好整座山都沒有髭羚
    let luck = (this.deal += 0.618034) % 1
    const kind = MIX[run.level].find(([, share]) => (luck -= share) < 0)?.[0] ?? 'hare'
    const herd: Herd = { kind, home: run, animals: [], met: false, crossing: null, flight: null }
    const add = (scale: number) => herd.animals.push({ herd, scale, x: 0, y: 0, z: 0, heading: 0, speed: 0, goal: null, wait: 0, gait: 0, lift: 0, look: 0, alert: 0, dive: 0, rethink: 0 })
    const company = this.rnd()
    add(this.between(0.95, 1.08))
    if (kind === 'hare') for (let i = company < 0.45 ? 0 : company < 0.8 ? 1 : 2; i > 0; i--) add(this.between(0.68, 0.95))
    // 狐狸和髭羚偶爾帶著一隻小的
    else if (company < 0.25) add(0.64)
    if (this.settle(herd, along, null)) this.herds.push(herd)
  }

  /** 在滑道旁找個開闊的地方安頓下來；找不到則維持原狀。 */
  private settle(h: Herd, around: number, eye: { x: number; z: number } | null) {
    const { resort } = this, { home, kind } = h, [low, high] = HABITS[kind].out
    let best: { x: number; z: number; way: number; score: number } | null = null
    for (let i = 0; i < 16; i++) {
      const along = clamp(around + this.between(-70, 70), 50, home.length - 60), side = this.rnd() < 0.5 ? -1 : 1
      const p = resort.pointOn(home, along), wide = resort.widthAt(home, along), off = side * Math.max(wide * 0.45, wide + this.between(low, high))
      const x = p.x + Math.cos(p.heading) * off, z = p.z + Math.sin(p.heading) * off
      if (eye && Math.hypot(x - eye.x, z - eye.z) < HIDDEN) continue
      if (!this.open(x, z, 1.6)) continue
      // 髭羚喜歡陡的地方；樹太密則看不到
      const score = this.rnd() - resort.forestAt(x, z) * 0.6 + (kind === 'serow' ? Math.abs(resort.gradeAlong(x, z, p.heading)) * 2 : 0)
      if (!best || score > best.score) best = { x, z, way: p.heading, score }
    }
    if (!best) return false
    for (const [i, a] of h.animals.entries()) {
      // 同伴圍在旁邊；旁邊沒有空位就擠近一點
      let x = best.x, z = best.z
      for (let k = 0; k < 8 && i; k++) {
        const turn = this.rnd() * Math.PI * 2, r = this.between(1.3, 2.6)
        x = best.x + Math.sin(turn) * r
        z = best.z - Math.cos(turn) * r
        if (this.open(x, z, 0.9) && h.animals.slice(0, i).every((o) => Math.hypot(o.x - x, o.z - z) > 1.1)) break
      }
      Object.assign(a, { x, z, y: resort.heightAt(x, z), heading: best.way + this.between(-2, 2), speed: 0, goal: null, wait: this.between(0.5, 4), lift: 0, look: 0, alert: 0, dive: 0, rethink: 0 })
    }
    h.met = false
    h.crossing = h.flight = null
    return true
  }

  private tree(i: number, j: number) {
    const key = i * 8192 + j
    let t = this.known.get(key)
    if (t !== undefined) return t
    if (this.known.size > 30000) this.known.clear()
    t = this.resort.treeAt(i, j)
    this.known.set(key, t)
    return t
  }
  /** 附近擋路的東西。每次決定要去哪裡時才查一次。 */
  private around(x: number, z: number, reach: number): Around {
    const trees: Tree[] = []
    const cell = (v: number) => Math.floor(v / TREE_CELL)
    for (let i = cell(x - reach); i <= cell(x + reach); i++) {
      for (let j = cell(z - reach); j <= cell(z + reach); j++) {
        const t = this.tree(i, j)
        if (t) trees.push(t)
      }
    }
    const { resort } = this
    return { trees, built: !!resort.buildingAt(x, z, reach) || !!resort.postAt(x, z, reach) || resort.outside(x, z) > -20 - reach }
  }

  /** 這裡是空的：沒有樹、柱子、房子或車站。 */
  private open(x: number, z: number, room: number) {
    const { resort } = this
    return resort.outside(x, z) < -20 && !resort.buildingAt(x, z, 3) && !resort.postAt(x, z, room) && resort.toFinish(x, z).gap > 45
      && resort.nearestDock(x, z).gap > 18 && this.around(x, z, room + 1.5).trees.every((t) => Math.hypot(t.x - x, t.z - z) > 0.5 * t.scale + room)
  }

  /** 從這裡往某個方向，直直跑多遠才會碰到樹或房子。 */
  private room(a: Animal, heading: number, reach: number, { trees, built }: Around) {
    const sin = Math.sin(heading), cos = -Math.cos(heading)
    let free = reach
    for (const t of trees) {
      const dx = t.x - a.x, dz = t.z - a.z, ahead = dx * sin + dz * cos
      if (ahead > 0 && ahead - 1 < free && Math.abs(-dx * cos + dz * sin) < 0.5 * t.scale + 0.7) free = Math.max(0, ahead - 1.4)
    }
    if (built) for (let s = 5; s <= free; s += 5) {
      const x = a.x + sin * s, z = a.z + cos * s
      if (this.resort.buildingAt(x, z, 2) || this.resort.postAt(x, z, 1) || this.resort.outside(x, z) > -15) return s - 5
    }
    return free
  }

  /** 讓出起點，剛出發時旁邊不會有動物被嚇到。 */
  clear(x: number, z: number, radius = 45) {
    for (const h of this.herds) if (h.animals.some((a) => Math.hypot(a.x - x, a.z - z) < radius)) this.restart(h, { x, z })
  }
  private restart(h: Herd, eye: { x: number; z: number }) { this.settle(h, this.between(50, h.home.length - 60), eye) }

  // ---- 行動 ----
  /** eye 是玩家看到的位置；坐在纜車上時沒有 skier。people 是附近的其他人。 */
  update(dt: number, eye: { x: number; z: number }, skier: Body | null = null, people: readonly Body[] = []) {
    this.puffs = []
    this.tick++
    this.busy = false
    const near: Animal[] = []
    for (const h of this.herds) {
      const gap = Math.min(...h.animals.map((a) => Math.hypot(a.x - eye.x, a.z - eye.z)))
      if (gap > HIDDEN && h.met && !this.busy) {
        this.busy = true
        this.restart(h, eye)
      }
      if (gap > NEAR) continue
      near.push(...h.animals)
      if (skier && gap < MEET && !h.met && this.tick % 6 === 0 && h.animals.some((a) => this.seen(a, skier))) {
        h.met = true
        this.fresh.push(h)
      }
      if (skier) this.cross(h, skier, gap, people)
      for (const [i, a] of h.animals.entries()) {
        this.decide(a, i, dt, skier, people)
        this.move(a, dt, skier)
      }
    }
    this.near = near
  }

  /** 玩家正面對著牠，中間也沒有樹擋住。 */
  private seen(a: Animal, skier: Body) {
    const dx = skier.x - a.x, dz = skier.z - a.z, gap = Math.hypot(dx, dz)
    if (gap > MEET || Math.abs(wrap(headingTo(-dx, -dz) - skier.heading)) > IN_VIEW) return false
    return this.room(a, headingTo(dx, dz), gap, this.around(a.x + dx / 2, a.z + dz / 2, gap / 2 + 2)) > gap - 2
  }

  /** 取出剛剛遇到的動物。 */
  meet() {
    const { fresh } = this
    if (fresh.length) this.fresh = []
    return fresh
  }

  /** 玩家還遠的時候，算準時間從前面跑過滑道，到對面時玩家還沒到。 */
  private cross(h: Herd, skier: Body, gap: number, people: readonly Body[]) {
    if (gap > 170) h.crossing = null
    if (h.kind === 'serow' || h.crossing === false || gap > 130 || skier.speed < 8) return
    const [a] = h.animals, { resort } = this
    const dx = a.x - skier.x, dz = a.z - skier.z, ahead = dx * Math.sin(skier.heading) - dz * Math.cos(skier.heading)
    if (ahead < gap * 0.8) return
    h.crossing ??= this.rnd() < CROSS_CHANCE
    if (!h.crossing || a.goal?.dash) return
    const { dash } = HABITS[h.kind], seconds = ahead / skier.speed
    const here = resort.near(a.x, a.z).find((n) => n.run === h.home)
    if (!here) return
    const p = resort.pointOn(h.home, here.along + 4)
    const side = (a.x - p.x) * Math.cos(p.heading) + (a.z - p.z) * Math.sin(p.heading) > 0 ? 1 : -1
    const wide = resort.widthAt(h.home, here.along + 4), needed = (wide * 2 + 4) / dash
    if (seconds > needed + 1.4) return
    // 不管跑不跑，這次靠近只考慮一次
    h.crossing = false
    if (seconds < needed + 0.6) return
    const off = -side * (wide + 2.5), x = p.x + Math.cos(p.heading) * off, z = p.z + Math.sin(p.heading) * off
    const way = headingTo(x - a.x, z - a.z), length = Math.hypot(x - a.x, z - a.z)
    if (this.room(a, way, length, this.around((x + a.x) / 2, (z + a.z) / 2, length / 2 + 2)) < length - 0.5) return
    const crowded = people.some((o) => {
      const ox = o.x - a.x, oz = o.z - a.z, t = ox * Math.sin(way) - oz * Math.cos(way)
      return t > -4 && t < length + 4 && Math.abs(ox * Math.cos(way) + oz * Math.sin(way)) < 9
    })
    if (crowded) return
    for (const [i, o] of h.animals.entries()) {
      // 小的跟在後面，一隻接一隻
      o.goal = { x: x + (o.x - a.x) * 0.6, z: z + (o.z - a.z) * 0.6, dash: true }
      o.wait = i * 0.28
      o.dive = 0
    }
  }

  /** 照兩個人現在的方向，接下來幾秒內最近會離多近。 */
  private closest(a: Animal, o: Body, seconds: number) {
    const dx = a.x - o.x, dz = a.z - o.z
    const vx = Math.sin(o.heading) * o.speed - Math.sin(a.heading) * a.speed, vz = -Math.cos(o.heading) * o.speed + Math.cos(a.heading) * a.speed
    const t = clamp((dx * vx + dz * vz) / (vx * vx + vz * vz + 0.01), 0, seconds)
    return Math.hypot(dx - vx * t, dz - vz * t)
  }

  private decide(a: Animal, place: number, dt: number, skier: Body | null, people: readonly Body[]) {
    const habit = HABITS[a.herd.kind]
    a.rethink -= dt
    a.wait -= dt
    let danger: Body | null = null, noticed = false
    if (skier) {
      const gap = Math.hypot(a.x - skier.x, a.z - skier.z)
      noticed = gap < habit.notice
      // 停下來慢慢靠近，可以看得比較近
      const shy = lerp(4.5, habit.shy, clamp(skier.speed / 12, 0, 1))
      const running = !!a.goal?.dash
      if (running ? this.closest(a, skier, FORESEE) < 4 : gap < shy || (skier.speed > 3 && this.closest(a, skier, FORESEE) < 5)) danger = skier
      const turn = headingTo(skier.x - a.x, skier.z - a.z) - a.heading
      a.look = damp(a.look, noticed && !running ? clamp(wrap(turn), -1.5, 1.5) : 0, 6, dt)
    } else a.look = damp(a.look, 0, 3, dt)
    a.alert = damp(a.alert, noticed || a.goal?.dash ? 1 : 0, 7, dt)

    if (!danger) danger = people.find((o) => Math.abs(o.x - a.x) < 20 && Math.abs(o.z - a.z) < 20 && (Math.hypot(o.x - a.x, o.z - a.z) < 4.5 || (o.speed > 1 && this.closest(a, o, 1.1) < 2.6))) ?? null
    if (danger) {
      if (a.rethink > 0 || this.busy) return
      this.busy = true
      this.flee(a, danger, people)
      return
    }
    if (a.goal || a.wait > 0 || this.busy) return
    this.busy = true
    this.potter(a, place, noticed)
  }

  /** 選一個離開對方路線、又不會撞到樹的方向跑。 */
  private flee(a: Animal, from: Body, people: readonly Body[]) {
    const { herd } = a, habit = HABITS[herd.kind], around = this.around(a.x, a.z, habit.flight + 2)
    const others = people.filter((o) => o !== from && Math.hypot(o.x - a.x, o.z - a.z) < 35)
    const fx = Math.sin(from.heading) * from.speed, fz = -Math.cos(from.heading) * from.speed
    let best = a.heading, bestScore = -Infinity, reach = 0
    for (let i = 0; i < WAYS; i++) {
      const way = (i / WAYS) * Math.PI * 2, sin = Math.sin(way), cos = -Math.cos(way)
      const free = this.room(a, way, habit.flight, around)
      let gap = Infinity
      for (const t of [0.25, 0.5, 0.8, 1.2, 1.6]) {
        const run = Math.min(free, habit.dash * t * 0.92)
        gap = Math.min(gap, Math.hypot(a.x + sin * run - from.x - fx * t, a.z + cos * run - from.z - fz * t))
        for (const o of others) {
          gap = Math.min(gap, Math.hypot(a.x + sin * run - o.x - Math.sin(o.heading) * o.speed * t, a.z + cos * run - o.z + Math.cos(o.heading) * o.speed * t) + 1.5)
        }
      }
      const off = this.resort.offRun(a.x + sin * free, a.z + cos * free)
      const score = Math.min(gap, 10) * 4 + Math.min(free, 14) * 0.9 + clamp(off, -6, 4) * 0.9
        - Math.abs(wrap(way - a.heading)) * 0.8 - (herd.flight === null ? 0 : Math.abs(wrap(way - herd.flight)) * 1.6)
      if (score <= bestScore) continue
      best = way
      bestScore = score
      reach = free
    }
    herd.flight = best
    herd.crossing = false
    a.goal = { x: a.x + Math.sin(best) * reach, z: a.z - Math.cos(best) * reach, dash: true }
    a.wait = a.dive = 0
    a.rethink = 0.35
  }

  /** 沒事的時候：在附近走幾步、東張西望，狐狸會抓雪裡的老鼠。 */
  private potter(a: Animal, place: number, noticed: boolean) {
    const { kind } = a.herd
    a.herd.flight = null
    if (a.dive) a.dive = 0
    a.wait = this.between(1.2, kind === 'serow' ? 9 : 4.5)
    // 發現玩家後站著不動，看他要往哪裡去
    if (noticed || kind === 'serow' && this.rnd() < 0.5) return
    if (kind === 'fox' && this.rnd() < 0.4) {
      a.dive = 0.001
      a.wait = 3.4
      return
    }
    const leader = a.herd.animals[0], centre = place ? leader : a
    const turn = this.rnd() * Math.PI * 2, r = kind === 'fox' ? this.between(4, 9) : this.between(1.2, 3)
    const x = centre.x + Math.sin(turn) * r, z = centre.z - Math.cos(turn) * r, far = Math.hypot(x - a.x, z - a.z)
    const [low, high] = HABITS[kind].out, off = this.resort.offRun(x, z)
    if (off < low - 1 || off > high + 6 || far < 0.6 || !this.open(x, z, 1)) return
    if (a.herd.animals.some((o) => o !== a && Math.hypot(o.x - x, o.z - z) < 1.2)) return
    if (this.room(a, headingTo(x - a.x, z - a.z), far, this.around(a.x, a.z, far + 2)) < far - 0.2) return
    a.goal = { x, z, dash: false }
  }

  private move(a: Animal, dt: number, skier: Body | null) {
    const { kind } = a.herd, habit = HABITS[kind]
    if (a.dive) a.dive = Math.min(1, a.dive + dt / 3.2)
    const { goal } = a
    let target = 0
    if (goal && a.wait <= 0) {
      const dx = goal.x - a.x, dz = goal.z - a.z, far = Math.hypot(dx, dz)
      if (far < 0.25) {
        a.goal = null
        a.wait = this.between(1, 3)
      } else {
        // 玩家很近時再快一點
        const hurry = goal.dash && skier ? lerp(1.7, 1, clamp((Math.hypot(a.x - skier.x, a.z - skier.z) - 4) / 6, 0, 1)) : 1
        target = Math.min((goal.dash ? habit.dash : habit.stroll) * hurry, far * 5 + 0.6)
        a.heading += wrap(headingTo(dx, dz) - a.heading) * (1 - Math.exp(-(goal.dash ? 16 : 7) * dt))
        const step = Math.min(far, a.speed * dt)
        a.x += (dx / far) * step
        a.z += (dz / far) * step
      }
    }
    a.speed = damp(a.speed, target, goal?.dash ? 11 : 6, dt)
    if (skier) this.keepAway(a, skier)
    a.y = this.resort.heightAt(a.x, a.z)

    const pace = clamp(a.speed / habit.dash, 0, 1), before = a.gait
    // 雪兔連慢慢走也是用跳的
    a.gait += (a.speed * dt * Math.PI * 2) / lerp(kind === 'hare' ? 0.9 : 1.1, habit.stride, pace)
    const hop = Math.abs(Math.sin(a.gait / 2)) * (kind === 'hare' ? Math.max(habit.leap * pace, Math.min(0.2, a.speed * 0.12)) : habit.leap * pace * pace)
    a.lift = a.speed < 0.15 ? damp(a.lift, 0, 14, dt) : hop
    if (pace > 0.5 && Math.floor(a.gait / (Math.PI * 2)) !== Math.floor(before / (Math.PI * 2))) this.puffs.push({ x: a.x, y: a.y, z: a.z })
  }

  /** 最後的保證：來不及跑開時直接往旁邊跳一步，玩家永遠不會穿過牠。 */
  private keepAway(a: Animal, skier: Body) {
    const dx = a.x - skier.x, dz = a.z - skier.z
    if (dx * dx + dz * dz >= KEEP * KEEP) return
    const sin = Math.sin(skier.heading), cos = Math.cos(skier.heading)
    const ahead = dx * sin - dz * cos, side = dx * cos + dz * sin
    const out = (side < 0 ? -1 : 1) * Math.sqrt(Math.max(0, KEEP * KEEP - ahead * ahead))
    a.x = skier.x + sin * ahead + cos * out
    a.z = skier.z - cos * ahead + sin * out
  }
}
