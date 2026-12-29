import * as THREE from 'three'

/** 出發前的畫面裡，沒有被按鈕和下面那排東西蓋住的地方（像素）。名牌靠上緣，人站在下緣；widest 是名牌最寬多少。 */
export interface Pit { top: number; bottom: number; left: number; right: number; widest: number }

/** 拱門名牌一半的寬和高（公尺），橫樑比它再低一點 */
const SIGN = { half: 2.3, above: 1.05, below: 1.05 }

const spot = new THREE.Vector3()

/** 還沒量好按鈕以前先用這個 */
export const roughPit = (): Pit => ({ top: 0, bottom: innerHeight * 0.6, left: 0, right: innerWidth, widest: innerWidth * 0.7 })

/** 畫面要放大幾倍、左上角從哪裡開始，名牌（sign 是正中央）和站在 feet 的人才會剛好放進 pit。arch 是拱門到第幾個像素。 */
export function fitPit(view: THREE.PerspectiveCamera, sign: THREE.Vector3, feet: { x: number; y: number; z: number }, { top, bottom, left, right, widest }: Pit) {
  view.updateMatrixWorld()
  const pixel = innerHeight / 2 / Math.tan(THREE.MathUtils.degToRad(view.fov / 2))
  /** 沒有放大時，離畫面正中央多少像素 */
  const seen = (x: number, y: number, z: number) => {
    spot.set(x, y, z).applyMatrix4(view.matrixWorldInverse)
    return { x: (spot.x / -spot.z) * pixel, y: (spot.y / spot.z) * pixel, size: pixel / -spot.z }
  }
  const lintel = seen(sign.x, sign.y + SIGN.above, sign.z), ground = seen(feet.x, feet.y - 0.35, feet.z)
  const scale = Math.min((bottom - top) / Math.max(1, ground.y - lintel.y), widest / (SIGN.half * 2 * lintel.size))
  return {
    scale, x: (scale * innerWidth) / 2 + scale * lintel.x - (left + right) / 2, y: (scale * innerHeight) / 2 + scale * lintel.y - top,
    arch: top + scale * (seen(sign.x, sign.y - SIGN.below, sign.z).y - lintel.y),
  }
}
