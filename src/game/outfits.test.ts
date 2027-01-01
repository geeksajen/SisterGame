import { describe, expect, it } from 'vitest'
import { onDisplay, OUTFITS, unseen } from './outfits'

describe('更衣室的造型', () => {
  it('新造型看過或已經有了，就不再提醒', () => {
    expect(unseen({ owned: ['courier'], viewed: [] }).map((o) => o.id)).toContain('fox')
    expect(unseen({ owned: ['courier', 'fox'], viewed: [] }).map((o) => o.id)).not.toContain('fox')
    expect(unseen({ owned: ['courier'], viewed: ['fox'] }).map((o) => o.id)).not.toContain('fox')
  })
  it('站在後面的是另外兩套，還沒有的、貴的先', () => {
    expect(onDisplay(['courier'], 'courier').map((o) => o.id)).toEqual(['space', 'fox'])
    for (const o of OUTFITS) {
      const two = onDisplay(['courier', 'space'], o.id).map((g) => g.id)
      expect(new Set([...two, o.id]).size).toBe(3)
      if (o.id !== 'space') expect(two).not.toContain('space')
    }
    expect(onDisplay(OUTFITS.map((o) => o.id), 'courier')).toHaveLength(2)
    // 首頁的衣架掛三套
    expect(onDisplay(['courier'], 'courier', 3).map((o) => o.id)).toEqual(['space', 'fox', 'yeti'])
  })
})
