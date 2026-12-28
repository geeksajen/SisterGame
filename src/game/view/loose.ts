import * as THREE from 'three'
import type { Ground } from './effects'

/** 飛出去的東西落得多快，以及在雪上滑多久才停 */
const FALL = 18
const RUB = 3
/** 落地後離雪面多高 */
const LYING = 0.1
const UP = new THREE.Vector3(0, 1, 0)

interface Bit { o: THREE.Object3D; v: THREE.Vector3; axis: THREE.Vector3; rate: number; flat: THREE.Quaternion; down: boolean }

/** 摔倒時飛出去的雪板和雪杖：在空中翻滾，掉到雪上滑一小段就躺平。只是畫面，不影響規則。 */
export class Loose {
  private bits: Bit[] = []

  /** 往 way 的方向甩出去；speed 是摔的人滑多快。東西沒有轉的時候要是躺平的樣子。 */
  fling(o: THREE.Object3D, way: number, speed: number) {
    const aside = (Math.random() < 0.5 ? -1 : 1) * (1 + Math.random() * 2.5), along = speed * (0.55 + Math.random() * 0.6)
    this.bits.push({
      o, down: false, rate: 6 + Math.random() * 8,
      v: new THREE.Vector3(Math.sin(way) * along + Math.cos(way) * aside, 2.5 + Math.random() * 2 + speed * 0.2, -Math.cos(way) * along + Math.sin(way) * aside),
      axis: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(),
      flat: new THREE.Quaternion().setFromAxisAngle(UP, Math.random() * Math.PI * 2),
    })
  }

  /** 躺在 x、z 的雪面上：順著坡度，轉到哪邊隨便。 */
  private rest(o: THREE.Object3D, flat: THREE.Quaternion, ground: Ground) {
    const { x, z } = o.position, slope = new THREE.Vector3(ground(x - 0.6, z) - ground(x + 0.6, z), 1.2, ground(x, z - 0.6) - ground(x, z + 0.6)).normalize()
    flat.premultiply(new THREE.Quaternion().setFromUnitVectors(UP, slope))
  }

  step(dt: number, ground: Ground) {
    for (const b of this.bits) {
      const { o, v } = b
      if (!b.down) {
        v.y -= FALL * dt
        o.rotateOnWorldAxis(b.axis, b.rate * dt)
      } else {
        v.multiplyScalar(Math.exp(-RUB * dt))
        o.quaternion.slerp(b.flat, 1 - Math.exp(-14 * dt))
      }
      o.position.addScaledVector(v, dt)
      const floor = ground(o.position.x, o.position.z) + LYING
      if (b.down || o.position.y < floor) {
        o.position.y = floor
        if (!b.down) this.rest(o, b.flat, ground)
        b.down = true
        v.y = 0
      }
    }
  }

  each(draw: (o: THREE.Object3D) => void) { for (const { o } of this.bits) draw(o) }
  /** 全部收回來。形狀和材質是借用的，只要從場景拿掉。 */
  clear() {
    for (const { o } of this.bits) o.removeFromParent()
    this.bits = []
  }
}
