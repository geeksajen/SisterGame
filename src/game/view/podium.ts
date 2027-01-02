import * as THREE from 'three'
import { findBoard } from '../carve'
import type { Gear } from '../duel'
import { findOutfit } from '../outfits'
import { beside, LENS, type PodiumSpot } from '../podium'
import type { Sulk } from '../report'
import type { Resort } from '../resort'
import { clamp, createRandom } from '../terrain'
import type { Materials } from './atmosphere'
import { discard } from './discard'
import type { SnowSpray } from './effects'
import { merged, placed } from './models'
import { SkierView, USUAL_LENGTH, type Pose } from './skier'
import { mountOf } from './snowboard'

/** 畫面上可以放頒獎台的地方（像素），以及整個畫面多大。 */
export interface Frame { left: number; right: number; top: number; bottom: number; width: number; height: number }
/** 兩個人在畫面上的哪裡：left 是輸的人、right 是贏的人的中線，head 是輸的人頭上。平手時就是左邊和右邊。 */
/** 三個人的頒獎台，左邊是第二名、右邊是第三名，middle 是冠軍 */
export interface Places { left: number; right: number; head: number; middle?: number }

/** 贏的人站左右哪裡、輸的人在哪裡（公尺，從鏡頭看過去的左右），以及輸的人往前多少 */
const RIGHT = 1.25
const LEFT = -1.35
const FORWARD = 0.5
/** 頒獎台多高 */
const BLOCK = 0.85
/** 三個人的頒獎台：第二名和第三名離冠軍多遠（公尺），台子各有多高，以及要多寬 */
const APART = 2.5
const STEPS = [0.5, 0.25]
const TRIO = 3.9
/** 一定要放進畫面的範圍：左右各多寬、從多低到多高 */
const BOX = { half: 2.75, low: -0.55, high: 4.55 }
/** 鏡頭離雪面多高、看向多高的地方，以及視角 */
const EYE = 1.8
const AIM = 2.4
const FOV = 42
/** 輸的人從天上掉下來花幾秒、從多高掉下來 */
const DROP = 0.42
const FALL = 7
/** 贏的人每秒跳幾下、跳多高 */
const HOPS = 1.15
const HOP = 0.55
/** 拍戰報用的那一刻：正好跳到最高 */
const SNAP = 3.5 / HOPS
const CONFETTI = ['#ffc531', '#d93424', '#45b8a2', '#6a4bd8', '#ff86a8']
const PIECES = 14
/** 彩紙從多高飄下來 */
const SKY = 6.5

/** 輸的人的姿勢；wave 是腳踢來踢去的程度 */
const SULKING: Record<Sulk, (wave: number) => Partial<Pose> & { sink: number; turn: number }> = {
  dive: (wave) => ({ sink: -0.66, turn: -0.5, flip: Math.PI - 0.22 + wave * 0.05, air: 1, lean: 0.2 + wave * 0.12 }),
  flat: (wave) => ({ sink: 0.05, turn: -0.75, fall: { turn: 0, flat: 1, bare: true }, lean: wave * 0.05 }),
  sit: (wave) => ({ sink: 0.05, turn: -0.45, sit: 1, lean: wave * 0.06 }),
}
/** 每個糗樣旁邊的雪堆：[左右, 前後, 多大]，y 都貼著雪面 */
const HEAPS: Record<Sulk, [number, number, number][]> = {
  dive: [[0, 0, 1.3], ...Array.from({ length: 7 }, (_, i): [number, number, number] => [Math.cos(i * 0.9 + 0.3) * (1.4 + (i % 3) * 0.15), Math.sin(i * 0.9 + 0.3) * (1.35 + (i % 3) * 0.15), 0.16 + 0.07 * (i % 3)])],
  flat: Array.from({ length: 6 }, (_, i): [number, number, number] => [Math.cos(i * 1.05) * 1.5, Math.sin(i * 1.05) * 1.2, 0.14 + 0.05 * (i % 3)]),
  sit: Array.from({ length: 5 }, (_, i): [number, number, number] => [Math.cos(i * 1.3) * 1.1, 0.5 + Math.sin(i * 1.3) * 0.5, 0.16 + 0.05 * (i % 3)]),
}

/** 試穿時從雪裡站起來，要踩在雪堆上多高 */
const RISE: Record<Sulk, number> = { dive: 0.56, flat: 0.05, sit: 0.05 }

/** 把鏡頭擺到 spot 前面往坡上看，讓 box 那塊範圍（公尺）剛好放進 frame。回傳中心在畫面上的哪裡、放大多少，以及某個地方離中心幾像素。 */
export function aimStage(camera: THREE.PerspectiveCamera, resort: Resort, spot: PodiumSpot, { width, height, left, right, top, bottom }: Frame, box: { half: number; low: number; high: number }) {
  const eye = beside(spot, LENS, 0), base = resort.heightAt(spot.x, spot.z), point = new THREE.Vector3()
  camera.clearViewOffset()
  camera.fov = FOV
  camera.aspect = width / Math.max(1, height)
  camera.position.set(eye.x, resort.heightAt(eye.x, eye.z) + EYE, eye.z)
  camera.lookAt(spot.x, base + AIM, spot.z)
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
  const pixel = height / 2 / Math.tan(THREE.MathUtils.degToRad(FOV / 2))
  /** 沒有放大時，離畫面正中央多少像素 */
  const seen = (x: number, y: number) => {
    const at = beside(spot, 0, x)
    point.set(at.x, base + y, at.z).applyMatrix4(camera.matrixWorldInverse)
    return { x: (point.x / -point.z) * pixel, y: (point.y / point.z) * pixel }
  }
  const low = seen(0, box.low).y, wide = Math.abs(seen(box.half, 1).x - seen(-box.half, 1).x)
  const scale = Math.min((bottom - top) / (low - seen(0, box.high).y), (right - left) / wide)
  // 直的畫面上下有空的，就靠下面站，離名牌近一點
  const x = (left + right) / 2, y = bottom - scale * low
  camera.setViewOffset(width * scale, height * scale, (width * scale) / 2 - x, (height * scale) / 2 - y, width, height)
  return { x, y, scale, seen }
}

/** 其中一個人。scale 和動作都由 PodiumView 決定。 */
interface Actor { view: SkierView; gear: Gear; x: number; y: number; z: number }

/** 對戰比完的頒獎台：贏的人在台上跳，輸的人栽在旁邊的雪裡。sulk 是 null 就是兩個人一起站在台上；沒有 loser 就只有一個人。 */
export class PodiumView {
  private readonly root = new THREE.Group()
  private readonly materials: Materials
  private readonly resort: Resort
  private readonly spray: SnowSpray
  private readonly spot: PodiumSpot
  private readonly base: number
  private readonly sulk: Sulk | null
  private readonly winner: Actor
  private readonly loser: Actor | null
  /** 三個人的頒獎台上，第二名和第三名 */
  private readonly others: Actor[]
  private readonly trio: boolean
  private readonly papers: { mesh: THREE.InstancedMesh; bits: { x: number; z: number; y: number; fall: number; spin: number }[] }[]
  private readonly dummy = new THREE.Object3D()
  private readonly point = new THREE.Vector3()
  private clock = 0
  /** 正在試穿的人，以及從什麼時候開始 */
  private model: Actor | null = null
  private since = 0

  constructor(scene: THREE.Scene, materials: Materials, resort: Resort, spray: SnowSpray, spot: PodiumSpot, winner: Gear, loser: Gear | null, sulk: Sulk | null, others: Gear[] | null = null) {
    this.materials = materials
    this.resort = resort
    this.spray = spray
    this.spot = spot
    this.sulk = sulk
    this.base = resort.heightAt(spot.x, spot.z)
    // 裡面的座標：x 是從鏡頭看過去的左邊，-z 朝鏡頭
    this.root.position.set(spot.x, this.base, spot.z)
    this.root.rotation.y = -spot.heading
    const right = loser ? -RIGHT : 0
    this.winner = this.actor(winner, right, 0, BLOCK)
    this.loser = loser && (sulk ? this.actor(loser, -LEFT, -FORWARD, 0) : this.actor(loser, RIGHT, 0, BLOCK))
    this.block(right)
    this.trio = !!others
    this.others = (others ?? []).map((gear, i) => {
      const x = i ? -APART : APART
      this.block(x, STEPS[i])
      return this.actor(gear, x, 0, STEPS[i])
    })
    if (loser && !sulk) this.block(RIGHT)
    if (loser && sulk) this.heap(-LEFT, -FORWARD, HEAPS[sulk])
    const random = createRandom(11)
    this.papers = CONFETTI.map((color) => {
      const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.13, 0.2, 0.012), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.35, flatShading: true, roughness: 0.9 }), PIECES)
      mesh.frustumCulled = false
      this.root.add(mesh)
      return { mesh, bits: Array.from({ length: PIECES }, () => ({ x: (random() * 2 - 1) * 4.4, z: (random() * 2 - 1) * 2.6, y: random() * SKY, fall: 0.7 + random() * 0.7, spin: 1.5 + random() * 3 })) }
    })
    scene.add(this.root)
    // 姿勢是慢慢變過去的，先跑一下，一出現就擺好
    for (let i = 0; i < 40; i++) this.pose(0, 1 / 30, 0)
  }

  dispose() { discard(this.root, this.materials) }

  /** 裡面的 x、z 那裡，雪面比頒獎台的中心高多少。 */
  private ground(x: number, z: number) {
    const at = beside(this.spot, -z, x)
    return this.resort.heightAt(at.x, at.z) - this.base
  }
  private actor(gear: Gear, x: number, z: number, lift: number): Actor {
    const view = new SkierView()
    view.wear(findOutfit(gear.outfit))
    this.root.add(view.root)
    return { view, gear, x, y: this.ground(x, z) + lift, z }
  }
  /** 用雪壓出來的台子，邊上一圈金色。 */
  private block(x: number, high = BLOCK) {
    const y = this.ground(x, 0), snow = this.solid('#f6f9ff'), gold = this.solid('#ffc531', 0.25)
    this.add(placed(new THREE.CylinderGeometry(1.15, 1.4, 1.5, 9), { at: [x, y + high - 0.75, 0] }), snow)
    this.add(placed(new THREE.TorusGeometry(1.2, 0.07, 6, 28), { at: [x, y + high - 0.23, 0], turn: [Math.PI / 2, 0, 0] }), gold)
  }
  private heap(x: number, z: number, lumps: [number, number, number][]) {
    this.add(merged(lumps.map(([dx, dz, size], i) => placed(new THREE.IcosahedronGeometry(1, size > 1 ? 1 : 0), {
      at: [x + dx, this.ground(x + dx, z + dz) + (size > 1 ? -0.02 : 0.05), z + dz], turn: [0, 0.4 + i, 0], size: size > 1 ? [size * 1.04, 0.62, size] : size,
    }))), this.solid('#f6f9ff'))
  }
  private solid(color: string, glow = 0) { return new THREE.MeshStandardMaterial({ color, emissive: glow ? color : '#000000', emissiveIntensity: glow || 1, flatShading: true, roughness: 0.95 }) }
  private add(geometry: THREE.BufferGeometry, material: THREE.Material) {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.castShadow = mesh.receiveShadow = true
    this.root.add(mesh)
  }

  /** 其中一個人原地換一套衣服；who 是上台時的那一份資料。trying 是還在試穿：從雪裡站起來慢慢轉一圈，才看得到整套。 */
  dress(who: Gear, outfit: string, trying: boolean) {
    const actor = [this.winner, this.loser, ...this.others].find((a) => a?.gear === who)
    if (!actor) return
    actor.view.wear(findOutfit(outfit))
    actor.view.popPack()
    this.model = trying ? actor : null
    this.since = this.clock
    const at = beside(this.spot, -actor.z, actor.x)
    this.spray.burst(at.x, this.base + actor.y + 0.6, at.z, 26, 3, 0)
  }

  update(dt: number, night: number) {
    const before = this.clock
    this.clock += dt
    if (this.loser && this.sulk && before < DROP && this.clock >= DROP) {
      const at = beside(this.spot, -this.loser.z, this.loser.x)
      this.spray.burst(at.x, this.base + this.loser.y, at.z, 70, 5, 0)
    }
    this.pose(this.clock, dt, night)
  }

  /** 擺出第 t 秒的樣子。 */
  private pose(t: number, dt: number, night: number) {
    const { winner, loser, sulk } = this
    const { model } = this
    if (model) this.stand(model, { yaw: 0.35 + (t - this.since) * 0.9 }, model === loser && sulk ? RISE[sulk] : 0.02, t, dt, night)
    if (winner !== model) this.cheer(winner, 0.35, t, dt, night)
    if (loser && loser !== model && !sulk) this.cheer(loser, -0.35, t + 0.5 / HOPS, dt, night)
    this.others.forEach((other, i) => { if (other !== model) this.cheer(other, i ? -0.3 : 0.3, t + (i + 1) * 0.37, dt, night, 0.3) })
    if (loser && loser !== model && sulk) {
      const air = clamp(1 - t / DROP, 0, 1), { sink, turn, ...pose } = SULKING[sulk](Math.sin(t * 6.5) * clamp(1.4 - ((t * 0.5) % 2), 0, 1))
      this.stand(loser, { ...pose, yaw: turn }, sink + (dt ? FALL * (1 - (1 - air) ** 2) : 0), t, dt, night)
    }
    for (const { mesh, bits } of this.papers) {
      bits.forEach(({ x, y, z, fall, spin }, i) => {
        const h = (((y - t * fall) % SKY) + SKY) % SKY
        this.dummy.position.set(x + Math.sin(t * 1.3 + y * 5) * 0.25, h, z)
        this.dummy.rotation.set(t * spin + y, y * 9, t * spin * 0.7)
        // 快落地和剛出現時縮小，才不會突然不見
        this.dummy.scale.setScalar(clamp(Math.min(h, SKY - h) * 2.5, 0, 1))
        this.dummy.updateMatrix()
        mesh.setMatrixAt(i, this.dummy.matrix)
      })
      mesh.instanceMatrix.needsUpdate = true
    }
  }
  private cheer(who: Actor, turn: number, t: number, dt: number, night: number, hop = HOP) {
    this.stand(who, { yaw: turn + Math.sin(t * 1.1) * 0.12, air: 1, crouch: 0.12 }, Math.abs(Math.sin(t * HOPS * Math.PI)) * hop + 0.02, t, dt, night)
  }
  private stand({ view, gear: { board, stance }, x, y, z }: Actor, pose: Partial<Pose>, lift: number, t: number, dt: number, night: number) {
    const toe = stance ? (stance === 'regular' ? 1 : -1) : 0, side = toe && toe * mountOf(board).facing
    view.update({
      pitch: 0, lean: 0, crouch: 0, air: 0, spin: 0, flip: 0, tumble: 0, speed: 2, visible: true, ...pose,
      position: this.point.set(x, y + lift, z),
      // 滑單板是側著站，要再轉一點，面對鏡頭的才是身體
      yaw: (pose.yaw ?? 0) + side,
      race: { length: findBoard(board).length / USUAL_LENGTH, tilt: 0, lean: 0, twist: 0, tuck: 0 },
      board: stance ? { id: board, toe, switched: false, look: -side } : undefined,
    }, t, dt, night)
  }

  /** 要拍照了：擺出最好看的那一刻。拍完下一幀會自己回來。 */
  strike(night: number) { this.pose(SNAP, 1 / 30, night) }

  /** 頒獎台前面那塊雪地，附近要畫得最仔細。 */
  get focus() { return { x: this.spot.x, y: this.base, z: this.spot.z } }

  /** 把鏡頭擺到頒獎台前面，讓兩個人剛好放進 frame。回傳兩個人在畫面上的哪裡。 */
  film(camera: THREE.PerspectiveCamera, frame: Frame): Places {
    const { x, y, scale, seen } = aimStage(camera, this.resort, this.spot, frame, this.trio ? { ...BOX, half: TRIO } : BOX)
    const across = (side: number) => x + scale * seen(side, 1).x
    if (this.trio) return { left: across(APART), right: across(-APART), middle: across(0), head: y }
    return this.loser ? { left: across(this.loser.x), right: across(this.winner.x), head: y + scale * seen(0, this.sulk === 'dive' ? 2.5 : this.sulk === 'flat' ? 1.9 : 2.7).y } : { left: x, right: x, head: y }
  }
}
