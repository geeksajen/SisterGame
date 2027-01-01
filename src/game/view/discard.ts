import * as THREE from 'three'
import type { Materials } from './atmosphere'

/** 把整組物件從場景拿掉，並釋放顯示卡上的資源；全場景共用的材質留著。 */
export function discard(root: THREE.Object3D, shared: Materials) {
  const keep = new Set<THREE.Material>(Object.values(shared))
  root.removeFromParent()
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh || o instanceof THREE.Points)) return
    o.geometry.dispose()
    if (o instanceof THREE.InstancedMesh) o.dispose()
    for (const m of [o.material].flat() as THREE.Material[]) {
      if (keep.has(m)) continue
      if (m instanceof THREE.MeshBasicMaterial || m instanceof THREE.MeshStandardMaterial || m instanceof THREE.PointsMaterial) m.map?.dispose()
      if (m instanceof THREE.MeshStandardMaterial) m.emissiveMap?.dispose()
      m.dispose()
    }
  })
}
