import * as THREE from 'three'
import type { Crowd, Person } from '../crowd'
import { GET_OFF, onTrail, type Trail } from '../terminal'
import { onLift, type Lift, type Resort } from '../resort'
import { clamp, hash2, lerp } from '../terrain'
import { HOLD, THEIR_TIME, type Tumble } from '../knock'
import { Loose } from './loose'
import { addGlow, Batch, glowAt } from './batch'
import { merged, placed, type Place } from './models'

/**
 * 雪場裡其他人的畫面。同一種身體部位全部用一次繪製畫完，幾百個人也不吃力；
 * 遠處的人換成很簡單的形狀。衣服的顏色由著色器依「第幾種配色」挑選。
 */

type Vec3 = [number, number, number]
/** 顏色槽：0 是固定顏色，其餘依每個人的配色決定 */
const SLOT = { fixed: 0, jacket: 1, sleeve: 2, pants: 3, hat: 4, gear: 5 }
type Slot = keyof typeof SLOT
const SLOTS = 5

/** 外套、袖子、褲子、帽子、雪板。前四種是教練和穿同色背心的學生。 */
const LOOKS: [string, string, string, string, string][] = [
  ['#e8402f', '#e8402f', '#1b2440', '#ffffff', '#ffc531'],
  ['#ffd21f', '#39a7e0', '#26324d', '#ff7d5c', '#e8402f'],
  ['#ffd21f', '#f58fae', '#5b4a86', '#8ad7ff', '#35b38c'],
  ['#ffd21f', '#5fbf6a', '#1d355f', '#f2f5ff', '#8a3fd1'],
  ['#2f7fd6', '#2f7fd6', '#1b2440', '#ffc531', '#e8402f'],
  ['#38a37f', '#38a37f', '#3a3f55', '#f2f5ff', '#ff9d3b'],
  ['#8a4fc7', '#8a4fc7', '#26324d', '#f58fae', '#39c0e8'],
  ['#ff8a2b', '#ff8a2b', '#1d355f', '#1d355f', '#ffffff'],
  ['#f58fae', '#f58fae', '#f0ead9', '#8a4fc7', '#2f7fd6'],
  ['#1f2c50', '#1f2c50', '#c9b28a', '#e8402f', '#7be0c0'],
  ['#17a2a8', '#ffd97a', '#26324d', '#17a2a8', '#ff5c8a'],
  ['#c23b52', '#f0ead9', '#33384d', '#c23b52', '#ffc531'],
  ['#7a8c3f', '#7a8c3f', '#54382f', '#ffb14a', '#1f2c50'],
  ['#4a50d0', '#4a50d0', '#1c2150', '#35e0a6', '#ff8a2b'],
]
const SKIN = '#f2b48c', DARK = '#26324d'

/** 多遠以內畫完整的人、多遠以外就不畫了 */
const CLOSE = 120
const SEEN = 900
/** 坐在纜車上的人在這個距離內才畫 */
const RIDER_RANGE = 330
/** 腰離雪地多高：站著、坐在雪地上 */
const HIP = 0.8, HIP_SEATED = 0.3

/** 被撞飛的人過多久開始揮手，以及最後留多久站起來（秒） */
const WAVE_FROM = 2.1
const STAND = 0.3

const UP = new THREE.Vector3(0, 1, 0)

/** 替形狀標上顏色槽；固定顏色才需要指定 color。 */
function part(slot: Slot, geometry: THREE.BufferGeometry, place?: Place, color = '#ffffff') {
  const g = placed(geometry, place), n = g.attributes.position.count, c = new THREE.Color(color)
  g.setAttribute('color', new THREE.BufferAttribute(Float32Array.from({ length: n * 3 }, (_, i) => c.toArray()[i % 3]), 3))
  g.setAttribute('slot', new THREE.BufferAttribute(new Float32Array(n).fill(SLOT[slot]), 1))
  return g
}
const box = (slot: Slot, size: Vec3, at: Vec3, turn: Vec3 = [0, 0, 0], color?: string) => part(slot, new THREE.BoxGeometry(...size), { at, turn }, color)
/** 兩點之間的一段肢體。 */
function limb(slot: Slot, a: Vec3, b: Vec3, r: number, color?: string, sides = 6) {
  const from = new THREE.Vector3(...a), dir = new THREE.Vector3(...b).sub(from), length = dir.length()
  const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, dir.normalize()))
  const mid = from.addScaledVector(dir, length / 2)
  return part(slot, new THREE.CylinderGeometry(r * 0.92, r, length + r, sides), { at: [mid.x, mid.y, mid.z], turn: [e.x, e.y, e.z] }, color)
}

const SIDES = [-1, 1]
/** 一條腿加上雪靴；三個點依序是腰、膝蓋、腳踝。 */
const leg = (hip: Vec3, knee: Vec3, ankle: Vec3, toe = 0): THREE.BufferGeometry[] => [
  limb('pants', hip, knee, 0.135), limb('pants', knee, ankle, 0.115),
  box('fixed', [0.2, 0.26, 0.36], [ankle[0], ankle[1] - 0.1, ankle[2] - 0.03], [toe, 0, 0], DARK),
]
const ski = (at: Vec3, turn: Vec3 = [0, 0, 0]) => {
  const tip = new THREE.Vector3(0, 0.05, -1.02).applyEuler(new THREE.Euler(...turn)).add(new THREE.Vector3(...at))
  return [box('gear', [0.16, 0.05, 1.8], at, turn), box('gear', [0.16, 0.05, 0.32], [tip.x, tip.y, tip.z], [turn[0] + 0.5, turn[1], turn[2]])]
}

/** 下半身，原點在腳下的雪面（坐纜椅的在腰部）。 */
const LOWER = {
  ski: () => merged(SIDES.flatMap((s) => [...ski([s * 0.2, 0.05, -0.1]), ...leg([s * 0.13, HIP, 0.08], [s * 0.21, 0.58, -0.2], [s * 0.2, 0.3, 0.02])])),
  /** 內八：板頭靠在一起 */
  wedge: () => merged(SIDES.flatMap((s) => [...ski([s * 0.42, 0.05, 0], [0, s * 0.34, 0]), ...leg([s * 0.14, HIP, 0.08], [s * 0.26, 0.57, -0.18], [s * 0.4, 0.3, 0.08])])),
  board: () => merged([
    box('gear', [0.3, 0.05, 1.5], [0, 0.05, 0]),
    ...SIDES.map((s) => box('gear', [0.28, 0.05, 0.2], [0, 0.09, s * 0.82], [-s * 0.4, 0, 0])),
    ...SIDES.flatMap((s) => leg([-0.05, HIP, s * 0.12], [0.2, 0.55, s * 0.28], [0.02, 0.3, s * 0.32])),
  ]),
  sitSki: () => merged(SIDES.flatMap((s) => [...ski([s * 0.2, 0.3, -0.95], [0.32, s * 0.08, 0]), ...leg([s * 0.13, HIP_SEATED - 0.05, 0.12], [s * 0.18, 0.5, -0.34], [s * 0.2, 0.38, -0.78], 0.3)])),
  sitBoard: () => merged([
    box('gear', [1.5, 0.3, 0.05], [0, 0.3, -0.92], [-0.25, 0, 0]),
    ...SIDES.flatMap((s) => leg([s * 0.13, HIP_SEATED - 0.05, 0.12], [s * 0.24, 0.52, -0.32], [s * 0.3, 0.34, -0.74], 0.3)),
  ]),
  /** 雪板飛掉了：在空中翻滾、坐在雪地上 */
  bare: () => merged(SIDES.flatMap((s) => leg([s * 0.13, HIP, 0.08], [s * 0.26, 0.55, -0.2], [s * 0.34, 0.28, 0.1]))),
  sitBare: () => merged(SIDES.flatMap((s) => leg([s * 0.13, HIP_SEATED - 0.05, 0.12], [s * 0.24, 0.42, -0.36], [s * 0.34, 0.2, -0.78], 0.3))),
  /** 走出纜車站：直直站著，雪板扛在肩上 */
  walk: () => merged([
    ...SIDES.flatMap((s) => leg([s * 0.13, HIP, 0.04], [s * 0.14, 0.52, s * 0.05 - 0.05], [s * 0.15, 0.24, s * 0.16])),
    ...[0.06, -0.06].map((d) => box('gear', [0.05, 0.16, 1.8], [0.34 + d, 1.5, 0.1], [0.5, 0, 0])),
  ]),
  /** 坐在纜椅上，雪板懸在外面 */
  hang: () => merged(SIDES.flatMap((s) => [...ski([s * 0.19, -0.72, -0.62], [-0.16, 0, 0]), ...leg([s * 0.13, 0.02, 0.05], [s * 0.17, 0, -0.45], [s * 0.18, -0.42, -0.52])])),
}
type LowerKind = keyof typeof LOWER

/** 飛掉的一支雪板或單板，原點在中間。 */
const GEAR = { ski: () => merged(ski([0, 0, 0])), board: () => merged([box('gear', [0.3, 0.05, 1.5], [0, 0, 0]), ...SIDES.map((s) => box('gear', [0.28, 0.05, 0.2], [0, 0.04, s * 0.82], [-s * 0.4, 0, 0]))]) }

/** 上半身，原點在腰部。wave 是舉起右手揮手。 */
function upper(poles: boolean, wave = false) {
  const parts = [
    limb('jacket', [0, 0.04, 0.02], [0, 0.46, -0.12], 0.26, undefined, 8),
    part('gear', new THREE.CylinderGeometry(0.19, 0.22, 0.13, 8), { at: [0, 0.6, -0.17] }),
    part('fixed', new THREE.SphereGeometry(0.25, 9, 7), { at: [0, 0.83, -0.2] }, SKIN),
    box('fixed', [0.4, 0.15, 0.14], [0, 0.84, -0.4], [0, 0, 0], DARK),
    part('hat', new THREE.SphereGeometry(0.285, 9, 5, 0, Math.PI * 2, 0, 1.5), { at: [0, 0.88, -0.18] }),
    part('fixed', new THREE.IcosahedronGeometry(0.1, 0), { at: [0, 1.2, -0.17] }),
  ]
  for (const s of SIDES) {
    const up = wave && s > 0, elbow: Vec3 = up ? [0.52, 0.66, -0.12] : poles ? [s * 0.46, 0.26, -0.12] : [s * 0.5, 0.28, -0.1], hand: Vec3 = up ? [0.62, 1.06, -0.16] : poles ? [s * 0.42, 0.2, -0.46] : [s * 0.66, 0.14, -0.3]
    parts.push(limb('sleeve', [s * 0.24, 0.46, -0.12], elbow, 0.1), limb('sleeve', elbow, hand, 0.09), part('fixed', new THREE.IcosahedronGeometry(0.12, 0), { at: hand }, DARK))
    if (poles) parts.push(limb('fixed', [hand[0], hand[1] + 0.08, hand[2] - 0.02], [s * 0.56, -0.62, 0.5], 0.02, DARK, 4))
  }
  return merged(parts)
}

/** 遠處的人：幾個方塊就夠了。 */
const distant = () => merged([
  box('jacket', [0.62, 0.66, 0.42], [0, 1.1, 0]), box('pants', [0.46, 0.7, 0.34], [0, 0.45, 0]),
  part('hat', new THREE.OctahedronGeometry(0.32), { at: [0, 1.68, -0.06] }), box('gear', [0.5, 0.06, 1.8], [0, 0.05, -0.1]),
])

/** 第 n 台車坐了幾個人，第 i 個人長什麼樣子；上車和下車時才會是同一批人。 */
function partyOf(n: number, busy: boolean, seats = 2) {
  const luck = hash2(n, 71) + (busy ? 0.22 : 0)
  if (seats > 3 && luck > 0.97) return 4
  return luck < 0.3 ? 0 : luck < 0.55 ? 1 : luck < 0.86 ? 2 : 3
}
const guestOf = (n: number, i: number) => ({ look: 4 + Math.floor(hash2(n * 3 + i, 17) * (LOOKS.length - 4)), scale: hash2(n * 3 + i, 29) < 0.25 ? 0.86 : 1.12 })

export class PeopleView {
  private readonly glow = { value: 0 }
  private readonly lower: Record<LowerKind, Batch>
  private readonly poles: Batch
  private readonly free: Batch
  private readonly far: Batch
  private readonly wave: Batch
  private readonly gear: Record<keyof typeof GEAR, Batch>
  /** 每個被撞飛的人，雪板飛到哪裡去了 */
  private readonly lost = new Map<Person, Loose>()
  private readonly resort: Resort
  private readonly root = new THREE.Object3D()
  private readonly waist = new THREE.Object3D()
  private readonly matrix = new THREE.Matrix4()
  private readonly eye = new THREE.Vector3()
  private time = 0
  private dt = 0

  constructor(parent: THREE.Object3D, resort: Resort) {
    this.resort = resort
    this.root.rotation.order = this.waist.rotation.order = 'YXZ'
    const material = this.material()
    const batch = (geometry: THREE.BufferGeometry, limit: number, shadow = true) => {
      const b = new Batch(geometry, material, limit, { shadow, looks: true })
      parent.add(b.mesh)
      return b
    }
    this.lower = {
      ski: batch(LOWER.ski(), 90), wedge: batch(LOWER.wedge(), 60), board: batch(LOWER.board(), 60),
      sitSki: batch(LOWER.sitSki(), 40), sitBoard: batch(LOWER.sitBoard(), 40), hang: batch(LOWER.hang(), 160), walk: batch(LOWER.walk(), 24),
      bare: batch(LOWER.bare(), 4), sitBare: batch(LOWER.sitBare(), 4),
    }
    this.poles = batch(upper(true), 120)
    this.free = batch(upper(false), 260)
    this.far = batch(distant(), 960, false)
    this.wave = batch(upper(false, true), 4)
    this.gear = { ski: batch(GEAR.ski(), 8), board: batch(GEAR.board(), 4) }
  }

  private material() {
    const looks = LOOKS.flat().map((c) => new THREE.Color(c))
    const material = new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.9, vertexColors: true })
    material.onBeforeCompile = (shader) => {
      shader.uniforms.looks = { value: looks }
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\nattribute float slot; attribute float look; uniform vec3 looks[${looks.length}];`)
        .replace('#include <color_vertex>', `#include <color_vertex>\nif (slot > 0.5) vColor.rgb = looks[int(look + 0.5) * ${SLOTS} + int(slot + 0.5) - 1];`)
      addGlow(shader, this.glow)
    }
    return material
  }

  /** 每一幀先呼叫；之後加入纜車上和滑道上的人，最後 end()。 */
  begin(eye: { x: number; y: number; z: number }, time: number, night: number) {
    this.eye.set(eye.x, eye.y, eye.z)
    this.dt = clamp(time - this.time, 0, 0.1)
    this.time = time
    this.glow.value = glowAt(night)
  }
  end() {
    for (const b of [...Object.values(this.lower), this.poles, this.free, this.far, this.wave, ...Object.values(this.gear)]) b.flush()
  }

  /** 滑道上的人。 */
  crowd(crowd: Crowd) {
    // 站起來時雪板已經穿好；離開雪場的人也不用再記著
    for (const p of this.lost.keys()) if (!p.thrown || p.gone || p.thrown.age >= THEIR_TIME.blast - STAND || !crowd.near.includes(p)) this.lost.delete(p)
    for (const g of crowd.groups) {
      for (const p of g.people) {
        if (p.gone) continue
        const gap = Math.hypot(p.x - this.eye.x, p.z - this.eye.z)
        if (gap < CLOSE && p.thrown?.blow === 'blast' && p.thrown.age < THEIR_TIME.blast - STAND) this.blown(p, p.thrown)
        else if (gap < CLOSE) this.person(p)
        else if (gap < SEEN) this.speck(p)
      }
    }
  }

  private speck(p: Person) {
    this.root.position.set(p.x, p.y - p.sit * 0.5 * p.scale, p.z)
    this.root.rotation.set(0, -p.heading, 0)
    this.root.scale.setScalar(p.scale * 1.08)
    this.root.updateMatrix()
    this.far.add(this.root.matrix, p.look)
  }

  /** 被撞飛的人：翻一圈、坐在雪上滑，停下來以後揮揮手。 */
  private blown(p: Person, { age }: Tumble) {
    const { root, waist, matrix } = this, air = clamp((age - HOLD.blast) / 0.64, 0, 1), kind = p.stance === 'board' ? 'board' : 'ski'
    let loose = this.lost.get(p)
    if (!loose) {
      loose = new Loose()
      for (let i = 0; i < (kind === 'ski' ? 2 : 1); i++) {
        const o = new THREE.Object3D()
        o.position.set(p.x, p.y + 0.3, p.z)
        o.rotation.y = -p.heading
        o.scale.setScalar(p.scale)
        loose.fling(o, p.thrown!.way, p.thrown!.speed)
      }
      this.lost.set(p, loose)
    }
    loose.step(this.dt, (x, z) => this.resort.heightAt(x, z))
    loose.each((o) => {
      o.updateMatrix()
      this.gear[kind].add(o.matrix, p.look)
    })
    const seated = air >= 1, middle = seated ? 0 : 0.95
    const pitch = Math.atan(this.resort.gradeAlong(p.x, p.z, p.heading, 1.2)), roll = Math.atan(this.resort.gradeAlong(p.x, p.z, p.heading + Math.PI / 2, 1))
    root.position.set(p.x, p.y + 0.02 + middle * p.scale, p.z)
    root.rotation.set(seated ? -pitch : -air * Math.PI * 2, -p.heading, seated ? -roll : 0)
    root.scale.setScalar(p.scale)
    root.updateMatrix()
    // 繞著身體的中間翻
    root.matrix.multiply(matrix.makeTranslation(0, -middle, 0))
    this.lower[seated ? 'sitBare' : 'bare'].add(root.matrix, p.look)
    const waving = seated && age > WAVE_FROM
    waist.position.set(0, seated ? HIP_SEATED : HIP, seated ? 0.12 : 0.08)
    waist.rotation.set(seated ? 0.35 * (1 - clamp((age - 1.4) / 0.6, 0, 1)) : -0.14, 0, waving ? Math.sin(this.time * 11) * 0.16 : 0)
    waist.updateMatrix()
    ;(waving ? this.wave : this.free).add(matrix.multiplyMatrices(root.matrix, waist.matrix), p.look)
  }

  private person(p: Person) {
    const { root, waist, resort, time } = this, { sit } = p, seated = sit > 0.5
    const board = p.stance === 'board'
    // 被碰到的人搖搖晃晃踏兩步
    const wobble = p.thrown?.blow === 'bump' ? 1 - p.thrown.age / THEIR_TIME.bump : 0
    // 貼著雪面的坡度，轉彎時往內側倒
    const pitch = Math.atan(resort.gradeAlong(p.x, p.z, p.heading, 1.2)), roll = Math.atan(resort.gradeAlong(p.x, p.z, p.heading + Math.PI / 2, 1))
    root.position.set(p.x, p.y + 0.02, p.z)
    root.rotation.set(-pitch - wobble * 0.22, -p.heading, -roll - p.turn * 0.16 * (1 - sit) + Math.sin(time * 17) * 0.2 * wobble)
    root.scale.setScalar(p.scale)
    root.updateMatrix()
    this.lower[seated ? (board ? 'sitBoard' : 'sitSki') : p.stance].add(root.matrix, p.look)

    const idle = Math.sin(time * 1.7 + p.group.id + p.back) * (p.speed < 0.5 ? 0.09 : 0.03)
    // 剛跌倒時身體往後仰，再慢慢坐正
    const tip = p.down > 0 ? clamp(p.down - 1.6, 0, 1) * 0.5 : 0
    waist.position.set(0, lerp(HIP, HIP_SEATED, sit), seated ? 0.12 : 0.08)
    waist.rotation.set(seated ? -0.05 + tip : -0.14, -p.facing - idle - (board && !seated ? 0.95 : 0), -p.turn * 0.26 * (1 - sit) + idle * 0.4)
    waist.updateMatrix()
    ;(p.poles && !seated ? this.poles : this.free).add(this.matrix.multiplyMatrices(root.matrix, waist.matrix), p.look)
  }

  /** 坐在纜椅或車廂裡的人；car 是纜繩上的位置，n 決定這一台坐了誰。 */
  riders(kind: 'gondola' | 'chair', car: { x: number; y: number; z: number; heading: number }, n: number, busy: boolean, seats: number) {
    if (Math.hypot(car.x - this.eye.x, car.z - this.eye.z) > RIDER_RANGE) return
    const count = partyOf(n, busy, seats)
    const { root, waist, time } = this, sway = Math.sin(time * 1.3 + n) * 0.07
    root.position.set(car.x, car.y, car.z)
    root.rotation.set(0, -car.heading, 0)
    root.scale.setScalar(1)
    root.updateMatrix()
    for (let i = 0; i < count; i++) {
      const { look, scale } = guestOf(n, i)
      waist.scale.setScalar(scale)
      const glance = (hash2(n, i + 5) - 0.5) * 0.9 + sway
      if (kind === 'chair') {
        waist.position.set((i - (count - 1) / 2) * 0.78, -2.86, 0.02)
        waist.rotation.set(sway, 0, 0)
        waist.updateMatrix()
        this.lower.hang.add(this.matrix.multiplyMatrices(root.matrix, waist.matrix), look)
        waist.rotation.set(-0.04, glance, 0)
      } else {
        // 車廂裡面對面坐，只看得到上半身
        const back = i % 2
        waist.position.set((i - (count - 1) / 2) * 0.62, -3.15, back ? 0.75 : -0.75)
        waist.rotation.set(0, (back ? 0 : Math.PI) + glance, 0)
      }
      waist.updateMatrix()
      this.free.add(this.matrix.multiplyMatrices(root.matrix, waist.matrix), look)
    }
    waist.scale.setScalar(1)
  }

  /** 剛下車的人，沿著 path 滑到小木屋；off 是那台車過了下車的地方多遠。纜車的人扛著雪板用走的。 */
  arrivals(lift: Lift, path: Trail, off: number, n: number, busy: boolean) {
    const [from] = path.points, count = partyOf(n, busy, lift.seats), cabin = lift.kind === 'gondola'
    if (!count || Math.hypot(from[0] - this.eye.x, from[1] - this.eye.z) > RIDER_RANGE) return
    const { root, waist, resort, time } = this, seat = onLift(lift, lift.length - GET_OFF).y - (cabin ? 3.86 : 3.4)
    for (let i = 0; i < count; i++) {
      const went = (off - (cabin ? i * 1.1 : i * 0.5)) * (cabin ? 1 : 0.95)
      if (went <= 0 || went >= path.length) continue
      const { look, scale } = guestOf(n, i), p = onTrail(path, went)
      // 並排下車，快到門口時排成一列
      const beside = cabin ? 0 : (i - (count - 1) / 2) * 0.8 * clamp((path.length - went) / 6, 0, 1)
      const x = p.x + Math.cos(p.heading) * beside, z = p.z + Math.sin(p.heading) * beside
      const snow = resort.heightAt(x, z) + 0.02, stepped = clamp(went / 1.6, 0, 1), step = cabin ? Math.abs(Math.sin(went * 2.6 + i)) * 0.06 : 0
      root.position.set(x, lerp(Math.max(snow, seat), snow, stepped * stepped) + step, z)
      root.rotation.set(-Math.atan(resort.gradeAlong(x, z, p.heading, 1.2)) * (cabin ? 0 : 1), -p.heading, cabin ? Math.sin(went * 2.6 + i) * 0.05 : 0)
      root.scale.setScalar(scale)
      root.updateMatrix()
      this.lower[cabin ? 'walk' : 'ski'].add(root.matrix, look)
      waist.scale.setScalar(1)
      waist.position.set(0, HIP, 0.08)
      waist.rotation.set(cabin ? 0 : -0.14, Math.sin(time * 1.7 + n + i) * 0.12, 0)
      waist.updateMatrix()
      ;(cabin ? this.free : this.poles).add(this.matrix.multiplyMatrices(root.matrix, waist.matrix), look)
    }
  }
}
