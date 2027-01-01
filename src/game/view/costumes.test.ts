import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { findOutfit, OUTFITS } from '../outfits'
import { SkierView, type Pose } from './skier'

const POSE: Pose = { position: new THREE.Vector3(), yaw: 0, pitch: 0, lean: 0, crouch: 0, air: 0, spin: 0, flip: 0, tumble: 0, speed: 5, visible: true }
/** 現在看得到幾塊 */
function seen(view: SkierView, pose: Partial<Pose> = {}) {
  view.update({ ...POSE, ...pose }, 1, 1 / 30, 0)
  let n = 0
  view.root.traverseVisible((o) => { if (o instanceof THREE.Mesh) n++ })
  return n
}

describe('整套的造型', () => {
  const walk = { stride: 0, pace: 0 }
  for (const { id } of OUTFITS.filter((o) => o.set)) it(`${id} 脫掉以後和沒穿過一樣，泡湯時整套收起來`, () => {
    const view = new SkierView(), courier = findOutfit('courier')
    view.wear(courier)
    const plain = [seen(view), seen(view, { walk })]
    view.bathe()
    const bath = seen(view, { walk })
    view.wear(findOutfit(id))
    expect(seen(view)).toBeGreaterThan(plain[0])
    view.bathe()
    expect(seen(view, { walk })).toBe(bath)
    view.wear(courier)
    expect([seen(view), seen(view, { walk })]).toEqual(plain)
  })
  it('背大紙箱時，背後的東西會讓開', () => {
    const view = new SkierView()
    for (const id of ['yeti', 'space']) {
      view.wear(findOutfit(id))
      const rest = { lie: true, ease: 1, asleep: false }
      view.delivering = false
      const without = seen(view, { rest })
      expect(seen(view)).toBeGreaterThan(without)
      view.delivering = true
      // 背後的收起來了，只多了紙箱的四塊
      expect(seen(view)).toBe(without + 4)
    }
  })
})
