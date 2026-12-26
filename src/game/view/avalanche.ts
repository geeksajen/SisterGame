import * as THREE from 'three'
import { createRandom, groundHeight, trackCenter } from '../terrain'
import type { SnowSpray } from './effects'

const ROLLERS = 340
const CHUNKS = 110
const PUFFS = 46

/** 翻滾的雪牆：每顆雪塊沿橢圓軌道滾動，頂端往前、底部往後，看起來像整面浪。 */
export class AvalancheView {
  private readonly group = new THREE.Group()
  private readonly rollers: THREE.InstancedMesh
  private readonly chunks: THREE.InstancedMesh
  private readonly puffs: THREE.InstancedMesh
  private readonly seeds: number[][]
  private readonly dummy = new THREE.Object3D()

  constructor(scene: THREE.Scene) {
    const snow = new THREE.MeshStandardMaterial({ color: '#f6f9ff', emissive: '#c9dcff', emissiveIntensity: 0.14, flatShading: true })
    this.rollers = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), snow, ROLLERS)
    this.chunks = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), snow, CHUNKS)
    this.puffs = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), snow, PUFFS)
    for (const m of [this.rollers, this.chunks, this.puffs]) {
      m.frustumCulled = false
      this.group.add(m)
    }
    this.rollers.castShadow = this.rollers.receiveShadow = this.chunks.castShadow = true
    const rnd = createRandom(99)
    this.seeds = Array.from({ length: ROLLERS }, () => [rnd(), rnd(), rnd(), rnd(), rnd()])
    scene.add(this.group)
  }

  private set(mesh: THREE.InstancedMesh, i: number, x: number, y: number, z: number, size: number, spin: number) {
    this.dummy.position.set(x, y, z)
    this.dummy.rotation.set(-spin, i * 1.7, i)
    this.dummy.scale.setScalar(size)
    this.dummy.updateMatrix()
    mesh.setMatrixAt(i, this.dummy.matrix)
  }

  update(front: number, visible: boolean, time: number, spray: SnowSpray) {
    this.group.visible = visible
    if (!visible) return
    const center = trackCenter(front)
    const height = (u: number) => 11 + 3.2 * Math.sin(u * 7 + time * 0.5) + 2 * Math.sin(u * 17 + 1)

    this.seeds.forEach(([a, b, c, d, e], i) => {
      const u = a * 2 - 1
      const angle = b * Math.PI * 2 + time * (1.5 + c * 0.9)
      const reach = 0.5 + 0.5 * Math.sqrt(d)
      const z = front + 9 + Math.cos(angle) * 8 * reach + Math.abs(u) * 5
      const x = center + u * 40
      const y = groundHeight(center + u * 22, z) + height(u) * (0.4 + 0.52 * Math.sin(angle) * reach)
      this.set(this.rollers, i, x, y, z, 1.2 + e * 2.7, angle)
    })
    for (let i = 0; i < CHUNKS; i++) {
      const [a, b, c, d] = this.seeds[i]
      const x = center + (a * 2 - 1) * 26
      const hop = Math.abs(Math.sin(time * (3 + c * 4) + b * 9))
      const z = front - 3.5 * d + 3
      this.set(this.chunks, i, x, groundHeight(x, z) + hop * (0.6 + c * 2.6), z, 0.15 + c * 0.65, time * 6 + i)
    }
    for (let i = 0; i < PUFFS; i++) {
      const [a, b, c] = this.seeds[i + 120]
      const u = a * 2 - 1
      const cycle = (time * (0.35 + c * 0.3) + b) % 1
      const z = front + 5 - cycle * 5
      this.set(this.puffs, i, center + u * 34, groundHeight(center + u * 20, z) + 1 + b * height(u) * 0.8 + cycle * 2, z, (0.8 + c * 1.7) * Math.sin(cycle * Math.PI), i)
    }
    for (const m of [this.rollers, this.chunks, this.puffs]) m.instanceMatrix.needsUpdate = true

    if (Math.random() < 0.8) {
      const x = center + (Math.random() * 2 - 1) * 16
      spray.emit(x, groundHeight(x, front) + 1 + Math.random() * 6, front, (Math.random() - 0.5) * 6, 3 + Math.random() * 5, -20 - Math.random() * 10, 0.08 + Math.random() * 0.22, 0.9)
    }
  }
}
