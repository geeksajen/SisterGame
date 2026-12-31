import * as THREE from 'three'
import { CHUNK, type Chunk, type Course, type Gate, type Obstacle } from '../course'
import { groundHeight, hash2, trackCenter } from '../terrain'
import { raiseArch } from './arch'
import type { Materials } from './atmosphere'
import { discard } from './discard'
import * as models from './models'
import { PINE_KINDS, pineTree } from './pine'

const AHEAD = 8
const BEHIND = 2
const ROW = 2
/** 滑多遠以後收掉起點的拱門 */
const GONE = 100
/** 地形橫切面的取樣點：雪道附近細、遠處山壁粗。 */
const COLUMNS = (() => {
  const half = [2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 28, 32, 38, 44, 52, 60, 70, 82, 96]
  return [...half.map((v) => -v).reverse(), 0, ...half]
})()

interface GateView { gate: Gate; group: THREE.Group; arrow: THREE.Mesh; age: number }
interface ChunkView {
  chunk: Chunk
  group: THREE.Group
  owned: { dispose(): void }[]
  coins: THREE.InstancedMesh | null
  gate: GateView | null
  baseY: number
  baseZ: number
}

/** 把賽道資料變成看得到的雪坡；隨玩家前進新增與回收區塊。 */
export class WorldView {
  private readonly views = new Map<number, ChunkView>()
  private readonly root = new THREE.Group()
  private readonly mat: Materials
  private readonly geo = {
    pines: Array.from({ length: PINE_KINDS }, (_, kind) => pineTree(kind, 'near')),
    rock: models.rockGeometry(),
    ice: models.iceGeometry(),
    log: models.logGeometry(),
    cabin: models.cabinGeometry(),
    coin: models.coinGeometry(),
    gate: models.gateGeometry(),
  }
  /** 固定數量的窗光，每幀移到最近的小屋，避免燈數變動造成重新編譯 */
  private readonly lamps = [0, 1, 2].map(() => new THREE.PointLight('#ffb347', 0, 17, 1.8))
  private readonly dummy = new THREE.Object3D()
  private course: Course | null = null
  private finish: THREE.Mesh | null = null
  /** 起點的拱門，滑遠了就收掉 */
  private entrance: THREE.Group | null = null

  constructor(scene: THREE.Scene, materials: Materials) {
    this.mat = materials
    this.root.add(...this.lamps)
    scene.add(this.root)
  }

  /** 兩人比賽時每位玩家各有一份世界，畫誰的畫面就只顯示誰的。 */
  /** 只在畫這位玩家的畫面時才看得到的東西，和賽道一起收起來。 */
  get stage() { return this.root }
  get visible() { return this.root.visible }
  set visible(v: boolean) { this.root.visible = v }

  reset(course: Course, goal: number | null) {
    this.clear()
    this.course = course
    if (goal === null) return
    const baseY = -goal * 0.3
    this.finish = new THREE.Mesh(models.finishGeometry(-goal, baseY), this.mat.painted)
    this.finish.position.set(0, baseY, -goal)
    this.finish.castShadow = this.finish.receiveShadow = true
    this.root.add(this.finish)
  }

  clear() {
    for (const i of [...this.views.keys()]) this.remove(i)
    this.course = null
    this.lower()
    if (!this.finish) return
    this.root.remove(this.finish)
    this.finish.geometry.dispose()
    this.finish = null
  }

  /** 在起點立一座拱門。回傳名牌的正中央。 */
  raise(name: string, small: string, color: string, x: number, z: number, half: number) {
    this.lower()
    const paint = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.32, flatShading: true, roughness: 0.9 })
    const { group, sign } = raiseArch({ x, z, heading: 0 }, half, name, small, paint, color, groundHeight, this.mat)
    this.entrance = group
    this.root.add(group)
    return sign
  }
  private lower() {
    if (this.entrance) discard(this.entrance, this.mat)
    this.entrance = null
  }

  update(distance: number, time: number, dt: number, lampPower: number) {
    if (!this.course) return
    if (this.entrance && distance > GONE) this.lower()
    const here = Math.floor(distance / CHUNK)
    for (const i of [...this.views.keys()]) if (i < here - BEHIND || i > here + AHEAD) this.remove(i)
    for (let i = here - BEHIND; i <= here + AHEAD; i++) if (!this.views.has(i)) this.views.set(i, this.build(this.course.chunk(i)))
    this.course.dropBefore(here - BEHIND - 1)

    const cabins: Obstacle[] = []
    for (const [i, v] of this.views) {
      if (i >= here - 1 && i <= here + 4) {
        this.spinCoins(v, time)
        for (const o of v.chunk.obstacles) if (o.kind === 'cabin' && -o.z > distance - 12) cabins.push(o)
      }
      if (v.gate) this.animateGate(v.gate, time, dt)
    }
    cabins.sort((a, b) => b.z - a.z)
    this.lamps.forEach((lamp, i) => {
      const c = cabins[i]
      lamp.intensity = c ? 17 * lampPower : 0
      if (c) lamp.position.set(c.x + Math.sin(c.rot) * 3.8, groundHeight(c.x, c.z) + 2.2, c.z + Math.cos(c.rot) * 3.8)
    })
  }

  private remove(index: number) {
    const v = this.views.get(index)
    if (!v) return
    this.root.remove(v.group)
    v.owned.forEach((o) => o.dispose())
    this.views.delete(index)
  }

  private build(chunk: Chunk): ChunkView {
    // 區塊內用相對座標，滑很遠之後畫面也不會因浮點誤差抖動
    const baseZ = -chunk.index * CHUNK
    const baseY = baseZ * 0.3
    const group = new THREE.Group()
    group.position.set(0, baseY, baseZ)
    const view: ChunkView = { chunk, group, owned: [], coins: null, gate: null, baseY, baseZ }

    const ground = new THREE.Mesh(this.terrain(chunk.index, baseY, baseZ), this.mat.snow)
    ground.receiveShadow = true
    view.owned.push(ground.geometry)
    group.add(ground)

    const of = (kind: Obstacle['kind']) => chunk.obstacles.filter((o) => o.kind === kind)
    const scatter = (geometry: THREE.BufferGeometry, material: THREE.Material, list: Obstacle[], sink: number, stretchX = false) => {
      if (!list.length) return
      const mesh = new THREE.InstancedMesh(geometry, material, list.length)
      list.forEach((o, i) => {
        this.dummy.position.set(o.x, groundHeight(o.x, o.z) - baseY - sink * o.scale, o.z - baseZ)
        this.dummy.rotation.set(0, stretchX ? 0 : o.rot, 0)
        this.dummy.scale.set(stretchX ? o.halfLength : o.scale, o.scale, o.scale)
        this.dummy.updateMatrix()
        mesh.setMatrixAt(i, this.dummy.matrix)
      })
      mesh.castShadow = mesh.receiveShadow = true
      mesh.computeBoundingSphere()
      view.owned.push(mesh)
      group.add(mesh)
    }
    const { pines, rock, ice, log, cabin } = this.geo
    const trees = of('tree'), rocks = of('rock'), logs = of('log'), cabins = of('cabin')
    pines.forEach((pine, kind) => {
      const kin = trees.filter((t) => Math.floor(t.rot * 7) % PINE_KINDS === kind)
      scatter(pine.trunk, this.mat.trunk, kin, 0.15)
      scatter(pine.leaves, this.mat.leaves, kin, 0.15)
      scatter(pine.snow, this.mat.snow, kin, 0.15)
    })
    scatter(rock.stone, this.mat.rock, rocks, 0)
    scatter(rock.snow, this.mat.snow, rocks, 0)
    scatter(ice, this.mat.ice, of('ice'), 0.1)
    scatter(log.wood, this.mat.painted, logs, 0.05, true)
    scatter(log.snow, this.mat.snow, logs, 0.05, true)
    cabin.walls.forEach((walls, i) => scatter(walls, this.mat.painted, cabins.filter((c) => c.color === i), 0.6))
    scatter(cabin.roof, this.mat.snow, cabins, 0.6)
    scatter(cabin.windows, this.mat.window, cabins, 0.6)
    scatter(cabin.smoke, this.mat.smoke, cabins, 0.6)

    for (const r of chunk.ramps) {
      const mesh = new THREE.Mesh(models.rampGeometry(r, baseY, baseZ), this.mat.ramp)
      mesh.castShadow = mesh.receiveShadow = true
      view.owned.push(mesh.geometry)
      group.add(mesh)
    }

    if (chunk.coins.length) {
      const coins = new THREE.InstancedMesh(this.geo.coin, this.mat.coin, chunk.coins.length)
      coins.castShadow = true
      coins.frustumCulled = false
      view.coins = coins
      view.owned.push(coins)
      this.spinCoins(view, 0)
      group.add(coins)
    }

    if (chunk.gate) {
      const g = chunk.gate
      const holder = new THREE.Group()
      holder.position.set(g.x, groundHeight(g.x, g.z) + 2.35 - baseY, g.z - baseZ)
      const ring = new THREE.Mesh(this.geo.gate.ring, this.mat.gate)
      const arrow = new THREE.Mesh(this.geo.gate.arrow, this.mat.gate)
      ring.castShadow = true
      holder.add(ring, arrow)
      group.add(holder)
      view.gate = { gate: g, group: holder, arrow, age: 0 }
    }
    this.root.add(group)
    return view
  }

  private terrain(index: number, baseY: number, baseZ: number) {
    const rows = CHUNK / ROW + 1
    const cols = COLUMNS.length
    const positions = new Float32Array(rows * cols * 3)
    const indices: number[] = []
    for (let r = 0; r < rows; r++) {
      // 用全域列號取亂數，相鄰區塊的邊界頂點會完全重合
      const row = index * (CHUNK / ROW) + r
      const z0 = -row * ROW
      for (let c = 0; c < cols; c++) {
        const wobble = Math.abs(COLUMNS[c]) > 24 ? 1.6 : 0.9
        const x = trackCenter(z0) + COLUMNS[c] + (hash2(c, row) - 0.5) * wobble
        const z = z0 + (hash2(c + 91, row) - 0.5) * 0.9
        const i = (r * cols + c) * 3
        positions[i] = x
        positions[i + 1] = groundHeight(x, z) - baseY
        positions[i + 2] = z - baseZ
        if (r < rows - 1 && c < cols - 1) {
          const a = r * cols + c, b = a + 1, d = a + cols, e = d + 1
          if ((r + c) % 2) indices.push(a, b, d, b, e, d)
          else indices.push(a, b, e, a, e, d)
        }
      }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    g.setIndex(indices)
    g.computeVertexNormals()
    return g
  }

  private spinCoins(v: ChunkView, time: number) {
    if (!v.coins) return
    v.chunk.coins.forEach((coin, i) => {
      this.dummy.position.set(coin.x, groundHeight(coin.x, coin.z) + coin.lift - v.baseY, coin.z - v.baseZ)
      this.dummy.rotation.set(0, time * 3 + coin.z * 0.25, 0)
      this.dummy.scale.setScalar(coin.taken ? 0 : 1)
      this.dummy.updateMatrix()
      v.coins!.setMatrixAt(i, this.dummy.matrix)
    })
    v.coins.instanceMatrix.needsUpdate = true
  }

  private animateGate(v: GateView, time: number, dt: number) {
    const { state } = v.gate
    v.arrow.position.y = 3.7 + Math.sin(time * 4) * 0.22
    v.arrow.rotation.y = time * 1.6
    if (state === 'pending') {
      v.group.scale.setScalar(1 + Math.sin(time * 4) * 0.025)
      return
    }
    if (v.age === 0) {
      const m = state === 'delivered' ? this.mat.gateDone : this.mat.gateMissed
      v.group.children.forEach((c) => { (c as THREE.Mesh).material = m })
      v.arrow.visible = false
    }
    v.age += dt
    if (state === 'delivered') v.group.scale.setScalar(Math.max(0.001, 1 + v.age * 2.2 - v.age * v.age * 5))
    if (v.age > 0.75 && state === 'delivered') v.group.visible = false
  }
}
