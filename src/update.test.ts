import { describe, expect, it } from 'vitest'
import { Updater, versionIn, versionLabel } from './update'

const OLD = '2026-12-28T01:00:00.000Z', NEW = '2026-12-28T02:00:00.000Z'
const page = (version: string) => `<head><meta name="version" content="${version}"></head>`

function setup(online: string | null = NEW) {
  const world = { online, idle: true, now: 1e12, reloads: 0, asked: 0, memory: null as string | null, full: false }
  const open = () => new Updater(OLD, {
    fetchPage: async () => {
      world.asked++
      if (!world.online) throw new Error('斷線')
      return page(world.online)
    },
    reload: () => { world.reloads++ },
    now: () => world.now,
    recall: () => world.memory,
    remember: (text) => {
      if (world.full) throw new Error('不能存')
      world.memory = text
    },
  }, () => world.idle)
  return { world, open }
}

describe('網頁版自動更新', () => {
  it('讀得出 index.html 裡的版本，沒寫就是 null', () => {
    expect(versionIn(page(OLD))).toBe(OLD)
    expect(versionIn('<head></head>')).toBeNull()
  })

  it('版本顯示成當地的時間', () => {
    expect(versionLabel(new Date(2026, 0, 5, 9, 5).toISOString())).toBe('1/5 09:05')
  })

  it('在首頁發現新版就重新載入，而且只載入一次', async () => {
    const { world, open } = setup(), updater = open()
    await updater.check()
    updater.apply()
    expect(world.reloads).toBe(1)
    expect(updater.latest).toBe(false)
  })

  it('滑到一半不打斷，回到首頁才更新', async () => {
    const { world, open } = setup(), updater = open()
    world.idle = false
    await updater.check()
    updater.apply()
    expect(world.reloads).toBe(0)
    world.idle = true
    updater.apply()
    expect(world.reloads).toBe(1)
  })

  it('已經是最新版就不重新載入', async () => {
    const { world, open } = setup(OLD), updater = open()
    let told = 0
    updater.subscribe(() => { told++ })
    await updater.check()
    expect(updater.latest).toBe(true)
    expect(told).toBe(1)
    expect(world.reloads).toBe(0)
  })

  it('重新載入後還是舊版，不會一直重新載入，過一陣子才再試', async () => {
    const { world, open } = setup()
    await open().check()
    await open().check()
    expect(world.reloads).toBe(1)
    world.now += 11 * 60_000
    await open().check()
    expect(world.reloads).toBe(2)
  })

  it('記不住上次更新過時，不自動重新載入', async () => {
    const { world, open } = setup()
    world.full = true
    await open().check()
    expect(world.reloads).toBe(0)
  })

  it('剛檢查過不重複問；沒問到就可以馬上再問', async () => {
    const { world, open } = setup(OLD), updater = open()
    await updater.check()
    await updater.check()
    expect(world.asked).toBe(1)
    world.now += 31_000
    world.online = null
    expect(await updater.check()).toBe(false)
    world.online = NEW
    expect(await updater.check()).toBe(true)
    expect(world.reloads).toBe(1)
  })
})
