import * as THREE from 'three'
import { LAMP_TALL, type Lamp, type Resort } from '../resort'
import { clamp } from '../terrain'
import { merged, painted } from './models'
import type { Materials } from './atmosphere'

/** 燈從燈桿往雪道伸出去多遠、照亮雪面的中心在前面幾公尺，以及光暈多大 */
const ARM = 1.7, AHEAD = 9, SPREAD = 15
/** 雪面上的光一格幾公尺、一塊幾公尺，以及浮在雪面上多高 */
const CELL = 4, PATCH = 80, LIFT = 0.1

const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d)
/** 從 a 到 b 慢慢由 0 變成 1。 */
const smoothstep = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}
/** 燈桿，燈朝 -z；插進雪裡一公尺。 */
const poleGeometry = () => merged([
  painted(new THREE.CylinderGeometry(0.13, 0.2, LAMP_TALL + 1, 6), '#5b6b86', { at: [0, LAMP_TALL / 2 - 0.5, 0] }),
  painted(box(0.14, 0.14, ARM + 0.3), '#5b6b86', { at: [0, LAMP_TALL - 0.1, -ARM / 2] }),
  ...[-0.55, 0.55].map((x) => painted(box(0.95, 0.5, 0.55), '#3a4864', { at: [x, LAMP_TALL - 0.15, -ARM], turn: [0.6, 0, 0] })),
  painted(new THREE.DodecahedronGeometry(0.42, 0), '#ffffff', { at: [0, LAMP_TALL + 0.1, 0] }),
])
const bulbGeometry = () => merged([-0.55, 0.55].map((x) => painted(box(0.8, 0.36, 0.12), '#ffffff', { at: [x, LAMP_TALL - 0.33, -ARM - 0.28], turn: [0.6, 0, 0] })))

/** 中間亮、邊緣慢慢變暗的圓，當燈的光暈。 */
function haloTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const c = canvas.getContext('2d')!, fade = c.createRadialGradient(32, 32, 0, 32, 32, 32)
  fade.addColorStop(0, 'rgba(255,255,255,1)')
  fade.addColorStop(0.16, 'rgba(255,255,255,0.55)')
  fade.addColorStop(0.45, 'rgba(255,255,255,0.14)')
  fade.addColorStop(1, 'rgba(255,255,255,0)')
  c.fillStyle = fade
  c.fillRect(0, 0, 64, 64)
  return new THREE.CanvasTexture(canvas)
}

/** 雪道的夜間照明。場景裡不加真的燈（會讓所有著色器重編）：雪面上的光是疊上去的一層亮色。 */
export class LampsView {
  readonly root = new THREE.Group()
  private readonly resort: Resort
  private readonly bulbs = new THREE.MeshBasicMaterial({ color: '#9fb0cc' })
  private readonly halo = new THREE.PointsMaterial({ color: '#ffe2a6', size: 11, map: haloTexture(), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })
  private readonly pool = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })
  private readonly off = new THREE.Color('#9fb0cc')
  private readonly on = new THREE.Color('#fff4d2')

  constructor(materials: Materials, resort: Resort) {
    this.resort = resort
    const { lamps } = resort, at = new THREE.Object3D(), glow: number[] = []
    const poles = new THREE.InstancedMesh(poleGeometry(), materials.painted, lamps.length), bulbs = new THREE.InstancedMesh(bulbGeometry(), this.bulbs, lamps.length)
    lamps.forEach(({ x, z, heading }, i) => {
      const y = resort.heightAt(x, z)
      at.position.set(x, y, z)
      at.rotation.set(0, -heading, 0)
      at.updateMatrix()
      poles.setMatrixAt(i, at.matrix)
      bulbs.setMatrixAt(i, at.matrix)
      glow.push(x + Math.sin(heading) * (ARM + 0.5), y + LAMP_TALL - 0.4, z - Math.cos(heading) * (ARM + 0.5))
    })
    poles.castShadow = true
    const halos = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(glow, 3)), this.halo)
    for (const m of [poles, bulbs, halos]) m.frustumCulled = false
    this.root.add(poles, bulbs, halos)
  }

  /** 雪面上的光，一塊一塊做，載入時才不會卡。 */
  steps() {
    const near = new Map<string, { x: number; z: number; lamps: Lamp[] }>(), reach = SPREAD * 2
    for (const lamp of this.resort.lamps) {
      const x = lamp.x + Math.sin(lamp.heading) * AHEAD, z = lamp.z - Math.cos(lamp.heading) * AHEAD
      for (let i = Math.floor((x - reach) / PATCH); i <= Math.floor((x + reach) / PATCH); i++) {
        for (let j = Math.floor((z - reach) / PATCH); j <= Math.floor((z + reach) / PATCH); j++) {
          const key = `${i},${j}`, patch = near.get(key) ?? { x: i * PATCH, z: j * PATCH, lamps: [] }
          patch.lamps.push({ ...lamp, x, z })
          near.set(key, patch)
        }
      }
    }
    return [...near.values()].map((patch) => () => this.light(patch))
  }
  private light({ x: x0, z: z0, lamps }: { x: number; z: number; lamps: Lamp[] }) {
    const n = PATCH / CELL, side = n + 1, position: number[] = [], color: number[] = [], bright: number[] = [], index: number[] = []
    for (let r = 0; r <= n; r++) for (let c = 0; c <= n; c++) {
      const x = x0 + c * CELL, z = z0 + r * CELL
      let b = 0, gap = Infinity
      for (const l of lamps) {
        const far = Math.hypot(l.x - x, l.z - z)
        gap = Math.min(gap, far)
        b += 1 - smoothstep(0, SPREAD * 2, far)
      }
      b = clamp(b, 0, 1)
      bright.push(b)
      position.push(x, gap < SPREAD * 2 + CELL * 2 ? this.resort.heightAt(x, z) + LIFT : 0, z)
      color.push(0.3 * b, 0.215 * b, 0.07 * b)
    }
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      const a = r * side + c, corners = [a, a + 1, a + side, a + side + 1]
      if (corners.every((k) => !bright[k])) continue
      index.push(a, a + side, a + 1, a + 1, a + side, a + side + 1)
    }
    if (!index.length) return
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3))
    g.setIndex(index)
    this.root.add(new THREE.Mesh(g, this.pool))
  }

  /** lamps 是天色有多需要燈 0..1：白天關著，黃昏開始亮。lanterns 是橘燈有多亮：天還沒全黑，雪上的白光淡一點，橘光才明顯。 */
  update(lamps: number, lanterns: number) {
    const shine = smoothstep(0.3, 1, lamps)
    this.bulbs.color.lerpColors(this.off, this.on, clamp(shine * 3, 0, 1))
    this.halo.opacity = shine * 0.9
    this.pool.opacity = shine * (1 - 0.4 * lanterns)
  }
}
