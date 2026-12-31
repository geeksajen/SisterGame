import { gzipSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { Resort } from '../resort'
import { readResort, RESORTS } from '.'
import { loosen, readPlain, tighten, tightResort } from './tight'

describe('打包網頁版時的高度寫法', () => {
  it.each(RESORTS)('$name解開來和雪場檔一模一樣，壓縮後比較小', async ({ id }) => {
    const data = await readResort(id), small = tightResort(data)
    for (const [a, b] of [[data, small], [data.far, small.far]]) {
      expect(b.tight).toBe(true)
      expect(Buffer.from(loosen(b.heights, b.cols).buffer).equals(Buffer.from(readPlain(a.heights).buffer))).toBe(true)
    }
    expect(gzipSync(JSON.stringify(small)).length).toBeLessThan(gzipSync(JSON.stringify(data)).length * 0.8)
  })
  it('遊戲讀得懂，山的高度不變', async () => {
    const data = await readResort('naeba'), a = new Resort(data), b = new Resort(tightResort(data))
    for (let i = 0; i < 500; i++) expect(b.heightAt((i % 25) * 30 - 360, i - 250)).toBe(a.heightAt((i % 25) * 30 - 360, i - 250))
  })
  it('高低差很大的格子也對', () => {
    const wild = Uint16Array.from({ length: 60 }, (_, i) => (i * 40503) & 0xffff), text = Buffer.from(wild.buffer).toString('base64')
    expect([...loosen(tighten(text, 7), 7)]).toEqual([...wild])
  })
})
