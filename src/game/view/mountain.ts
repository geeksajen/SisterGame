import * as THREE from 'three'
import type { Crowd } from '../crowd'
import { BORE } from '../bridge'
import { MOGUL, mogulAt, pointOf } from '../moguls'
import { billow, LOWEST } from '../drift'
import { PACKED } from '../powder'
import { loopOf, onLoop, TREE_CELL, type Building, type Grove, type Level, type Lift, type Point, type Resort, type Run, type Station, type Tree } from '../resort'
import { GET_OFF, ROPE_SIDE } from '../terminal'
import { clamp, hash2, lerp } from '../terrain'
import type { Wildlife } from '../wildlife'
import { AnimalsView } from './animals'
import { BridgeView } from './bridge'
import type { Materials } from './atmosphere'
import { cafeGeometry } from './cafe'
import { LampsView } from './lamps'
import { LanternsView } from './lanterns'
import { discard } from './discard'
import { FROST_KINDS, frostTree } from './frost'
import { PINE_KINDS, pineTree } from './pine'
import * as models from './models'
import { ParkView } from './park'
import { PeopleView } from './people'
import { BAY, PRINCE, WINGS } from './prince'
import { facadeTexture, greetingTexture, signTexture, windowTexture } from './signs'
import { StationsView } from './stations'
import { say } from '../../text'

/** 滑道難度的顏色，和真實雪場的標示相同。 */
export const LEVEL_COLORS: Record<Level, string> = { easy: '#1c9c56', intermediate: '#dc3a2c', advanced: '#1f2738' }

/** 立體地圖上纜車線的顏色，避開滑道難度用的綠、紅、黑。 */
export const LIFT_COLORS: Record<Lift['kind'], string> = { gondola: '#8a3fd1', chair: '#1f78e0' }

/** 樹林區的名牌、邊界桿和地圖上的樹。 */
export const GROVE_COLOR = '#0c7f78'

/** 飯店的門、箭頭和地圖上的標示。 */
export const HOTEL_COLOR = '#c25a0a'

/** 整座山切成大塊；玩家附近的大塊再細分成小塊，細節才夠。 */
const BIG = 320
const SMALL = 80
const SPLIT = 130
const FINE = 62
/** 要離開這麼遠才換回粗的，避免在邊界來回切換 */
const HYSTERESIS = 35

type Detail = 'fine' | 'mid' | 'far'
const STEP: Record<Detail, number> = { fine: 2, mid: 5, far: 10 }

/** 雪包另外用細的格子畫，每格幾公尺；底下的地形往下沉這麼多，才不會從溝底冒出來 */
const BUMP_CELL = 0.55
const SINK: Record<Detail, number> = { fine: 0.3, mid: 0.6, far: 1.4 }
/** 雪包和鬆雪畫到外面這麼寬，邊緣慢慢沉到地形底下 */
const BRIM = 3
/** 樹林區的鬆雪也另外畫：每格幾公尺，一次畫這麼大一塊；邊緣這麼寬以內，底下的地形慢慢沉下去 */
const DRIFT_CELL = 0.8, DRIFT_PATCH = 32, DRIFT_EDGE = 4
/** 鬆雪離玩家這麼遠就不畫，起伏已經看不出來（公尺） */
const DRIFT_FAR = 240
/** 鬆雪快滑到才做：這麼近的要馬上有，這麼遠以內的趁空檔先做好（公尺） */
const DRIFT_NOW = 90, DRIFT_AHEAD = 400
/** 滑行時每一幀最多花幾毫秒做鬆雪：已經看得到的，和先準備的 */
const DRIFT_RUSH = 4, DRIFT_SPARE = 1.5
/** 鬆雪凹下去的地方 */
const DIP = [0.76, 0.81, 0.93]

/** 遠處的樹在比較慢的電腦上只畫這個比例 */
const SPARSE = 0.5
/** 超過這麼多大塊的雪場（留壽都），離玩家 DISTANT 公尺以外的樹和整座山的地圖，一律只畫這個比例，手機才跑得動 */
const VAST = 200, DISTANT = 1200

/** 一塊地。woods 是上面的樹：全部有幾棵，以及比較慢的電腦要畫幾棵 */
/** 朋友的牌子立在前面幾公尺、離中線多遠，以及轉向滑過來的人多少（弧度） */
const GREETING = { ahead: 23, beside: 4.6, turn: 0.14 }
/** 山腳的牆面多半背光，提亮、調暖一點，在雪地前面看起來才是白的 */
const BRIGHT = [1.52, 1.42, 1.3] as const
const GRADES: Record<Level, string> = say.names.levels
interface Tile { group: THREE.Group; detail: Detail; owned: { dispose(): void }[]; woods: { mesh: THREE.InstancedMesh; all: number; few: number }[] }
/** 樹的一部分：形狀和材質 */
type Look = [THREE.BufferGeometry, THREE.Material]
interface Block { x: number; z: number; far: Tile; parts: Map<number, Tile>; split: boolean; distant: boolean }
/** 一條纜車的纜繩，以及上面移動的車廂。 */
interface Line { lift: Lift; mesh: THREE.InstancedMesh; moving: THREE.InstancedMesh; hood: THREE.InstancedMesh | null; first: number; count: number; gap: number; phase: number; own: boolean; lodge: Station | undefined }
/** 蓋一大塊山大約是蓋其他東西的幾倍時間，算進度用 */
const BLOCK_COST = 3
/** 纜車平常多快；玩家在車站旁邊時慢下來，門才來得及開 */
const SPEED = { chair: 4, gondola: 6 }, CRAWL = 1.7
/** 車廂的門在離車站這麼近的地方打開（公尺） */
const DOORWAY = 6

const SNOW = [1, 1, 1], POWDER = [0.89, 0.935, 1], SHADE = [0.77, 0.85, 0.94], WOODS = [0.56, 0.69, 0.75], FAR_WOODS = [0.45, 0.6, 0.64], ROCK = [0.62, 0.67, 0.78], HOLLOW = [0.3, 0.45, 0.74]
/** 鬆雪滑道：一團一團軟軟的，凹的地方比較藍；每團大約幾公尺 */
const PILLOW = [0.7, 0.81, 0.98], PILLOW_SIZE = 5
const blend = (a: number[], b: number[], t: number) => a.map((v, i) => lerp(v, b[i], t))

/** 矩形區塊到一點的水平距離。 */
const distanceTo = (x: number, z: number, size: number, p: { x: number; z: number }) =>
  Math.hypot(Math.max(x - p.x, 0, p.x - x - size), Math.max(z - p.z, 0, p.z - z - size))

const frosts = (detail: Detail) => Array.from({ length: FROST_KINDS[detail] }, (_, kind) => frostTree(kind, detail))

/** 真實雪場的畫面：整座山、樹林、滑道標示、纜車與山腳的建築。 */
export class MountainView {
  private readonly root = new THREE.Group()
  private readonly resort: Resort
  private readonly mat: Materials
  private readonly blocks: Block[] = []
  private readonly lines: Line[] = []
  /** 樹林區的鬆雪，一塊一塊的左上角 */
  private readonly patches: { x: number; z: number; mesh: THREE.Mesh }[] = []
  /** 還沒做的鬆雪；work 有值代表做到一半 */
  private readonly undone: { x: number; z: number; work: Generator<void, void> | null }[] = []
  /** 立體地圖上的滑道線與纜車線，滑行時不顯示 */
  private readonly routes = new THREE.Group()
  /** 搭車處和樹林區入口上方的箭頭，會上下飄動 */
  private readonly arrows: THREE.Mesh[] = []
  private readonly people: PeopleView
  /** 兩頭的車站；蓋好以前沒有 */
  private terminals: StationsView | null = null
  private readonly parks: ParkView
  /** 滑道兩側的桿子；plain 是不算鬆雪旁邊那排的數量，競速時那排收起來 */
  private rods: { mesh: THREE.InstancedMesh; all: number; plain: number } | null = null
  /** 夜間照明；沒有開燈的雪道就沒有 */
  private readonly lamps: LampsView | null
  /** 黃昏的橘燈 */
  private readonly lanterns: LanternsView
  private readonly animals: AnimalsView
  private lastTime = 0
  private thin = false
  /** 一般的房子和苗場王子的牆面，晚上窗戶會亮 */
  private readonly walls: THREE.MeshStandardMaterial[] = []
  private readonly geo = {
    pine: { fine: Array.from({ length: PINE_KINDS }, (_, kind) => pineTree(kind, 'near')), mid: [pineTree(1, 'mid')], far: [pineTree(1, 'far')] },
    cabin: models.cabinGeometry(),
    frost: { fine: frosts('fine'), mid: frosts('mid'), far: frosts('far') },
  }
  private readonly dummy = new THREE.Object3D()
  private readonly part = new THREE.Matrix4()

  constructor(scene: THREE.Scene, materials: Materials, resort: Resort) {
    this.resort = resort
    this.mat = materials
    this.people = new PeopleView(this.root, resort)
    this.animals = new AnimalsView(this.root, resort)
    this.parks = new ParkView(materials, resort)
    this.lamps = resort.lamps.length ? new LampsView(materials, resort) : null
    this.lanterns = new LanternsView(materials, resort)
    this.root.add(this.routes, this.parks.root, this.lanterns.root, ...(this.lamps ? [this.lamps.root] : []))
    this.root.visible = false
    scene.add(this.root)
  }

  /** 把整座山蓋出來。每一段只花幾毫秒，段與段之間可以先去畫別的；回傳做到哪裡（0 到 1），照每一段大約花多久算，進度才走得平均。 */
  *grow(): Generator<number, void> {
    const { resort } = this
    const corners: [number, number][] = []
    for (let x = -resort.halfX; x < resort.halfX; x += BIG) for (let z = -resort.halfZ; z < resort.halfZ; z += BIG) corners.push([x, z])
    const rest: { make: () => void; cost: number }[] = []
    const add = (cost: number, ...makes: (() => void)[]) => rest.push(...makes.map((make) => ({ make, cost })))
    add(1, () => this.root.add(this.backdrop()), () => this.root.add(this.poles()), () => this.root.add(...this.town()),
      () => this.root.add(...this.finishLine(), ...this.stations()), () => this.root.add(...this.gates(), ...this.entrance()), () => this.root.add((this.terminals = new StationsView(this.mat, resort, LIFT_COLORS)).root),
      ...this.parks.steps(), ...resort.moguls.map((_, i) => () => this.addMoguls(i)), ...resort.runs.map((run) => () => this.addRun(run)), ...resort.groves.map((grove) => () => this.addGrove(grove)))
    for (const bridge of resort.bridges) add(1, ...new BridgeView(this.mat, bridge, resort, (x, z) => this.colorAt(x, z, 'fine'), this.root).steps())
    for (const grove of resort.groves) this.drifts(grove)
    if (resort.cafe) add(1, () => this.root.add(this.cafe(resort.cafe!)))
    if (this.lamps) add(1, ...this.lamps.steps())
    add(1, ...this.lanterns.steps())
    add(1, () => this.addLifts(), () => this.addLiftRoutes())
    const total = corners.length * BLOCK_COST + rest.reduce((sum, { cost }) => sum + cost, 0)
    let spent = 0
    for (const [x, z] of corners) {
      this.blocks.push({ x, z, far: this.build(x, z, BIG, 'far'), parts: new Map(), split: false, distant: false })
      yield (spent += BLOCK_COST) / total
    }
    for (const { make, cost } of rest) {
      make()
      yield (spent += cost) / total
    }
  }

  /** 先編譯這座山會用到的著色器，不擋住畫面。 */
  compile(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) { return renderer.compileAsync(this.root, camera, scene) }

  set visible(v: boolean) { this.root.visible = v }
  /** 遠處的樹少畫一些，給比較慢的電腦。 */
  set sparse(v: boolean) {
    if (v === this.thin) return
    this.thin = v
    for (const { far, parts, distant } of this.blocks) for (const tile of [far, ...parts.values()]) this.trim(tile, v || distant)
  }
  private trim(tile: Tile, few: boolean) { for (const w of tile.woods) w.mesh.count = few ? w.few : w.all }
  /** 換到別座雪場時，把整座山從場景和顯示卡清掉。 */
  dispose() { discard(this.root, this.mat) }
  /** 立體地圖才顯示滑道線與纜車線。 */
  set mapped(v: boolean) { this.routes.visible = v }

  /** 依玩家位置調整細節。all 為 true 時一次做完，出發前使用；平常每次只做一塊，避免卡頓。 */
  focus(at: { x: number; z: number } | null, all = false) {
    let budget = all ? Infinity : 1
    this.parks.focus(at)
    if (this.rods) this.rods.mesh.count = this.resort.powderOpen ? this.rods.all : this.rods.plain
    if (at && this.undone.length) this.fill(at, all)
    for (const { x, z, mesh } of this.patches) mesh.visible = !!at && distanceTo(x, z, DRIFT_PATCH, at) < DRIFT_FAR
    for (const b of this.blocks) {
      const near = at ? distanceTo(b.x, b.z, BIG, at) : Infinity, distant = this.blocks.length > VAST && near > DISTANT
      if (distant !== b.distant) {
        b.distant = distant
        this.trim(b.far, this.thin || distant)
      }
      if (near > SPLIT + (b.parts.size ? HYSTERESIS : 0)) {
        if (!b.parts.size) continue
        for (const t of b.parts.values()) this.remove(t)
        b.parts.clear()
        b.split = false
        b.far.group.visible = true
        continue
      }
      for (let i = 0; i < (BIG / SMALL) ** 2; i++) {
        const x = b.x + (i % (BIG / SMALL)) * SMALL, z = b.z + Math.floor(i / (BIG / SMALL)) * SMALL
        const old = b.parts.get(i)
        const detail = distanceTo(x, z, SMALL, at!) < FINE + (old?.detail === 'fine' ? HYSTERESIS : 0) ? 'fine' : 'mid'
        if (old?.detail === detail || budget <= 0) continue
        budget--
        if (old) this.remove(old)
        const tile = this.build(x, z, SMALL, detail)
        tile.group.visible = b.split
        b.parts.set(i, tile)
      }
      // 全部小塊都準備好才換過去，中途不會出現破洞
      if (!b.split && b.parts.size === (BIG / SMALL) ** 2) {
        b.split = true
        b.far.group.visible = false
        for (const t of b.parts.values()) t.group.visible = true
      }
    }
  }

  /**
   * 移動纜車、調整窗光和燈（lanterns 是橘燈），並畫出玩家附近的人和動物。
   * ride 是玩家正在搭的纜車，整條線配合玩家的位置移動；crowd 為 null 時雪場裡沒有別人。
   */
  update(
    time: number, { lamps, lanterns }: { lamps: number; lanterns: number }, night: number, eye: { x: number; y: number; z: number },
    { crowd, wildlife }: { crowd: Crowd | null; wildlife: Wildlife | null }, ride?: { lift: Lift; along: number } | null,
  ) {
    const dt = clamp(time - this.lastTime, 0, 0.1)
    this.lastTime = time
    this.lamps?.update(lamps, lanterns)
    this.lanterns.update(this.routes.visible ? 0 : lanterns)
    for (const wall of this.walls) wall.emissiveIntensity = lamps * 0.9
    this.arrows.forEach((a, i) => {
      a.position.y = a.userData.y + Math.sin(time * 2.6 + i) * 0.55
      a.rotation.y = time * 1.4
    })
    const { dummy, people, part } = this
    // 整座山的地圖上，人和動物小到看不見
    const guests = this.routes.visible ? null : crowd
    this.animals.update(this.routes.visible ? null : wildlife, eye, time, night)
    people.begin(eye, time, night)
    if (guests) people.crowd(guests)
    this.lines.forEach((l, line) => {
      const { lift, lodge } = l, { kind, length } = lift, loop = loopOf(lift)
      // 往山下坐時，玩家在同一條纜繩的另一側
      const back = !!ride && lift === ride.lift.reverse, mine = lift === ride?.lift || back
      // 玩家下車以後，那一台空著繞回山下，才不會又走下來別人
      if (mine) l.own = true
      else if (l.phase < length / 2) l.own = false
      l.phase = mine ? ride!.along + (back ? loop / 2 : 0) : (l.phase + this.paceOf(lift, eye) * dt) % loop
      for (let i = 0; i < l.count; i++) {
        const s = (i * l.gap + l.phase) % loop, p = onLoop(lift, s)
        dummy.position.set(p.x, p.y, p.z)
        dummy.rotation.set(0, -p.heading, 0)
        dummy.scale.setScalar(1)
        dummy.updateMatrix()
        const car = l.first + i
        l.mesh.setMatrixAt(car, dummy.matrix)
        if (kind === 'chair') {
          // 快到站時掀起安全桿，下山的空椅子也開著，上車後再放下來
          const open = p.up ? clamp(Math.max((14 - s) / 8, (s - length + 13) / 7), 0, 1) : 1
          l.moving.setMatrixAt(car, part.makeRotationX(open * 1.9).setPosition(...models.BAR_HINGE).premultiply(dummy.matrix))
          // 罩子比安全桿晚一點蓋下來，掀起來時停在椅背上面
          l.hood?.setMatrixAt(car, part.makeRotationX(Math.min(1, open * 1.3) * 1.45).setPosition(...models.BAR_HINGE).premultiply(dummy.matrix))
        } else {
          const near = Math.min(Math.abs(s - length), Math.abs(s - loop / 2), s, loop - s)
          const open = clamp((DOORWAY - (s > length && s < loop / 2 ? 0 : near)) / 3, 0, 1) * models.DOOR
          for (const end of [-1, 1]) l.moving.setMatrixAt(car * 2 + (end > 0 ? 1 : 0), part.makeTranslation(0, 0, end * (models.DOOR / 2 + open)).premultiply(dummy.matrix))
        }
        // 只有上山的才坐人；玩家自己那一台留給玩家
        if (!guests || (l.own && i === 0)) continue
        const n = line * 997 + i, busy = guests.level === 'busy', off = s - (length - GET_OFF)
        if (p.up && (off < 0 || !lodge)) people.riders(kind, p, n, busy, lift.seats)
        // 到站的人下了車，滑去旁邊的小木屋休息
        else if (lodge && off >= 0) people.arrivals(lift, lodge.path, off, n, busy)
      }
      if (l.hood) l.hood.instanceMatrix.needsUpdate = true
      l.mesh.instanceMatrix.needsUpdate = l.moving.instanceMatrix.needsUpdate = true
    })
    this.terminals?.turn((lift) => this.lines.find((l) => l.lift === lift)!.phase)
    people.end()
  }

  /** 這條纜車現在走多快。站房裡的車廂要慢到看得到人走出來。 */
  private paceOf({ kind, ends }: Lift, eye: { x: number; z: number }) {
    if (kind === 'chair') return SPEED.chair
    const near = Math.min(...ends.map((t) => (t ? Math.hypot(t.x - eye.x, t.z - eye.z) : Infinity)))
    return lerp(CRAWL, SPEED.gondola, clamp((near - 40) / 60, 0, 1))
  }

  // ---- 地形與樹林 ----
  private remove(t: Tile) {
    this.root.remove(t.group)
    t.owned.forEach((o) => o.dispose())
  }

  private build(x: number, z: number, size: number, detail: Detail): Tile {
    const group = new THREE.Group()
    const tile: Tile = { group, detail, owned: [], woods: [] }
    const ground = new THREE.Mesh(this.terrain(x, z, size, detail), this.mat.slope)
    ground.receiveShadow = detail !== 'far'
    tile.owned.push(ground.geometry)
    group.add(ground)

    // 比較慢的電腦只畫排在前面的
    const trees: Tree[] = [], spare: Tree[] = []
    const cells = (v: number) => [Math.floor(v / TREE_CELL) - 1, Math.floor((v + size) / TREE_CELL) + 1]
    const [i0, i1] = cells(x), [j0, j1] = cells(z)
    for (let i = i0; i <= i1; i++) {
      for (let j = j0; j <= j1; j++) {
        // 遠處的樹只畫一半，放大一點補回來；單獨的樹少一棵就看得出來，一定要畫
        const lone = this.resort.isLone(i, j)
        if (detail === 'far' && (i + j) % 2 && !lone) continue
        const t = this.resort.treeAt(i, j)
        if (t && t.x >= x && t.x < x + size && t.z >= z && t.z < z + size) (detail === 'fine' || lone || hash2(i, j + 6007) < SPARSE ? trees : spare).push(t)
      }
    }
    const { pine, frost } = this.geo
    const plant = (kept: (t: Tree) => boolean, looks: Look[]) => {
      const first = trees.filter(kept), all = [...first, ...spare.filter(kept)]
      if (all.length) this.plant(tile, all, first.length, x + size / 2, z + size / 2, size, looks)
    }
    // 樹有幾種長相，同一棵永遠是同一種
    pine[detail].forEach(({ trunk, leaves, snow }, kind) => plant((t) => !t.frosted && Math.floor(t.rot * 7) % pine[detail].length === kind, [...(detail === 'fine' ? [[trunk, this.mat.trunk] as Look] : []), [leaves, this.mat.leaves], [snow, this.mat.snow]]))
    if (this.resort.groves.length) frost[detail].forEach((look, kind) => plant((t) => t.frosted && Math.floor(t.rot * 7) % frost[detail].length === kind, [[look, this.mat.ramp]]))
    this.root.add(group)
    return tile
  }

  /** few 是比較慢的電腦要畫幾棵。 */
  private plant(tile: Tile, trees: Tree[], few: number, cx: number, cz: number, size: number, looks: Look[]) {
    const { dummy } = this
    const matrix = new THREE.InstancedBufferAttribute(new Float32Array(trees.length * 16), 16)
    let low = Infinity, high = -Infinity
    trees.forEach((t, i) => {
      const y = this.resort.heightAt(t.x, t.z)
      low = Math.min(low, y)
      high = Math.max(high, y)
      dummy.position.set(t.x, y - 0.2 * t.scale, t.z)
      dummy.rotation.set(0, t.rot, 0)
      dummy.scale.setScalar(t.scale * (tile.detail === 'far' ? 1.3 : 1))
      dummy.scale.y *= t.frosted ? Math.max(t.tall, 1.3) / 2 : t.tall
      dummy.updateMatrix()
      dummy.matrix.toArray(matrix.array, i * 16)
    })
    const sphere = new THREE.Sphere(new THREE.Vector3(cx, (low + high) / 2 + 4, cz), Math.hypot(size * 0.71, (high - low) / 2 + 14))
    for (const [geometry, material] of looks) {
      const mesh = new THREE.InstancedMesh(geometry, material, trees.length)
      mesh.instanceMatrix = matrix
      mesh.boundingSphere = sphere
      mesh.castShadow = mesh.receiveShadow = tile.detail === 'fine'
      if (this.thin) mesh.count = few
      tile.woods.push({ mesh, all: trees.length, few })
      tile.owned.push(mesh)
      tile.group.add(mesh)
    }
  }

  private colorAt(x: number, z: number, detail: Detail) {
    const { resort } = this
    const forest = resort.groveAt(x, z) ? 0.25 : resort.forestAt(x, z)
    const off = clamp(resort.clearance(x, z) / 4 + 0.5, 0, 1)
    const wild = blend(POWDER, detail === 'far' ? WOODS : SHADE, forest)
    const steep = off > 0.5 ? clamp((resort.fallLine(x, z, 6).grade - 1.1) * 2, 0, 1) : 0
    const loose = resort.powderAt(x, z)?.depth ?? 0
    const color = blend(blend(loose ? blend(SNOW, PILLOW, loose * (0.4 + 0.6 * billow(x / PILLOW_SIZE, z / PILLOW_SIZE))) : SNOW, wild, off), ROCK, steep)
    if (detail === 'far') return color
    // 雪面深淺不一，滑過去才看得出速度
    const grain = 1 - hash2(Math.round(x * 3), Math.round(z * 3)) * 0.12
    return color.map((v, i) => v * lerp(grain, 1, i * 0.3))
  }

  /** 地形畫多高。雪包由 addMoguls、樹林區的鬆雪由 drifts 另外畫，底下的往下沉；PARK 的跳台由 ParkView 畫。 */
  private bedAt(x: number, z: number, detail: Detail) {
    const { resort } = this, spot = resort.mogulsAt(x, z), bridge = resort.bridges.find((b) => b.covers(x, z))
    // 橋、隧道和兩頭的路由 BridgeView 畫
    if (bridge) {
      const ground = resort.groundAt(x, z), top = resort.level(false, () => resort.bareHeight(x, z)), at = bridge.spot(x, z), off = Math.max(Math.abs(top - ground), at.past <= 0 && Math.abs(at.v) < BORE + 1 ? 1 : 0)
      return Math.min(ground, top, off ? bridge.floorAt(at.t) + Math.max(0, at.gap - BORE) : Infinity) - SINK[detail] * clamp(off * 4, 0, 1)
    }
    if (!spot) {
      const loose = resort.looseAt(x, z)
      return resort.bareHeight(x, z) - (loose ? (SINK[detail] + LOWEST) * clamp(loose.inside / DRIFT_EDGE, 0, 1) : 0)
    }
    const { field, s, u } = spot, inside = Math.min(s, field.length - s, u - field.left, field.right - u)
    return resort.bareHeight(x, z) - SINK[detail] * clamp(inside / 1.5, 0, 1)
  }

  /** 記下樹林區哪些地方要鋪沒壓過的雪。一片樹林要算很久，又只有近的才畫，所以快滑到才由 fill 做。 */
  private drifts(grove: Grove) {
    const xs = grove.path.map((p) => p[0]), zs = grove.path.map((p) => p[1]), room = Math.max(grove.width, ...(grove.widths ?? [])) + BRIM
    for (let x = Math.min(...xs) - room; x < Math.max(...xs) + room; x += DRIFT_PATCH) {
      for (let z = Math.min(...zs) - room; z < Math.max(...zs) + room; z += DRIFT_PATCH) this.undone.push({ x, z, work: null })
    }
  }
  /** 從最近的開始鋪雪。all 是鏡頭剛跳過來，近的一次做完；平常每一幀只做一點點，滑行才不會頓。 */
  private fill(at: { x: number; z: number }, all: boolean) {
    const began = performance.now()
    for (;;) {
      let next = -1, near = all ? DRIFT_NOW : DRIFT_AHEAD
      for (const [i, { x, z }] of this.undone.entries()) {
        const far = distanceTo(x, z, DRIFT_PATCH, at)
        if (far < near) [next, near] = [i, far]
      }
      if (next < 0) return
      const patch = this.undone[next], limit = all ? Infinity : near < DRIFT_FAR ? DRIFT_RUSH : DRIFT_SPARE
      patch.work ??= this.addDrift(patch.x, patch.z)
      while (!patch.work.next().done) if (performance.now() - began > limit) return
      this.undone.splice(next, 1)
      if (performance.now() - began > limit) return
    }
  }
  /** 一塊沒壓過的雪：一團一團軟軟的，凹的地方比較藍。每做一排停一下，可以分好幾幀做完。 */
  private *addDrift(x0: number, z0: number): Generator<void, void> {
    const { resort } = this, n = Math.round(DRIFT_PATCH / DRIFT_CELL), side = n + 1, position: number[] = [], color: number[] = [], index: number[] = []
    // 範圍是整片的長方形，很多塊其實碰不到樹林；先看過，才不用算顏色
    const spots: ReturnType<Resort['looseAt']>[] = []
    for (let r = 0; r <= n; r++) {
      for (let c = 0; c <= n; c++) spots.push(resort.looseAt(x0 + c * DRIFT_CELL, z0 + r * DRIFT_CELL))
      if (r % 8 === 7) yield
    }
    if (spots.every((at) => !at)) return
    const shown = spots.map((at) => !!at)
    for (let r = 0; r <= n; r++) {
      for (let c = 0; c <= n; c++) {
        const x = x0 + c * DRIFT_CELL, z = z0 + r * DRIFT_CELL, at = spots[r * side + c], wild = at ? resort.wildAt(x, z, at) : 0, drift = at ? resort.driftAt(x, z, at) : 0
        // 邊界外的一圈只用來把邊緣收到地形底下
        position.push(x, resort.slopeHeight(x, z) + drift + (at ? lerp(-0.12, 0.02, clamp(at.inside / 1.5, 0, 1)) : -0.3), z)
        const grain = 1 - hash2(Math.round(x * 3), Math.round(z * 3)) * 0.05
        color.push(...blend(wild < 1 ? this.colorAt(x, z, 'fine') : SNOW, blend(SNOW, DIP, clamp(0.45 - drift * 1.35, 0, 1)).map((v) => v * grain), wild))
      }
      yield
    }
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const a = r * side + c, b = a + 1, d = a + side, e = d + 1
        if (!(shown[a] || shown[b] || shown[d] || shown[e])) continue
        if ((r + c) % 2) index.push(a, d, b, b, d, e)
        else index.push(a, e, b, a, d, e)
      }
    }
    if (!index.length) return
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3))
    g.setIndex(index)
    g.computeVertexNormals()
    const mesh = new THREE.Mesh(g, this.mat.slope)
    mesh.receiveShadow = true
    this.patches.push({ x: x0, z: z0, mesh })
    this.root.add(mesh)
  }

  /** 一整片雪包。頂上比較白、溝裡比較藍，遠遠就看得出一顆一顆的。 */
  private addMoguls(i: number) {
    const { resort } = this, field = resort.moguls[i], { left, right, length } = field
    const rows = Math.round((length + BRIM * 2) / BUMP_CELL), cols = Math.round((right - left + BRIM * 2) / BUMP_CELL), side = cols + 1
    const position: number[] = [], color: number[] = [], index: number[] = []
    for (let r = 0; r <= rows; r++) {
      for (let c = 0; c <= cols; c++) {
        const s = lerp(-BRIM, length + BRIM, r / rows), u = lerp(left - BRIM, right + BRIM, c / cols), { x, z } = pointOf(field, s, u)
        const tall = mogulAt({ field, s, u }), inside = Math.min(s, length - s, u - left, right - u)
        position.push(x, resort.slopeHeight(x, z) + tall + lerp(-0.3, 0.02, clamp(1 + inside / BRIM, 0, 1)), z)
        // 溝底比較藍；每顆的左右兩面一亮一暗，陰天也看得出是圓的
        const deep = 1 - clamp((tall / MOGUL - 0.05) / 0.6, 0, 1), slant = clamp((mogulAt({ field, s, u: u + 0.4 }) - mogulAt({ field, s, u: u - 0.4 })) * 1.4, -1, 1)
        const grain = 1 - hash2(Math.round(x * 3), Math.round(z * 3)) * 0.05
        color.push(...blend(SNOW, HOLLOW, clamp(deep * 0.85 - slant * 0.3, 0, 1) * clamp(inside / 2.5, 0, 1)).map((v) => v * grain))
        if (r === rows || c === cols) continue
        const a = r * side + c, b = a + 1, d = a + side, e = d + 1
        if ((r + c) % 2) index.push(a, b, d, b, e, d)
        else index.push(a, b, e, a, e, d)
      }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3))
    g.setIndex(index)
    g.computeVertexNormals()
    const mesh = new THREE.Mesh(g, this.mat.slope)
    mesh.receiveShadow = true
    this.root.add(mesh)
  }

  /** 一塊地形。四周往下折一圈當裙邊，遮住不同細節之間的縫隙。 */
  private terrain(x0: number, z0: number, size: number, detail: Detail) {
    const step = STEP[detail], n = size / step, side = n + 3
    const positions = new Float32Array(side * side * 3), colors = new Float32Array(side * side * 3)
    const index: number[] = []
    for (let r = 0; r < side; r++) {
      for (let c = 0; c < side; c++) {
        const i = clamp(c - 1, 0, n), j = clamp(r - 1, 0, n)
        const inner = i > 0 && j > 0 && i < n && j < n
        // 稍微打亂格點，雪面才有低多邊形的手感
        const nudge = (salt: number) => (inner ? (hash2(Math.round(x0 / step) + i + salt, Math.round(z0 / step) + j) - 0.5) * step * 0.5 : 0)
        const x = x0 + i * step + nudge(0), z = z0 + j * step + nudge(5231)
        const skirt = r === 0 || c === 0 || r === side - 1 || c === side - 1 ? step * 2 : 0
        const o = (r * side + c) * 3
        positions[o] = x
        positions[o + 1] = this.bedAt(x, z, detail) - skirt
        positions[o + 2] = z
        colors.set(this.colorAt(x, z, detail), o)
        if (r < side - 1 && c < side - 1) {
          const a = r * side + c, b = a + 1, d = a + side, e = d + 1
          if ((r + c) % 2) index.push(a, d, b, b, d, e)
          else index.push(a, e, b, a, d, e)
        }
      }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    g.setIndex(index)
    // 平面著色由材質在繪製時計算，這裡的法線只是讓光照有值
    g.computeVertexNormals()
    return g
  }

  /** 遊玩範圍外的真實山景。 */
  private backdrop() {
    const { cell, cols, rows, heights, forest } = this.resort.far
    const halfX = ((cols - 1) * cell) / 2, halfZ = ((rows - 1) * cell) / 2
    const positions: number[] = [], colors: number[] = [], index: number[] = []
    const point = (c: number, r: number, drop = 0) => {
      const i = r * cols + c
      const slope = Math.abs(heights[i] - (heights[i + 1] ?? heights[i])) + Math.abs(heights[i] - (heights[i + cols] ?? heights[i]))
      positions.push(c * cell - halfX, heights[i] - drop, r * cell - halfZ)
      colors.push(...(forest[i] ? FAR_WOODS : slope > cell * 0.95 ? ROCK : SNOW))
    }
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) point(c, r)
    // 中間挖空的部分由近處的地形填滿
    const hole = { c0: (halfX - this.resort.halfX) / cell, r0: (halfZ - this.resort.halfZ) / cell, c1: 0, r1: 0 }
    hole.c1 = cols - 1 - hole.c0
    hole.r1 = rows - 1 - hole.r0
    for (let r = 0; r < rows - 1; r++) {
      for (let c = 0; c < cols - 1; c++) {
        if (r >= hole.r0 && r < hole.r1 && c >= hole.c0 && c < hole.c1) continue
        const a = r * cols + c, b = a + 1, d = a + cols, e = d + 1
        if ((r + c) % 2) index.push(a, d, b, b, d, e)
        else index.push(a, e, b, a, d, e)
      }
    }
    // 挖空處的邊緣往下折，從裡面看不到縫
    const edge = (c: number, r: number, c2: number, r2: number) => {
      const base = positions.length / 3
      point(c, r, 60)
      point(c2, r2, 60)
      index.push(r * cols + c, r2 * cols + c2, base, r2 * cols + c2, base + 1, base)
    }
    for (let c = hole.c0; c < hole.c1; c++) for (const r of [hole.r0, hole.r1]) edge(c, r, c + 1, r)
    for (let r = hole.r0; r < hole.r1; r++) for (const c of [hole.c0, hole.c1]) edge(c, r, c, r + 1)

    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
    g.setIndex(index)
    g.computeVertexNormals()
    const mesh = new THREE.Mesh(g, this.mat.backdrop)
    mesh.frustumCulled = false
    return mesh
  }

  // ---- 滑道標示 ----
  /** 滑道兩側的桿子，顏色代表難度；路口留空，不會擋在別條滑道上。 */
  private poles() {
    const spots: { x: number; z: number; color: string }[] = []
    const woods: Run[] = this.resort.groves
    for (const run of [...this.resort.runs, ...woods]) {
      if (!run.name) continue
      const wood = woods.includes(run)
      // 窄路的急彎多，桿子插密一點才看得出路往哪裡轉
      for (let s = 12; s < run.length; s += run.width < 7 ? 12 : 26) {
        const p = this.resort.pointOn(run, s), color = wood ? GROVE_COLOR : LEVEL_COLORS[this.resort.levelAt(run, s)]
        for (const side of [-1, 1]) {
          const d = side * (this.resort.widthAt(run, s) + 0.6)
          const x = p.x + Math.cos(p.heading) * d, z = p.z + Math.sin(p.heading) * d
          if (this.resort.clearance(x, z) > 0.3 && !this.resort.bridges.some((b) => Math.hypot(b.x - x, b.z - z) < 30)) spots.push({ x, z, color })
        }
      }
    }
    // 鬆雪滑道旁邊壓平的那條用綠色桿子隔開，新手才看得出從哪裡下去
    const plain = spots.length
    for (const { run, from, to, flat } of this.resort.powder) {
      for (let s = from; s <= to; s += 16) {
        const p = this.resort.pointOn(run, s), d = flat * (this.resort.widthAt(run, s) - PACKED)
        spots.push({ x: p.x + Math.cos(p.heading) * d, z: p.z + Math.sin(p.heading) * d, color: LEVEL_COLORS.easy })
      }
    }
    const mesh = new THREE.InstancedMesh(models.poleGeometry(), this.mat.painted, spots.length)
    const color = new THREE.Color()
    spots.forEach((s, i) => {
      this.dummy.position.set(s.x, this.resort.heightAt(s.x, s.z), s.z)
      this.dummy.rotation.set(0, 0, 0)
      this.dummy.scale.setScalar(1)
      this.dummy.updateMatrix()
      mesh.setMatrixAt(i, this.dummy.matrix)
      mesh.setColorAt(i, color.set(s.color))
    })
    mesh.frustumCulled = false
    this.rods = { mesh, all: spots.length, plain }
    return mesh
  }

  /** 滑道起點的名牌，以及立體地圖上的路線。 */
  private addRun(run: Run) {
    const { resort } = this
    // 白邊在下、難度顏色在上，夜晚也看得清楚；難度分段的一段一條
    for (const { from, to, width, color, order } of [
      { from: 0, to: run.length, width: 9.5, color: '#ffffff', order: 5 },
      ...resort.stagesOf(run).map((part) => ({ ...part, width: 6, color: LEVEL_COLORS[part.level], order: 6 })),
    ]) {
      const count = Math.ceil((to - from) / 12)
      const strip: number[] = [], index: number[] = []
      for (let i = 0; i <= count; i++) {
        const p = resort.pointOn(run, lerp(from, to, i / count))
        for (const side of [-1, 1]) {
          const x = p.x + Math.cos(p.heading) * side * width, z = p.z + Math.sin(p.heading) * side * width
          strip.push(x, resort.heightAt(x, z) + 3, z)
        }
        if (i < count) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
      }
      this.addRoute(strip, index, color, order)
    }
    if (!run.name) return

    // 名牌放在路邊，面向滑下來的人；選一側不會擋到其他滑道的。人在 SHOULDER_FROM 以後才會散開，不會撞到它
    const spotAt = (s: number) => {
      const p = resort.pointOn(run, s)
      return [1, -1].map((side) => {
        const d = side * (resort.widthAt(run, s) + 1.6)
        const x = p.x + Math.cos(p.heading) * d, z = p.z + Math.sin(p.heading) * d
        return { x, z, heading: p.heading, room: resort.offRun(x, z) }
      }).sort((a, b) => b.room - a.room)[0]
    }
    // 通往車站的聯絡道沒有現場名稱，牌子盡量靠近岔路口，遠遠就看得到
    const { x, z, heading, room } = run.ja ? spotAt(46) : [10, 16, 22, 28, 34, 40, 46].map(spotAt).find((s) => s.room >= 0.5) ?? spotAt(46)
    if (room < 0.5) return
    this.addSign(x, z, heading, run.name, run.ja, LEVEL_COLORS[resort.levelAt(run, 0)])
  }

  /** 立在路邊的名牌，面向往 heading 滑的人。 */
  private addSign(x: number, z: number, heading: number, name: string, ja: string, color: string) {
    const board = new THREE.Group()
    const frame = new THREE.Mesh(models.signGeometry(), this.mat.painted)
    const face = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 1.65), new THREE.MeshBasicMaterial({ map: signTexture(name, ja, color) }))
    face.position.set(0, 2.6, 0.12)
    frame.castShadow = true
    board.add(frame, face)
    board.position.set(x, this.resort.heightAt(x, z), z)
    board.rotation.y = -heading
    this.root.add(board)
  }

  private greeting: THREE.Group | null = null
  /** 朋友分享的雪道：從 along 往前一點的路邊，立著一塊積雪的牌子；name 是 null 就收掉。 */
  greet(name: null): void
  greet(name: string, run: Run, along: number): void
  greet(name: string | null, run?: Run, along = 0) {
    if (this.greeting) discard(this.greeting, this.mat)
    this.greeting = null
    if (name === null || !run) return
    const { resort } = this, at = Math.min(along + GREETING.ahead, run.length), p = resort.pointOn(run, at)
    const d = Math.min(GREETING.beside, resort.widthAt(run, at) - 1), x = p.x + Math.cos(p.heading) * d, z = p.z + Math.sin(p.heading) * d
    const board = new THREE.Group(), frame = new THREE.Mesh(models.greetingGeometry(), this.mat.painted)
    const face = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 2.4), new THREE.MeshBasicMaterial({ map: greetingTexture(say.sport.invited(name), run.name, resort.name + say.common.dot + GRADES[run.level]) }))
    face.position.set(0, 2.7, 0.13)
    frame.castShadow = true
    board.add(frame, face)
    board.position.set(x, resort.heightAt(x, z), z)
    board.scale.setScalar(1.12)
    // 稍微轉向滑過來的人
    board.rotation.y = -p.heading - GREETING.turn
    this.root.add(this.greeting = board)
  }

  /** 樹林區：入口的牌子和裡面的小發現；地圖上的一整片樹由介面畫（ui/wood-map.ts）。 */
  private addGrove(grove: Grove) {
    const { resort } = this, { find } = grove
    // 牌子立在入口深處的一側，從滑道上就看得到，也不擋路
    const mouth = resort.pointOn(grove, 12)
    this.addSign(mouth.x + Math.cos(mouth.heading) * 7, mouth.z + Math.sin(mouth.heading) * 7, mouth.heading, grove.name, say.signs.woods(grove.ja!), GROVE_COLOR)

    this.root.add(this.arrow(mouth.x, mouth.z, GROVE_COLOR))

    if (find) this.addShrine(grove, find)
  }

  /** 小神社面向樹林中間，滑過來的人看得到鳥居。 */
  private addShrine(grove: Grove, find: NonNullable<Grove['find']>) {
    const { resort } = this
    const near = grove.path.reduce((a, b) => (Math.hypot(b[0] - find.x, b[1] - find.z) < Math.hypot(a[0] - find.x, a[1] - find.z) ? b : a))
    const shrine = new THREE.Mesh(models.shrineGeometry(), this.mat.painted)
    shrine.position.set(find.x, resort.heightAt(find.x, find.z) - 0.1, find.z)
    shrine.rotation.y = Math.atan2(near[0] - find.x, near[1] - find.z)
    shrine.castShadow = shrine.receiveShadow = true
    this.root.add(shrine)
  }

  /** 地圖上的一條線；不受地形遮擋，order 大的蓋在上面。 */
  private addRoute(position: number[], index: number[], color: string, order: number) {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
    g.setIndex(index)
    const line = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, fog: false, side: THREE.DoubleSide, depthTest: false, transparent: true }))
    line.renderOrder = order
    this.routes.add(line)
  }

  /** 立體地圖上的纜車：白底加彩色虛線，兩端各一個圓點，和實線的滑道分開。 */
  private addLiftRoutes() {
    const drawn: Lift[] = []
    const ends = (l: Lift) => [l.supports[0], l.supports.at(-1)!]
    for (const lift of this.resort.lifts) {
      // 並排的兩條纜椅在地圖上會疊在一起，畫一條就好
      if (drawn.some((d) => ends(d).every((p, i) => Math.hypot(p.x - ends(lift)[i].x, p.z - ends(lift)[i].z) < 25))) continue
      drawn.push(lift)
      const path = new THREE.CurvePath<THREE.Vector3>()
      const points = lift.supports.map((s) => new THREE.Vector3(s.x, s.y, s.z))
      points.slice(1).forEach((p, i) => path.add(new THREE.LineCurve3(points[i], p)))
      const [a, b] = ends(lift), length = path.getLength()
      const heading = Math.atan2(b.x - a.x, -(b.z - a.z))
      const wide = lift.kind === 'gondola' ? 1.25 : 1
      const position: number[] = [], index: number[] = []
      const piece = (from: number, to: number, width: number) => {
        const n = position.length / 3
        for (const s of [from, to]) {
          const p = path.getPointAt(clamp(s / length, 0, 1))
          for (const side of [-width, width]) position.push(p.x + Math.cos(heading) * side, p.y, p.z + Math.sin(heading) * side)
        }
        index.push(n, n + 1, n + 2, n + 1, n + 3, n + 2)
      }
      const dot = (p: { x: number; y: number; z: number }, radius: number) => {
        // 延伸到範圍外的纜車，邊界那一頭不是車站
        if (this.resort.outside(p.x, p.z) > -40) return
        const n = position.length / 3
        position.push(p.x, p.y, p.z)
        for (let i = 0; i < 20; i++) position.push(p.x + Math.cos((i / 20) * Math.PI * 2) * radius, p.y, p.z + Math.sin((i / 20) * Math.PI * 2) * radius)
        for (let i = 0; i < 20; i++) index.push(n, n + 1 + i, n + 1 + ((i + 1) % 20))
      }
      for (const layer of ['edge', 'dash'] as const) {
        position.length = index.length = 0
        if (layer === 'edge') for (let i = 1, s = 0; i < points.length; i++) piece(s, s += points[i].distanceTo(points[i - 1]), 6 * wide)
        else for (let s = 0; s < length; s += 38) piece(s, Math.min(length, s + 24), 3.8 * wide)
        for (const p of [a, b]) dot(p, layer === 'edge' ? 17 : 12)
        this.addRoute(position, index, layer === 'edge' ? '#ffffff' : LIFT_COLORS[lift.kind], layer === 'edge' ? 7 : 8)
      }
    }
  }

  /** 終點：雪地上的黑白格線，加上一排旗子。 */
  private finishLine() { return this.resort.finishes.flatMap((line) => this.finishStrip(line)) }
  private finishStrip(line: readonly Point[]) {
    const { resort } = this
    const flags: THREE.BufferGeometry[] = []
    let walked = 0
    for (let i = 1; i < line.length; i++) {
      const [ax, az] = line[i - 1], [bx, bz] = line[i]
      const length = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / length, dz = (bz - az) / length
      for (let s = (18 - (walked % 18)) % 18; s < length; s += 18) {
        const x = ax + dx * s, z = az + dz * s
        flags.push(models.flagGeometry([x, resort.heightAt(x, z), z], Math.atan2(-dz, dx), Math.round((walked + s) / 18) % 2 ? '#ffc531' : '#e8402f'))
      }
      walked += length
    }
    const strip = new THREE.Mesh(models.checkerGeometry(line, (x, z) => resort.heightAt(x, z)), this.mat.ramp)
    const row = new THREE.Mesh(models.merged(flags), this.mat.ramp)
    strip.receiveShadow = row.castShadow = true
    return [strip, row]
  }

  // ---- 纜車與建築 ----
  private stations() {
    const { cabin } = this.geo
    const list = this.resort.stations
    const place = (geometry: THREE.BufferGeometry, material: THREE.Material, stations: typeof list) => {
      const mesh = new THREE.InstancedMesh(geometry, material, stations.length)
      stations.forEach((s, i) => {
        this.dummy.position.set(s.x, this.resort.heightAt(s.x, s.z) - 0.7, s.z)
        this.dummy.rotation.set(0, s.rot, 0)
        this.dummy.scale.setScalar(s.scale)
        this.dummy.updateMatrix()
        mesh.setMatrixAt(i, this.dummy.matrix)
      })
      mesh.castShadow = mesh.receiveShadow = true
      mesh.frustumCulled = false
      return mesh
    }
    return [
      ...cabin.walls.map((walls, color) => place(walls, this.mat.painted, list.filter((s) => s.color === color))),
      // 斜坡上的地基，才不會懸空
      place(models.painted(new THREE.BoxGeometry(4.3, 5, 3.5), '#8d7f86', { at: [0, -2.4, 0] }), this.mat.painted, list),
      place(cabin.roof, this.mat.snow, list), place(cabin.windows, this.mat.window, list), place(cabin.smoke, this.mat.smoke, list),
    ]
  }

  /** 搭車處：雪地上的圓圈、寫著站名的門，和遠遠就看得到的箭頭。 */
  private gates() {
    const { resort } = this
    return resort.docks.map((dock) => {
      const color = LIFT_COLORS[dock.lift.kind], group = this.spot(dock, color, 5)

      // 門立在圓圈靠山下那一側，滑下來時正好面對站名
      const x = dock.x - Math.sin(dock.heading) * 5.4, z = dock.z + Math.cos(dock.heading) * 5.4
      const gate = new THREE.Group()
      const frame = new THREE.Mesh(models.dockGateGeometry(), new THREE.MeshStandardMaterial({ color, vertexColors: true, flatShading: true, roughness: 0.9 }))
      frame.castShadow = true
      gate.add(frame)
      const face = new THREE.MeshBasicMaterial({ map: signTexture(dock.lift.name, dock.start.ja, color) })
      for (const side of [1, -1]) {
        const board = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 1.8), face)
        board.position.set(0, 4.1, side * 0.13)
        board.rotation.y = side > 0 ? 0 : Math.PI
        gate.add(board)
      }
      gate.position.set(x, resort.heightAt(x, z), z)
      gate.rotation.y = Math.PI - dock.heading
      group.add(gate)
      return group
    })
  }

  /** 可以停下來做事的地方：雪地上的圓圈，加上遠遠就看得到的箭頭。 */
  private spot({ x: cx, z: cz }: { x: number; z: number }, color: string, radius: number) {
    const { resort } = this, group = new THREE.Group()
    const ring: number[] = [], index: number[] = []
    for (let i = 0; i <= 40; i++) {
      const a = (i / 40) * Math.PI * 2
      for (const r of [radius - 0.6, radius]) {
        const x = cx + Math.sin(a) * r, z = cz + Math.cos(a) * r
        ring.push(x, resort.heightAt(x, z) + 0.12, z)
      }
      if (i < 40) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
    }
    const circle = new THREE.BufferGeometry()
    circle.setAttribute('position', new THREE.Float32BufferAttribute(ring, 3))
    circle.setIndex(index)
    group.add(new THREE.Mesh(circle, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide })), this.arrow(cx, cz, color))
    return group
  }

  /** 飄在上方、遠遠就看得到的箭頭。 */
  private arrow(x: number, z: number, color: string) {
    const arrow = new THREE.Mesh(models.arrowGeometry(), new THREE.MeshBasicMaterial({ color, fog: false }))
    arrow.userData.y = this.resort.heightAt(x, z) + 9
    arrow.position.set(x, arrow.userData.y, z)
    this.arrows.push(arrow)
    return arrow
  }

  /** 飯店的大門：亮著燈的玻璃門、積雪的雨遮和招牌。 */
  private entrance() {
    const { hotel } = this.resort
    if (!hotel) return []
    const { door, heading, name } = hotel, porch = new THREE.Group(), shape = models.entranceGeometry()
    const add = (geometry: THREE.BufferGeometry, material: THREE.Material) => {
      const mesh = new THREE.Mesh(geometry, material)
      mesh.castShadow = mesh.receiveShadow = true
      porch.add(mesh)
      return mesh
    }
    add(shape.frame, this.mat.painted)
    add(shape.snow, this.mat.snow)
    add(shape.glass, this.mat.window)
    const sign = add(new THREE.PlaneGeometry(8, 3), new THREE.MeshBasicMaterial({ map: signTexture(name, say.signs.hotel, HOTEL_COLOR) }))
    sign.position.set(0, 7.6, 0.75)
    sign.castShadow = false
    porch.position.set(door.x, this.resort.heightAt(hotel.x, hotel.z), door.z)
    porch.rotation.y = Math.PI - heading
    return [porch, this.spot(hotel, HOTEL_COLOR, 4)]
  }

  private addLifts() {
    const { resort } = this
    const towers: { x: number; y: number; z: number; tall: number; heading: number }[] = []
    const ropes: THREE.BufferGeometry[] = []
    /** 長得一樣的椅子放在一起畫：雙人、四人，有沒有罩子 */
    const styleOf = ({ kind, seats, hood }: Lift) => (kind === 'gondola' ? kind : `${seats > 2 ? 'wide' : 'chair'}${hood ? '+hood' : ''}`)
    const counts = new Map<string, number>()
    const plans = resort.lifts.map((lift) => {
      lift.supports.forEach((s, i) => {
        const b = lift.supports[i + 1] ?? s, a = lift.supports[i + 1] ? s : lift.supports[i - 1]
        const heading = Math.atan2(b.x - a.x, -(b.z - a.z))
        if (s.tower) towers.push({ x: s.x, y: s.y, z: s.z, tall: s.y - resort.heightAt(s.x, s.z), heading })
        if (b === s) return
        for (const side of [-ROPE_SIDE, ROPE_SIDE]) {
          const ox = Math.cos(heading) * side, oz = Math.sin(heading) * side
          ropes.push(models.ropeGeometry([s.x + ox, s.y, s.z + oz], [b.x + ox, b.y, b.z + oz]))
        }
      })
      const gap = lift.kind === 'gondola' ? 95 : 34
      const loop = loopOf(lift), count = Math.floor(loop / gap), first = counts.get(styleOf(lift)) ?? 0
      counts.set(styleOf(lift), first + count)
      return { lift, first, count, gap: loop / count, phase: 0, own: false, lodge: resort.stations.find((s) => s.lift === lift) }
    })

    const posts = new THREE.InstancedMesh(models.towerGeometry(), this.mat.painted, towers.length)
    const arms = new THREE.InstancedMesh(models.towerArmGeometry(), this.mat.painted, towers.length)
    towers.forEach((t, i) => {
      this.dummy.rotation.set(0, -t.heading, 0)
      this.dummy.position.set(t.x, t.y - t.tall - 1, t.z)
      this.dummy.scale.set(1, t.tall + 1, 1)
      this.dummy.updateMatrix()
      posts.setMatrixAt(i, this.dummy.matrix)
      this.dummy.position.set(t.x, t.y, t.z)
      this.dummy.scale.setScalar(1)
      this.dummy.updateMatrix()
      arms.setMatrixAt(i, this.dummy.matrix)
    })
    const cars = new Map([...counts].map(([style, count]) => {
      const cabin = style === 'gondola', wide = style.startsWith('wide') ? 3.3 : models.CHAIR
      const make = (geometry: THREE.BufferGeometry, material: THREE.Material, many: number) => new THREE.InstancedMesh(geometry, material, many)
      const mesh = make(cabin ? models.gondolaGeometry() : models.chairGeometry(wide), this.mat.painted, count)
      const moving = make(cabin ? models.cabinDoorGeometry() : models.chairBarGeometry(wide), this.mat.painted, cabin ? count * 2 : count)
      const hood = style.endsWith('+hood') ? make(models.chairHoodGeometry(wide), this.mat.hood, count) : null
      return [style, { mesh, moving, hood }]
    }))
    for (const m of [posts, arms, ...[...cars.values()].flatMap((c) => [c.mesh, c.moving, ...(c.hood ? [c.hood] : [])])]) {
      m.frustumCulled = false
      m.castShadow = m.material !== this.mat.hood
      this.root.add(m)
    }
    const rope = new THREE.Mesh(models.merged(ropes), this.mat.painted)
    this.root.add(rope)
    this.lines.push(...plans.map((p) => ({ ...p, ...cars.get(styleOf(p.lift))! })))
  }

  /** 山腰的木屋餐廳：南邊和靠滑道那一側的山牆掛著招牌。 */
  private cafe(cafe: NonNullable<Resort['cafe']>) {
    const ground = cafe.building.path.map(([x, z]) => this.resort.heightAt(x, z)), floor = Math.max(...ground) + 0.15, group = new THREE.Group()
    const { solid, snow, glass, smoke, sign } = cafeGeometry(cafe, floor - Math.min(...ground) + 1.5), face = new THREE.MeshBasicMaterial({ map: signTexture(cafe.name, cafe.ja, '#8a4b24') })
    group.add(this.mesh(solid, this.mat.painted), this.mesh(snow, this.mat.snow), new THREE.Mesh(glass, this.mat.window), new THREE.Mesh(smoke, this.mat.smoke))
    for (const [x, z, turn] of [[0, sign.south, 0], [sign.east, 0, Math.PI / 2]]) {
      const board = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 2.1), face)
      board.position.set(x, sign.high, z)
      board.rotation.y = turn
      group.add(board)
    }
    group.position.set(cafe.x, floor, cafe.z)
    return group
  }

  /** 山腳的飯店與房子，形狀和位置來自真實地圖。 */
  private town() {
    const { resort } = this
    const prince = resort.id === PRINCE.resort ? resort.buildings.filter((b) => b.height > PRINCE.taller) : []
    const walls = new Wall(), roof: number[] = []
    for (const b of resort.buildings) {
      if (prince.includes(b) || b === resort.cafe?.building) continue
      const ground = b.path.map(([x, z]) => resort.heightAt(x, z)), low = Math.min(...ground) - 2, top = Math.max(...ground) + b.height
      let walked = 0
      for (const [p, q, length] of sides(b.path)) {
        // 實際的窗戶太密，遠看會糊成一片，所以放大成兩倍
        walls.add(p, q, low, top, walked / 8, (walked + length) / 8, (low - top) / 6.4, 0)
        walked += length
      }
      lid(roof, b.path, top)
    }
    return [this.mesh(walls.geometry(), this.wall(windowTexture)), ...(prince.length ? this.prince(prince, roof) : []), this.mesh(flat(roof), this.mat.snow)]
  }

  private mesh(geometry: THREE.BufferGeometry, material: THREE.Material) {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.castShadow = mesh.receiveShadow = true
    return mesh
  }
  private wall(draw: (lit: boolean) => THREE.Texture) {
    const material = new THREE.MeshStandardMaterial({ map: draw(false), emissiveMap: draw(true), emissive: '#ffffff', emissiveIntensity: 0, flatShading: true, roughness: 0.9 })
    this.walls.push(material)
    return material
  }

  /** 苗場王子：地圖上的外圍是裙樓，上面疊著每一棟。屋頂的雪一起放進 roof。 */
  private prince(lots: readonly Building[], roof: number[]) {
    const { resort } = this, faces = { ribbon: new Wall(), wide: new Wall(), grid: new Wall() }, solid: THREE.BufferGeometry[] = []
    const level = Math.max(...lots.flatMap((b) => b.path.map(([x, z]) => resort.heightAt(x, z))))
    /** 牆上的一塊：along 是牆的哪裡，out 是突出牆面多少 */
    const slab = (p: Point, q: Point, along: number, y: number, [wide, tall, out]: [number, number, number], color: string, bright: readonly number[] = [1, 1, 1]) => {
      const g = models.painted(new THREE.BoxGeometry(wide, tall, out * 2), color, { at: [lerp(p[0], q[0], along), y, lerp(p[1], q[1], along)], turn: [0, -Math.atan2(q[1] - p[1], q[0] - p[0]), 0] })
      const { array } = g.attributes.color
      for (let i = 0; i < array.length; i++) array[i] *= bright[i % 3]
      solid.push(g)
    }
    for (const { path } of lots) {
      const low = Math.min(...path.map(([x, z]) => resort.heightAt(x, z))) - 2, top = level + PRINCE.podium
      for (const [p, q, length] of sides(path)) faces.ribbon.add(p, q, low, top, 0, Math.max(1, Math.round(length / 6)) / 4, (low - top) / 16, 0)
      lid(roof, path, top)
    }
    for (const { outline, height, cap, face, solid: shut, slit } of WINGS) {
      const foot = level + PRINCE.podium, top = level + height, longest = Math.max(...sides(outline).map(([, , length]) => length))
      for (const [p, q, length] of sides(outline)) {
        const middle = length > longest * 0.6
        if (face === 'blank' || (shut && !middle)) {
          slab(p, q, 0.5, (foot + top) / 2, [length, top - foot, 0.15], '#ffffff', BRIGHT)
          if (!middle || !slit) continue
          if (slit === 'glass') slab(p, q, 0.5, (foot + top) / 2 - 3, [2.6, top - foot - 9, 0.3], '#4b6b86')
          else for (let y = foot + 3; y < top - 5; y += 4.2) slab(p, q, 0.5, y, [5, 1.1, 0.3], '#50637d')
          continue
        }
        // 每一面牆剛好是整數間，轉角才不會切到窗戶
        const { wide, tall } = BAY[face], bays = Math.max(1, Math.round(length / wide)), eaves = top - cap
        faces[face].add(p, q, foot, eaves, 0, bays / 4, (foot - eaves) / tall / 4, 0)
        slab(p, q, 0.5, top - cap / 2, [length + 0.3, cap, 0.15], '#ffffff', BRIGHT)
        // 屋頂下面那圈陰影，把頂上的白牆和客房分開
        if (cap > 5) slab(p, q, 0.5, eaves, [length + 0.2, 0.7, 0.35], '#8b9bb0')
      }
      lid(roof, outline, top)
    }
    return [
      ...(['ribbon', 'wide', 'grid'] as const).map((face) => {
        const material = this.wall((lit) => facadeTexture(face, lit))
        material.color.setRGB(...BRIGHT)
        return this.mesh(faces[face].geometry(), material)
      }),
      this.mesh(models.merged(solid), this.mat.painted),
    ]
  }
}

/** 房子的每一面牆：兩端和長度，繞的方向一律讓牆面朝外。 */
function sides(path: readonly Point[]): [Point, Point, number][] {
  const around = THREE.ShapeUtils.isClockWise(path.map(([x, z]) => new THREE.Vector2(x, z))) ? [...path].reverse() : path
  return around.map((p, i) => {
    const q = around[(i + 1) % around.length]
    return [p, q, Math.hypot(q[0] - p[0], q[1] - p[1])]
  })
}
/** 積雪的平屋頂。 */
function lid(roof: number[], path: readonly Point[], top: number) {
  const points = sides(path).map(([[x, z]]) => new THREE.Vector2(x, z))
  for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(points, [])) for (const n of [i, k, j]) roof.push(points[n].x, top + 0.02, points[n].y)
}
function flat(position: number[], uv?: number[]) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.computeVertexNormals()
  return g
}
/** 貼同一張圖的牆。 */
class Wall {
  private readonly position: number[] = []
  private readonly uv: number[] = []
  add(p: Point, q: Point, low: number, top: number, u0: number, u1: number, v0: number, v1: number) {
    for (const [[x, z], y, u, v] of [[p, low, u0, v0], [p, top, u0, v1], [q, low, u1, v0], [q, low, u1, v0], [p, top, u0, v1], [q, top, u1, v1]] as const) {
      this.position.push(x, y, z)
      this.uv.push(u, v)
    }
  }
  geometry() { return flat(this.position, this.uv) }
}
