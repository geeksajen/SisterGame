import type { BufferGeometry } from 'three'
import { describe, expect, it } from 'vitest'
import { FROST_KINDS, frostTree } from './frost'
import { PINE_KINDS, pineTree } from './pine'

/** 山上有好幾萬棵樹，多畫一點手機就會慢 */
const faces = (g: BufferGeometry) => g.attributes.position.count / 3
const kinds = (n: number) => Array.from({ length: n }, (_, kind) => kind)

describe('樹畫得多細', () => {
  it('松樹愈遠愈簡單，遠處只有幾片', () => {
    const size = (kind: number, detail: 'near' | 'mid' | 'far') => faces(pineTree(kind, detail).leaves) + faces(pineTree(kind, detail).snow)
    for (const kind of kinds(PINE_KINDS)) expect(size(kind, 'near')).toBeLessThanOrEqual(180)
    expect(size(1, 'mid')).toBeLessThanOrEqual(20)
    expect(size(1, 'far')).toBeLessThanOrEqual(10)
  })

  it('霧冰樹愈遠愈簡單', () => {
    for (const [detail, most] of [['fine', 920], ['mid', 160], ['far', 32]] as const) {
      for (const kind of kinds(FROST_KINDS[detail])) expect(faces(frostTree(kind, detail)), detail).toBeLessThanOrEqual(most)
    }
  })

  it('同一種長相每次都一樣', () => {
    expect([...pineTree(0, 'near').snow.attributes.position.array]).toEqual([...pineTree(0, 'near').snow.attributes.position.array])
  })
})
