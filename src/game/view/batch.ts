import * as THREE from 'three'

/** 同一種形狀的所有東西，用一次繪製畫完。每一幀重新加入，再 flush()。 */
export class Batch {
  readonly mesh: THREE.InstancedMesh
  /** 每一個用第幾種配色；沒有配色的形狀不需要 */
  private readonly look: THREE.InstancedBufferAttribute | null
  private readonly limit: number
  private count = 0

  constructor(geometry: THREE.BufferGeometry, material: THREE.Material, limit: number, { shadow = true, looks = false } = {}) {
    this.limit = limit
    this.look = looks ? new THREE.InstancedBufferAttribute(new Float32Array(limit), 1).setUsage(THREE.DynamicDrawUsage) : null
    if (this.look) geometry.setAttribute('look', this.look)
    this.mesh = new THREE.InstancedMesh(geometry, material, limit)
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    this.mesh.frustumCulled = false
    this.mesh.castShadow = this.mesh.receiveShadow = shadow
  }
  add(matrix: THREE.Matrix4, look = 0) {
    if (this.count >= this.limit) return
    this.mesh.setMatrixAt(this.count, matrix)
    this.look?.setX(this.count, look)
    this.count++
  }
  flush() {
    this.mesh.count = this.count
    this.mesh.visible = this.count > 0
    this.mesh.instanceMatrix.needsUpdate = true
    if (this.look) this.look.needsUpdate = true
    this.count = 0
  }
}

/** 讓材質自己帶一點亮度，夜裡也看得到在哪裡。 */
export function addGlow(shader: THREE.WebGLProgramParametersWithUniforms, glow: { value: number }) {
  shader.uniforms.glow = glow
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform float glow;')
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * glow;')
}
/** 夜色越深，亮度補得越多。 */
export const glowAt = (night: number) => 0.06 + night * 0.3
