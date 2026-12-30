import { describe, expect, it } from 'vitest'
import { SOMEONE } from './challenge'
import { RESORTS } from './resorts'
import { loadResort } from './resorts/local'
import { findInvite, markOfRun, RUN_LINK, runOf, writeInvite, type RunInvite } from './run-link'

const invite: RunInvite = { name: '小美', resort: 'rusutsu', run: 12345 }

describe('分享雪道的連結', () => {
  it('寫進網址再讀出來是同一條，而且很短；前後有別的字也沒關係', () => {
    const code = RUN_LINK + writeInvite(invite)
    expect(code.length).toBeLessThan(30)
    for (const text of [code, `來滑！\nhttps://example.com/snow/${code}\n等你`, `x${code.replace('#', '%23').replace('=', '%3D')}`]) expect(findInvite(text)).toEqual(invite)
    // 已經傳出去的連結都是這個寫法，要一直讀得出來
    expect(code).toBe('#r=B8vowORuWwj-e-jgELa')
  })

  it('沒有留名字的人叫朋友；名字太長會切短', () => {
    expect(findInvite(RUN_LINK + writeInvite({ ...invite, name: '' }))).toEqual({ ...invite, name: SOMEONE })
    expect(findInvite(RUN_LINK + writeInvite({ ...invite, name: '很'.repeat(30) }))).toEqual({ ...invite, name: '很'.repeat(12) })
  })

  it('缺了、被改過或亂寫的會說讀不出來，沒有的是 null', () => {
    const code = RUN_LINK + writeInvite(invite)
    for (const bad of ['#r=', '#r=abc', code.slice(0, -5), code.replace(/.(.{6})$/, (c, rest: string) => (c[0] === 'B' ? 'C' : 'B') + rest)]) expect(findInvite(bad)).toBe('lost')
    for (const none of ['', '#duel', '#c=abc', '#d=ABCDEFGHIJ', '一起滑雪吧']) expect(findInvite(none)).toBeNull()
  })

  it('貓魔的樹林區也能分享', () => {
    const place = loadResort('nekoma'), [grove] = place.groves
    expect(runOf({ name: '', resort: 'nekoma', run: markOfRun(grove) }, place)).toBe(grove)
    expect(place.starts.filter((s) => place.sharedFrom(s).includes(grove)).map((s) => s.name)).toEqual(['霧冰纜椅'])
    expect(place.entryTo(grove)).toMatchObject({ midway: true, start: { name: '霧冰纜椅' } })
  })

  it('每座雪場的每一條都找得回來，聯絡道不能分享', () => {
    for (const { id } of RESORTS) {
      const place = loadResort(id), runs = place.trails.filter((r) => place.shareable(r))
      expect(runs.length).toBeGreaterThan(15)
      for (const run of runs) expect(runOf({ name: '', resort: id, run: markOfRun(run) }, place)!.name).toBe(run.name)
      expect(place.runs.filter((r) => r.name.startsWith('往')).some((r) => place.shareable(r))).toBe(false)
      expect(runOf({ name: '', resort: id, run: markOfRun({ ja: '沒有這條' }) }, place)).toBeNull()
    }
    expect(runOf(invite, loadResort('naeba'))).toBeNull()
  })

  it('雪道改了日文名稱，以前的連結還是能用', () => {
    const old = { name: '', resort: 'nekoma' as const, run: markOfRun({ ja: 'ピーク3尾根' }) }
    expect(runOf(old, loadResort('nekoma'))!.name).toBe('山頂 2')
  })
})
