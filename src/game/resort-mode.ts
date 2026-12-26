import * as THREE from 'three'
import { FreeRide } from './freeride'
import { MountainRider } from './mountain-rider'
import type { Resort, Start } from './resort'
import type { Stage } from './rider'
import type { JumpMode } from './skater'
import { clamp } from './terrain'
import { lookOf, type ThemeId } from './themes'
import type { Atmosphere } from './view/atmosphere'
import type { Snowfall } from './view/effects'
import { MountainView } from './view/mountain'

export interface RideResult {
  startId: string
  start: string
  time: number
  best: number
  isBest: boolean
  /** 時速（公里） */
  topSpeed: number
  distance: number
  drop: number
  runs: string[]
  tricks: number
}

/** 地圖鏡頭往下看的斜度：每退一公尺升高多少 */
const MAP_TILT = 0.58
/** 地圖四周至少留多少像素，編號才不會貼邊 */
const MAP_MARGIN = 44
const TURN_LIMIT = 1.15

/** 真實雪場：立體地圖選起點，然後自由滑到山腳。 */
export class ResortMode {
  readonly resort: Resort
  readonly rider: MountainRider
  sky: ThemeId
  private readonly view: MountainView
  private readonly camera = new THREE.PerspectiveCamera(32, 1, 20, 16000)
  /** 地圖轉到哪個角度，0 是從山腳正面看 */
  private turn = 0
  private turnTo = 0
  /** 地圖上一定要看得到的點：起點和每條雪道 */
  private readonly framed: THREE.Vector3[]
  private readonly at = new THREE.Vector3()

  constructor(stage: Stage, resort: Resort, sky: ThemeId) {
    this.resort = resort
    this.sky = sky
    const stand = (x: number, z: number) => new THREE.Vector3(x, resort.heightAt(x, z), z)
    this.framed = [...resort.starts.map((s) => stand(s.x, s.z)), ...resort.runs.flatMap((run) => run.path.map(([x, z]) => stand(x, z)))]
    this.view = new MountainView(stage.scene, stage.materials, resort)
    this.rider = new MountainRider(stage, resort, new FreeRide(resort, resort.starts[0], 'instant'))
    this.hide()
  }

  hide() {
    this.view.visible = false
    this.view.focus(null)
    this.rider.hide()
  }

  /** 顯示整座山，準備選起點。 */
  showMap() {
    this.view.visible = this.view.mapped = true
    this.view.focus(null)
    this.rider.hide()
  }

  begin(start: Start, jumpMode: JumpMode) {
    this.view.visible = true
    this.view.mapped = false
    this.rider.reset(new FreeRide(this.resort, start, jumpMode))
    this.view.focus(this.rider.sim, true)
  }

  /** 拖曳地圖時左右轉動。 */
  turnMap(amount: number) { this.turnTo = clamp(this.turnTo + amount, -TURN_LIMIT, TURN_LIMIT) }

  /** 某個起點在地圖畫面上的位置，單位是像素。 */
  project(start: Start) {
    this.at.set(start.x, this.resort.heightAt(start.x, start.z) + 12, start.z).project(this.camera)
    return { x: ((this.at.x + 1) / 2) * innerWidth, y: ((1 - this.at.y) / 2) * innerHeight }
  }

  /** 一趟的成績；best 是這個起點之前的最佳時間。 */
  result(best: number | undefined): RideResult {
    const { sim } = this.rider
    const time = sim.finishTime ?? sim.time
    return {
      startId: sim.start.id, start: sim.start.name, time, best: Math.min(best ?? Infinity, time), isBest: best === undefined || time < best,
      topSpeed: Math.round(sim.topSpeed * 3.6), distance: Math.round(sim.travelled), drop: sim.start.drop,
      runs: [...new Set(sim.visited.map((r) => r.name))], tricks: sim.tricks,
    }
  }

  /** cover 是面板在左邊和下面佔掉的像素，整座山會放進剩下的空間。 */
  drawMap(renderer: THREE.WebGLRenderer, scene: THREE.Scene, atmosphere: Atmosphere, time: number, dt: number, cover: { left: number; bottom: number }) {
    this.turn += (this.turnTo - this.turn) * (1 - Math.exp(-10 * dt))
    const { camera } = this
    camera.aspect = innerWidth / Math.max(1, innerHeight)
    this.at.set(170, this.resort.heightAt(1000, 100) + 370, -190)
    const outward = new THREE.Vector3(Math.cos(this.turn), MAP_TILT, Math.sin(this.turn)).normalize()
    camera.position.copy(this.at).add(outward)
    camera.lookAt(this.at)
    const back = this.fit(innerWidth - cover.left, innerHeight - cover.bottom)
    camera.position.copy(this.at).addScaledVector(outward, back)
    camera.setViewOffset(innerWidth, innerHeight, -cover.left / 2, cover.bottom / 2, innerWidth, innerHeight)
    atmosphere.haze = back * 0.95
    this.paint(renderer, scene, atmosphere, camera, this.at, time)
  }

  /** 鏡頭照目前的方向要退多遠，所有起點和雪道才放得進這麼大的空間。 */
  private fit(width: number, height: number) {
    const pixel = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) / (Math.max(1, innerHeight) / 2)
    const wide = pixel * Math.max(40, width / 2 - MAP_MARGIN), tall = pixel * Math.max(40, height / 2 - MAP_MARGIN)
    const facing = this.camera.quaternion.clone().invert(), p = new THREE.Vector3()
    return this.framed.reduce((back, spot) => {
      p.copy(spot).sub(this.at).applyQuaternion(facing)
      return Math.max(back, p.z + Math.max(Math.abs(p.x) / wide, Math.abs(p.y) / tall))
    }, 0)
  }

  drawRide(renderer: THREE.WebGLRenderer, scene: THREE.Scene, atmosphere: Atmosphere, snowfall: Snowfall, time: number) {
    const { sim, camera } = this.rider
    this.rider.setAspect(innerWidth / Math.max(1, innerHeight))
    this.view.focus(sim)
    atmosphere.haze = 260
    snowfall.update(time, camera, renderer.domElement.height)
    this.paint(renderer, scene, atmosphere, camera, this.at.set(sim.x, sim.y, sim.z), time)
  }

  private paint(renderer: THREE.WebGLRenderer, scene: THREE.Scene, atmosphere: Atmosphere, camera: THREE.PerspectiveCamera, focus: THREE.Vector3, time: number) {
    atmosphere.update(lookOf(this.sky), focus, camera, time)
    this.view.update(time, atmosphere.lamps)
    renderer.setViewport(0, 0, innerWidth, innerHeight)
    renderer.setScissorTest(false)
    renderer.render(scene, camera)
  }
}
