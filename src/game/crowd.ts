import { knock, THEIR_TIME, Tumble, TWIRL, type Knock } from './knock'
import { SHOULDER_STEP, type Dock, type Level, type Resort, type Run } from './resort'
import { clamp, createRandom, damp, lerp } from './terrain'

/**
 * 雪場裡的其他人：順著滑道轉彎的滑雪客、排成一列的滑雪教室、會突然跌坐的初學者，還有在路邊休息的人。
 * 每個人都跟著滑道的長度位置前進，左右擺動是長度的函式，所以不會滑進樹林；
 * 在大雪坡上會散開到滑道兩側（Resort.shoulders），位置都挑沿路沒有樹和柱子的。
 * 因為跟著長度走， * 滑雪教室的學生也會剛好沿著教練的路線走。離玩家遠的人更新得比較少。
 */

export type CrowdLevel = 'empty' | 'normal' | 'busy'
export type GroupKind = 'skiers' | 'lesson' | 'beginner' | 'rest'
/** 站在雪地上的樣子：雙板、內八、單板 */
export type Stance = 'ski' | 'wedge' | 'board'

export interface Person {
  readonly group: Group
  readonly stance: Stance
  readonly scale: number
  /** 第幾種配色 */
  readonly look: number
  /** 手上有沒有雪杖 */
  readonly poles: boolean
  x: number
  y: number
  z: number
  heading: number
  speed: number
  /** 往右轉的程度 -1..1 */
  turn: number
  /** 上半身轉向哪邊，聊天時面對彼此 */
  facing: number
  /** 坐在雪地上的程度 0..1 */
  sit: number
  /** 還要坐在雪地上幾秒 */
  down: number
  /** 剛被玩家撞出去，還沒站好 */
  thrown: Tumble | null
  /** 滑道在這裡的前進方向 */
  way: number
  run: Run
  along: number
  /** 可以用整片大雪坡；false 代表只待在滑道裡 */
  open: boolean
  /** 在隊伍裡落後領頭的人多少公尺 */
  readonly back: number
  lane: number
  phase: number
  /** 為了閃開前面的人多偏了多少 */
  dodge: number
  /** 滑完了，正要去排隊的車站，以及排在第幾個 */
  dock: Dock | null
  queue: number
  /** 已經離開，等著從別的地方重新出發 */
  gone: boolean
}

export interface Group {
  readonly id: number
  readonly kind: GroupKind
  readonly home: Run
  readonly people: Person[]
  /** 左右擺動的幅度（公尺）與疏密 */
  readonly amp: number
  readonly wave: number
  readonly pace: number
  /** 還沒更新的時間 */
  debt: number
  /** 初學者再過幾秒會跌倒 */
  slip: number
  /** 玩家正從旁邊經過：最近曾經多近、有沒有撞到 */
  watch: { closest: number; hit: boolean } | null
}

/** 玩家繞過一群人的結果。 */
export interface Pass { kind: GroupKind; people: number; nice: boolean }

/** 人群需要知道的玩家狀態。 */
interface Body { x: number; z: number; speed: number; heading: number; crash: number; finished: boolean }

/** 每隔幾公尺一群人 */
const SPACING: Record<Level, number> = { easy: 85, intermediate: 105, advanced: 125 }
const BUSY = 0.55
/** 半寬不到這麼多的路段不放人，不然留不出過得去的路 */
const NARROW = 7
/** 大雪坡比滑道寬，人也多一點，最多多到幾倍 */
const SPREAD = 1.6
/** 離樹和柱子至少這麼遠 */
const BERTH = 1.6
/** 滑道快變窄時，提早這麼遠開始往中間靠 */
const FUNNEL = 18
const MIX: Record<Level, [GroupKind, number][]> = {
  easy: [['lesson', 0.24], ['beginner', 0.26], ['skiers', 0.28], ['rest', 0.22]],
  intermediate: [['lesson', 0.08], ['beginner', 0.06], ['skiers', 0.64], ['rest', 0.22]],
  advanced: [['skiers', 0.84], ['rest', 0.16]],
}
/** 一般滑雪客的時速（公尺／秒）範圍、擺動幅度與一個來回的長度 */
const PACE: Record<Level, [number, number]> = { easy: [5.5, 8], intermediate: [7.5, 10.5], advanced: [8.5, 12.5] }
const SWING: Record<Level, [number, number]> = { easy: [4, 44], intermediate: [3.5, 38], advanced: [2.6, 26] }

/** 這個範圍內的人每次都更新，也才會互相閃避 */
const NEAR = 260
/** 遠處的人隔幾次更新一次 */
const LAZY = 6
/** 重新出發的地方至少離玩家這麼遠，才不會憑空冒出來 */
const HIDDEN = 230
/** 教室裡前後兩人的距離 */
const LESSON_GAP = 3.3
/** 玩家和人的中心靠這麼近就是撞到；繞過時至少要離這麼遠才算有禮貌 */
const TOUCH = 0.85
const POLITE = 2.2
/** 玩家慢到這樣就不會撞倒人 */
const SLOW = 3
/** 往旁邊讓開時走多快 */
const ASIDE = 5
/** 離這麼遠就不算是繞過他 */
const PASS_RANGE = 9
/** 配色：前三種留給教練和學生 */
export const LOOKS = { coach: 0, pupils: [1, 2, 3], guests: [4, 5, 6, 7, 8, 9, 10, 11, 12, 13] }

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

export class Crowd {
  readonly level: CrowdLevel
  readonly groups: Group[] = []
  /** 玩家附近的人 */
  near: Person[] = []
  private readonly resort: Resort
  private readonly rnd: () => number
  private tick = 0
  private skier: Body | null = null

  constructor(resort: Resort, level: CrowdLevel, seed: number) {
    this.resort = resort
    this.level = level
    this.rnd = createRandom(seed)
    if (level === 'empty') return
    for (const run of resort.runs) {
      if (!run.name || run.length < 200 || [...resort.moguls, ...resort.powder, ...resort.parks].some((m) => m.run === run)) continue
      const top = this.topOf(run), end = this.endOf(run) - top
      if (end < 100) continue
      const count = Math.round(end / (SPACING[run.level] * (level === 'busy' ? BUSY : 1)) * this.spread(run, top, top + end))
      for (let i = 0; i < count; i++) this.addGroup(run, top + ((i + 0.15 + this.rnd() * 0.7) * end) / count)
    }
  }

  private between(a: number, b: number) { return lerp(a, b, this.rnd()) }
  private pick<T>(list: readonly T[]) { return list[Math.floor(this.rnd() * list.length)] }
  /** 從哪裡開始可以有人：最後一段窄路以後。整條都窄就沒有。 */
  private topOf(run: Run) {
    if (!run.widths) return run.width < NARROW ? run.length : 0
    const last = run.widths.findLastIndex((w) => w < NARROW)
    return last < 0 ? 0 : run.reach[last] + FUNNEL
  }
  /** 滑到哪裡就要接到下一條滑道，或到了終點。 */
  private endOf(run: Run) { return this.resort.ending(run)?.at ?? run.length }

  /** 算上兩側的雪坡，平均比滑道寬幾倍。 */
  private spread(run: Run, from: number, to: number) {
    const { left, right } = this.resort.shoulders(run)
    let sum = 0, count = 0
    for (let i = Math.ceil(from / SHOULDER_STEP); i * SHOULDER_STEP <= to; i++, count++) sum += (left[i] + right[i]) / 2 / this.resort.widthAt(run, i * SHOULDER_STEP)
    return clamp(sum / count, 1, SPREAD)
  }

  // ---- 安排人 ----
  private addGroup(run: Run, along: number) {
    let luck = this.rnd()
    const kind = MIX[run.level].find(([, share]) => (luck -= share) < 0)?.[0] ?? 'skiers'
    const [amp, period] = kind === 'lesson' ? [4.4, 46] : kind === 'beginner' ? [3.2, 30] : kind === 'rest' ? [0, 40] : SWING[run.level]
    const group: Group = {
      id: this.groups.length, kind, home: run, people: [], amp: amp * this.between(0.85, 1.1), wave: (Math.PI * 2) / (period * this.between(0.9, 1.15)),
      pace: kind === 'lesson' ? this.between(3.8, 4.8) : kind === 'beginner' ? this.between(2.6, 3.6) : kind === 'rest' ? 0 : this.between(...PACE[run.level]),
      debt: 0, slip: this.between(3, 14), watch: null,
    }
    const add = (stance: Stance, scale: number, look: number, poles: boolean, back: number, facing = 0) => {
      group.people.push({
        group, stance, scale, look, poles, back, facing, run, along: 0, open: false, lane: 0, phase: 0, x: 0, y: 0, z: 0, heading: 0, speed: 0,
        turn: 0, sit: 0, down: 0, thrown: null, way: 0, dodge: 0, dock: null, queue: 0, gone: true,
      })
    }
    const guest = (back: number, facing = 0, board = 0.4) => {
      const boarder = this.rnd() < board, child = this.rnd() < 0.22
      add(boarder ? 'board' : 'ski', child ? 0.88 : this.between(1.12, 1.24), this.pick(LOOKS.guests), !boarder && !child, back, facing)
    }
    if (kind === 'lesson') {
      add('ski', 1.22, LOOKS.coach, true, 0)
      const pupils = 4 + Math.floor(this.rnd() * 2)
      for (let i = 1; i <= pupils; i++) add('wedge', this.between(0.78, 0.9), LOOKS.pupils[i % 3], false, i * LESSON_GAP)
    } else if (kind === 'beginner') add('wedge', this.rnd() < 0.5 ? 0.88 : 1.16, this.pick(LOOKS.guests), true, 0)
    else if (kind === 'rest') {
      // 坐著休息的幾乎都是單板，站著聊天的兩個人面對面
      if (this.rnd() < 0.55) for (let i = 0, n = 1 + Math.floor(this.rnd() * 3); i < n; i++) guest(i * 1.7, 0, 0.8)
      else for (const side of [1, -1]) guest(side > 0 ? 0 : 2, side * 0.95, 0)
    } else for (let i = 0, luck = this.rnd(), n = luck < 0.55 ? 1 : luck < 0.9 ? 2 : 3; i < n; i++) guest(i * 9)
    this.groups.push(group)
    this.settle(group, along)
  }

  /** 把一群人放到自己滑道上的某個位置。 */
  private settle(g: Group, along: number) {
    const { home } = g
    const width = this.widthFor(home, along), amp = this.ampOn(g, home), room = Math.max(0, width - amp - 1.3)
    // 先在整片雪坡上找，找不到沿路都沒有東西擋著的，就待在滑道裡
    let lane = 0, open = this.sideFor(home, along, 1, true) + this.sideFor(home, along, -1, true) > width * 2 + 4
    for (let i = 0; i < 8 && open; i++) {
      if (g.kind === 'rest') {
        const side = this.rnd() < 0.5 ? -1 : 1
        lane = side * this.between(width - 2.6, Math.max(width - 1.2, this.sideFor(home, along, side, true) - 1.2))
      } else lane = this.between(Math.min(0, amp + 1.3 - this.sideFor(home, along, -1, true)), Math.max(0, this.sideFor(home, along, 1, true) - amp - 1.3))
      if (this.free(home, along - 20, g.kind === 'rest' ? along + 6 : Infinity, lane, amp + (g.kind === 'skiers' ? 4 : 0))) break
      if (i === 7) open = false
    }
    if (!open) lane = g.kind === 'rest' ? (this.rnd() < 0.5 ? -1 : 1) * (width - this.between(1.2, 2.6)) : this.between(-room, room)
    const phase = this.rnd() * Math.PI * 2, sitting = g.kind === 'rest' && !g.people.some((p) => p.facing)
    for (const p of g.people) {
      Object.assign(p, { open, run: home, along: Math.max(0, along - p.back), lane, phase, dodge: 0, dock: null, gone: false, down: 0, thrown: null, sit: sitting ? 1 : 0, speed: g.pace })
      if (g.kind === 'skiers' && p.back) {
        // 一起滑的朋友各走各的，不會踩同一條線
        p.lane = this.within(p, lane + (p.back % 2 ? 4 : -4) * (lane > 0 ? -1 : 1), amp)
        p.phase = phase + 1.6
      }
      this.place(p, 0)
      p.heading = p.way + (p.facing ? Math.PI / 2 : 0)
    }
    g.watch = null
  }

  /** 找個玩家看不到、旁邊也沒有別人的地方重新出發。 */
  private restart(g: Group, eye: { x: number; z: number }) {
    const end = this.endOf(g.home), length = this.topOf(g.home) + g.people.at(-1)!.back
    for (let i = 0; i < 4; i++) {
      const along = g.kind === 'rest' || i ? this.between(length + 5, Math.max(length + 6, end * 0.85)) : length + 4
      const { x, z } = this.resort.pointOn(g.home, along)
      if (Math.hypot(x - eye.x, z - eye.z) < HIDDEN) continue
      if (this.groups.some((o) => o !== g && o.people.some((p) => !p.gone && Math.hypot(p.x - x, p.z - z) < 24))) continue
      this.settle(g, along)
      // 散開到旁邊的雪坡上，可能反而離玩家比較近
      if (g.people.every((p) => Math.hypot(p.x - eye.x, p.z - eye.z) > HIDDEN - 15)) return
      for (const p of g.people) p.gone = true
    }
  }

  /** 讓出起點，剛出發時前面不會有人。 */
  clear(x: number, z: number, radius = 45) {
    for (const g of this.groups) {
      if (g.people.some((p) => !p.gone && Math.hypot(p.x - x, p.z - z) < radius)) for (const p of g.people) p.gone = true
    }
    this.near = this.near.filter((p) => !p.gone)
  }

  // ---- 前進 ----
  /** eye 是玩家看到的位置；坐在纜車上時沒有 skier。 */
  update(dt: number, eye: { x: number; z: number }, skier: Body | null = null) {
    this.tick++
    this.skier = skier
    const near: Person[] = []
    for (const g of this.groups) {
      g.debt += dt
      const away = this.distance(g, eye)
      if (away > NEAR && (this.tick + g.id) % LAZY) continue
      const step = Math.min(g.debt, 0.25)
      g.debt = 0
      if (away === Infinity) {
        this.restart(g, eye)
        continue
      }
      this.moveGroup(g, step, eye)
      for (const p of g.people) if (!p.gone && Math.hypot(p.x - eye.x, p.z - eye.z) < NEAR) near.push(p)
    }
    this.near = near
    if (skier) for (const p of near) this.giveWay(p, skier, dt)
  }

  /** 一群人裡離得最近的；都離開了則是 Infinity。 */
  private distance(g: Group, eye: { x: number; z: number }) {
    let best = Infinity
    for (const p of g.people) if (!p.gone) best = Math.min(best, Math.hypot(p.x - eye.x, p.z - eye.z))
    return best
  }

  private moveGroup(g: Group, dt: number, eye: { x: number; z: number }) {
    if (g.kind === 'beginner' && (g.slip -= dt) < 0) {
      g.people[0].down = this.between(3.5, 6)
      g.slip = this.between(12, 26)
    }
    const [leader] = g.people
    // 前面有人跌倒，後面的整排停下來等
    let hold = false
    for (const p of g.people) {
      if (p.gone) continue
      p.down = Math.max(0, p.down - dt)
      const resting = g.kind === 'rest' && !p.facing
      p.sit = damp(p.sit, p.down > 0 || resting ? 1 : 0, 9, dt)
      if (p.thrown) {
        hold ||= g.kind === 'lesson'
        this.toss(p, p.thrown, dt)
        continue
      }
      if (g.kind === 'rest') continue
      if (p.dock) {
        this.line(p, dt, eye)
        continue
      }
      let target = p.down > 0 || hold ? 0 : g.pace
      if (p.down > 0 && g.kind === 'lesson') hold = true
      // 落後的學生會趕上去
      if (g.kind === 'lesson' && p !== leader && !leader.gone && p.run === leader.run) target *= clamp(1 + (leader.along - p.along - p.back) * 0.12, 0, 1.6)
      target = this.avoid(p, target, dt)
      p.speed = damp(p.speed, target, p.down > 0 ? 6 : 1.8, dt)

      const a = p.along * g.wave + p.phase, amp = this.ampOn(g, p.run)
      p.along += (p.speed * dt) / Math.hypot(1, amp * g.wave * Math.cos(a))
      p.turn = damp(p.turn, -Math.sin(a) * clamp(p.speed / 7, 0, 1), 8, dt)
      this.follow(p, eye)
      if (p.gone || p.dock) continue
      p.lane = damp(p.lane, this.within(p, p.lane, amp), 0.9, dt)
      this.place(p, dt)
    }
  }

  /** 被撞出去的人先飛再滑，不會撞倒別人；站好以後，從停下來的地方接回滑道。 */
  private toss(p: Person, thrown: Tumble, dt: number) {
    // 遠處的人很久才更新一次，分成小步才不會穿過樹
    const steps = Math.ceil(dt / 0.02)
    for (let i = 0; i < steps; i++) {
      const { x, z } = thrown.step(dt / steps)
      if (this.resort.solidAt(p.x + x, p.z + z)) thrown.stop()
      else {
        p.x += x
        p.z += z
        p.heading += Math.hypot(x, z) * TWIRL[thrown.blow] * (p.look % 2 ? 1 : -1)
      }
    }
    p.y = this.resort.heightAt(p.x, p.z) + thrown.height
    p.turn = damp(p.turn, 0, 8, dt)
    if (p.group.kind !== 'rest') p.speed = 0
    if (thrown.age < THEIR_TIME[thrown.blow]) return
    p.thrown = null
    if (p.group.kind !== 'rest' && !p.dock) this.join(p, p.run, p.along)
  }

  /** 人可以用的半寬：現在這裡和前面一點，取窄的。 */
  private widthFor(run: Run, along: number) { return Math.min(this.resort.widthAt(run, along), this.resort.widthAt(run, along + FUNNEL)) }
  /** 往某一側可以用到離中線多遠。open 是把滑道旁邊的大雪坡也算進去。 */
  private sideFor(run: Run, along: number, side: number, open: boolean) {
    if (!open) return this.widthFor(run, along)
    const { left, right } = this.resort.shoulders(run), list = side < 0 ? left : right
    const at = (s: number) => {
      const i = clamp(s / SHOULDER_STEP, 0, list.length - 1), low = Math.floor(i)
      return lerp(list[low], list[Math.min(low + 1, list.length - 1)], i - low)
    }
    return Math.min(at(along), at(along + FUNNEL))
  }
  /** 把左右位置收在可以用的範圍裡，留下擺動的空間。 */
  private within({ run, along, open }: Pick<Person, 'run' | 'along' | 'open'>, lane: number, amp: number) {
    const room = (side: number) => Math.max(0, this.sideFor(run, along, side, open) - amp - 1.3)
    return clamp(lane, -room(-1), room(1))
  }
  /** 照這個左右位置一路滑過去，會不會碰到樹或柱子。 */
  private free(run: Run, from: number, to: number, lane: number, amp: number) {
    return !this.resort.shoulders(run).things.some((t) => t.along > from && t.along < to && Math.abs(t.side - this.within({ run, along: t.along, open: true }, lane, amp)) < amp + t.radius + BERTH)
  }
  private ampOn(g: Group, run: Run) { return Math.min(g.amp, run.width * 0.42) }

  /** 滑道中線上的位置。方向是前後各看一段取平均，折角處才不會突然往旁邊跳。 */
  private centre(run: Run, along: number) {
    const a = this.resort.pointOn(run, along - 7), b = this.resort.pointOn(run, along + 7), { x, z } = this.resort.pointOn(run, along)
    return { x, z, way: Math.atan2(b.x - a.x, -(b.z - a.z)) }
  }

  /** 依滑道上的位置算出座標與方向。dt 為 0 時直接到位。 */
  private place(p: Person, dt: number) {
    const { run, along, group } = p, c = this.centre(run, along), amp = this.ampOn(group, run)
    // 剛從別條滑道接過來的人可能還在外側，讓他慢慢靠進來
    const edge = (side: number) => Math.max(this.sideFor(run, along, side, p.open) - 0.8, Math.abs(p.lane) + amp)
    const side = clamp(p.lane + p.dodge + amp * Math.sin(along * group.wave + p.phase), -edge(-1), edge(1))
    p.way = c.way
    const x = c.x + Math.cos(p.way) * side, z = c.z + Math.sin(p.way) * side
    if (dt > 0 && Math.hypot(x - p.x, z - p.z) > 0.004) p.heading += wrap(Math.atan2(x - p.x, -(z - p.z)) - p.heading) * (1 - Math.exp(-9 * dt))
    p.x = x
    p.z = z
    p.y = this.resort.heightAt(x, z)
  }

  /** 滑到盡頭：遠處的直接離開；玩家看得到的接著滑下一條，或過終點線去排隊。 */
  private follow(p: Person, eye: { x: number; z: number }) {
    if (Math.hypot(p.x - eye.x, p.z - eye.z) > NEAR) {
      p.gone = p.run !== p.group.home || p.along >= this.endOf(p.run) - 1
      return
    }
    if (p.along < this.endOf(p.run) - 1) return
    const { resort } = this, next = resort.ending(p.run)?.run
    if (!next) {
      p.dock = resort.nearestDock(p.x, p.z, true).dock
      p.queue = this.near.filter((o) => o !== p && o.dock === p.dock).length
      p.dodge = 0
      return
    }
    this.join(p, next, resort.ending(p.run)!.along)
  }

  /** 從現在站的地方接上一條滑道，位置和擺動都接得起來；guess 是大概在滑道的哪裡。 */
  private join(p: Person, next: Run, guess: number) {
    const { group } = p
    let along = this.resort.near(p.x, p.z).find((n) => n.run === next)?.along ?? guess
    let c = this.centre(next, along)
    // 平滑過的方向和路線本身差一點，前後挪到剛好在他的正旁邊
    for (let i = 0; i < 12; i++) {
      along = clamp(along + (p.x - c.x) * Math.sin(c.way) - (p.z - c.z) * Math.cos(c.way), 0, next.length)
      c = this.centre(next, along)
    }
    p.phase += (p.along - along) * group.wave
    p.run = next
    p.along = along
    p.lane = (p.x - c.x) * Math.cos(c.way) + (p.z - c.z) * Math.sin(c.way) - this.ampOn(group, next) * Math.sin(along * group.wave + p.phase)
    p.open = this.free(next, along - 5, Infinity, p.lane, this.ampOn(group, next))
    p.dodge = 0
  }

  /** 過了終點線，滑到車站旁邊排隊；玩家離開後就當作上車了。 */
  private line(p: Person, dt: number, eye: { x: number; z: number }) {
    const dock = p.dock!, sin = Math.sin(dock.heading), cos = -Math.cos(dock.heading)
    if (Math.hypot(dock.x - eye.x, dock.z - eye.z) > NEAR * 0.6) {
      p.gone = true
      return
    }
    // 兩排站在搭車處的兩側，中間留給玩家
    const side = p.queue % 2 ? 4.4 : -4.4, back = 1 + Math.floor(p.queue / 2) * 1.8
    const x = dock.x - cos * side - sin * back, z = dock.z + sin * side - cos * back
    const far = Math.hypot(x - p.x, z - p.z)
    p.speed = damp(p.speed, p.down > 0 ? 0 : Math.min(6, far * 0.9), 2.5, dt)
    p.turn = damp(p.turn, 0, 5, dt)
    if (far > 0.3) {
      p.x += ((x - p.x) / far) * p.speed * dt
      p.z += ((z - p.z) / far) * p.speed * dt
      p.y = this.resort.heightAt(p.x, p.z)
    }
    const heading = far > 1.5 ? Math.atan2(x - p.x, -(z - p.z)) : dock.heading
    p.heading += wrap(heading - p.heading) * (1 - Math.exp(-4 * dt))
  }

  /** 後面的人要讓前面的人：前方有比較慢的人就往旁邊偏，來不及就放慢。 */
  private avoid(p: Person, pace: number, dt: number) {
    const sin = Math.sin(p.way), cos = -Math.cos(p.way)
    let first = 15, off = 0, other = 0
    const look = (x: number, z: number, speed: number) => {
      const dx = x - p.x, dz = z - p.z, ahead = dx * sin + dz * cos
      if (ahead < 0.3 || ahead > first || speed > pace - 0.4) return
      const aside = -dx * cos + dz * sin
      if (Math.abs(aside) > 2.4) return
      first = ahead
      off = aside
      other = speed
    }
    if (pace > 0) {
      for (const o of this.near) if (o.group !== p.group && Math.abs(o.x - p.x) < 15) look(o.x, o.z, o.speed)
      if (this.skier && !this.skier.finished) look(this.skier.x, this.skier.z, Math.abs(this.skier.speed))
    }
    if (first === 15) {
      p.dodge = damp(p.dodge, 0, 0.35, dt)
      return pace
    }
    const side = p.lane + p.dodge
    let turn = off > 0 ? -1 : 1
    // 那一邊已經到邊緣，或前面有樹，改從另一邊過
    const shut = p.open && this.resort.shoulders(p.run).things.some((t) => t.along > p.along - 3 && t.along < p.along + 25 && (t.side - side) * turn > 0 && Math.abs(t.side - side) < this.ampOn(p.group, p.run) + 5)
    if (shut || side * turn > this.sideFor(p.run, p.along, turn, p.open) - 3.5) turn = -turn
    p.dodge += turn * 3 * dt
    return first < 5 && Math.abs(off) < 1.3 ? Math.min(pace, other * 0.8 + 0.6) : pace
  }

  /** 玩家停在旁邊或已經過終點時，人會讓開一步，不會疊在一起。 */
  private giveWay(p: Person, skier: Body, dt: number) {
    const dx = p.x - skier.x, dz = p.z - skier.z, gap = Math.hypot(dx, dz)
    if (gap > 1.3 || gap < 0.01 || skier.crash > 0 || p.down > 0 || p.thrown) return
    // 玩家正快速往他衝過去時，要由玩家來閃
    if (!skier.finished && Math.abs(skier.speed) >= SLOW && dx * Math.sin(skier.heading) - dz * Math.cos(skier.heading) > 0) return
    // 剛撞完、一起爬起來時靠得很近，也是走開，不是跳開
    const push = Math.min(1.3 - gap, ASIDE * dt)
    p.x += (dx / gap) * push
    p.z += (dz / gap) * push
    p.dodge += Math.sign(dx * Math.cos(p.way) + dz * Math.sin(p.way)) * push
  }

  // ---- 和玩家的互動 ----
  /** 玩家撞到誰；above 是玩家離雪面多高，跳得夠高就碰不到。 */
  hit(skier: Body, above: number): Knock | null {
    if (Math.abs(skier.speed) < SLOW) return null
    const sin = Math.sin(skier.heading), cos = -Math.cos(skier.heading)
    for (const p of this.near) {
      const dx = p.x - skier.x, dz = p.z - skier.z
      if (Math.hypot(dx, dz) > TOUCH || dx * sin + dz * cos < -0.2) continue
      if (above > (p.sit > 0.5 ? 1.2 : 2) * p.scale) continue
      const result = knock({ x: sin * skier.speed, z: cos * skier.speed }, { x: Math.sin(p.heading) * p.speed, z: -Math.cos(p.heading) * p.speed }, { x: dx, z: dz })
      if (!result) continue
      const { blow, them } = result
      p.thrown = new Tumble(blow, them)
      // 只是碰到，踉蹌兩步就站穩了
      if (blow !== 'bump') p.down = THEIR_TIME[blow]
      if (p.group.watch) p.group.watch.hit = true
      return result
    }
    return null
  }

  /** 剛剛從哪些人旁邊滑過去了。以滑道的方向判斷前後，斜著滑也不會誤判。 */
  passed(skier: Body): Pass[] {
    const done: Pass[] = []
    for (const g of new Set(this.near.map((p) => p.group))) {
      let ahead = false, gap = Infinity
      for (const p of g.people) {
        if (p.gone || p.dock) continue
        const dx = p.x - skier.x, dz = p.z - skier.z
        gap = Math.min(gap, Math.hypot(dx, dz))
        if (dx * Math.sin(p.way) - dz * Math.cos(p.way) > -1) ahead = true
      }
      if (gap > 60) g.watch = null
      else if (ahead) {
        g.watch ??= { closest: Infinity, hit: false }
        g.watch.closest = Math.min(g.watch.closest, gap)
      } else if (g.watch) {
        const { closest, hit } = g.watch
        g.watch = null
        if (!hit && closest < PASS_RANGE) done.push({ kind: g.kind, people: g.people.length, nice: closest > POLITE })
      }
    }
    return done
  }
}
