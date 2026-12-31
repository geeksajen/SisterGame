import { describe, expect, it } from 'vitest'
import { writeChallenge } from './challenge'
import { Keeper, NOBODY, VaultError, type AccountState, type Person, type Vault } from './keeper'
import { claim, cleared, exchange, merge } from './progress'
import { earn, parseSave, pay, type SaveData } from './save'

const TODAY = 9858
const save = (patch: Partial<SaveData> = {}): SaveData => ({ ...parseSave(null), ...patch })
const race = (time: number) => ({ time, missed: 0, splits: [1, time], marks: 'c' })
const ghost = (time: number) => writeChallenge({ name: '', outfit: 'courier', board: 'gs', stance: null, course: { event: 'naeba-gs' }, time, missed: 0, splits: [1, time], marks: 'c', route: { gap: time / 2, x: [0, 1, 2], z: [0, -5, -10], lift: [0, 0, 0] } })

describe('合併兩台裝置的進度', () => {
  it('成績留最快的，分段時間和它是同一趟；沒有的補上', () => {
    const a = save({ times: { x: 80, y: 50 }, traces: { x: [0, 1, 80], y: [0, 2, 50] }, races: { r: race(60) }, best: 5, farthest: 9 })
    const b = save({ times: { x: 70, z: 40 }, traces: { x: [0, 3, 70] }, races: { r: race(61), s: race(30) }, best: 8, farthest: 2 })
    for (const both of [merge(a, b, TODAY), merge(b, a, TODAY)]) {
      expect(both).toMatchObject({ times: { x: 70, y: 50, z: 40 }, traces: { x: [0, 3, 70], y: [0, 2, 50] }, races: { r: race(60), s: race(30) }, best: 8, farthest: 9 })
    }
  })
  it('兩台的造型都留著；金幣加在一起，合幾次都不會變多，花掉的也不會回來', () => {
    const phone = claim(parseSave('{"coins":500}'), 'me', 'phone'), pc = claim(parseSave('{"coins":100,"owned":["mint"]}'), 'me', 'pc')
    let both = merge(phone, pc, TODAY)
    expect(both.coins).toBe(600)
    expect(both.owned).toEqual(expect.arrayContaining(['courier', 'mint']))
    both = merge(merge(both, pc, TODAY), phone, TODAY)
    expect(both.coins).toBe(600)
    const spent = { ...both, ...pay(both, 450) }
    expect(merge(spent, both, TODAY).coins).toBe(150)
    expect(merge(both, spent, TODAY).coins).toBe(150)
  })
  it('影子留快的那個，太久以前的每日賽道不留', () => {
    const slow = ghost(2.4), fast = ghost(2)
    expect(merge(save({ ghosts: { r: slow } }), save({ ghosts: { r: fast, [`daily-${TODAY - 40}+gs`]: fast } }), TODAY).ghosts).toEqual({ r: fast })
    expect(merge(save({ ghosts: { r: fast } }), save({ ghosts: { r: slow } }), TODAY).ghosts).toEqual({ r: fast })
  })
  it('兩台找到的小發現都留著，先合哪邊都一樣', () => {
    const a = save({ finds: ['x', 'y'] }), b = save({ finds: ['y', 'a'] })
    for (const both of [merge(a, b, TODAY), merge(b, a, TODAY)]) expect(both.finds).toEqual(['a', 'x', 'y'])
  })
  it('兩台輪流滑每日賽道，連續天數接得起來', () => {
    const streak = (day: number, count: number) => save({ streak: { day, count } })
    expect(merge(streak(10, 5), streak(11, 1), TODAY).streak).toEqual({ day: 11, count: 6 })
    expect(merge(streak(11, 2), streak(8, 4), TODAY).streak).toEqual({ day: 11, count: 2 })
    expect(merge(streak(11, 2), streak(11, 7), TODAY).streak).toEqual({ day: 11, count: 7 })
    expect(merge(streak(11, 2), streak(0, 0), TODAY).streak).toEqual({ day: 11, count: 2 })
  })
  it('造型和雪板照後來換的；聲音和操作方式各台自己決定', () => {
    const old = save({ owned: ['courier', 'mint'], outfit: 'mint', board: 'sl', lookAt: 5, name: '小美', muted: true }), late = save({ lookAt: 9 })
    expect(merge(old, late, TODAY)).toMatchObject({ outfit: 'courier', board: 'gs', name: '小美', muted: true })
    expect(merge(late, old, TODAY)).toMatchObject({ outfit: 'courier', muted: false })
  })
  it('雲端有比較新的遊戲存的東西，看不懂也不會弄丟', () => {
    const raw = JSON.stringify({ owned: ['courier', 'future'], outfit: 'future', lookAt: 9, pets: 3 })
    const next = exchange(save({ lookAt: 5, best: 7 }), raw, TODAY)
    expect(JSON.parse(next.raw)).toMatchObject({ owned: ['courier', 'future'], outfit: 'future', pets: 3, best: 7 })
    expect(next.save.outfit).toBe('courier')
    expect(exchange(next.save, next.raw, TODAY).raw).toBe(next.raw)
  })
  it('雲端壞掉就用這台的；不存這台的設定和收到的挑戰', () => {
    const { raw } = exchange(save({ best: 7, challenge: 'abc', shelved: true, owner: 'me' }), '{oops', TODAY)
    expect(JSON.parse(raw).best).toBe(7)
    for (const key of ['challenge', 'shelved', 'owner', 'muted', 'purse', 'hand']) expect(JSON.parse(raw)).not.toHaveProperty(key)
  })
})

/** 記憶體裡的雲端 */
class Cloud implements Vault {
  static kept = new Map<string, string>()
  person: Person | null = null
  down = false
  during: (() => void) | null = null
  private readonly who: string
  constructor(who = 'winter') { this.who = who }
  async signIn() { return (this.person = { uid: this.who, email: `${this.who}@example.com` }) }
  async signOut() { this.person = null }
  async swap(change: (raw: string | null) => string) {
    if (this.down) throw new VaultError('offline')
    // Firebase 會先用空的試一次
    change(null)
    const next = change(Cloud.kept.get(this.who) ?? null)
    await Promise.resolve()
    this.during?.()
    Cloud.kept.set(this.who, next)
  }
  async erase() { Cloud.kept.delete(this.who); this.person = null }
}
function device(id: string, start: SaveData, cloud = new Cloud()) {
  const it = { save: start, state: NOBODY as AccountState, cloud, count: 0, keeper: null as unknown as Keeper }
  it.keeper = new Keeper({ save: () => it.save, adopt: (s) => { it.save = s }, tell: (s) => { it.state = s }, open: async () => cloud, today: () => TODAY, newId: () => `${id}${it.count++}` })
  return it
}
const login = async (d: ReturnType<typeof device>) => { await d.keeper.prepare(); await d.keeper.signIn() }

describe('帳號', () => {
  it('換新手機登入，進度都回來', async () => {
    Cloud.kept.clear()
    const old = device('a', parseSave('{"coins":50,"owned":["mint"],"outfit":"mint","times":{"x":80}}')), fresh = device('b', save())
    await login(old)
    expect(old.state).toEqual({ email: 'winter@example.com', busy: null, trouble: null, safe: true })
    await login(fresh)
    expect(fresh.save).toMatchObject({ coins: 50, outfit: 'mint', times: { x: 80 }, taught: true, owner: 'winter' })
  })
  it('登出後這台從頭開始；再登入金幣不會變多，登出期間賺的也算', async () => {
    Cloud.kept.clear()
    const d = device('a', parseSave('{"coins":50}'))
    await login(d)
    await d.keeper.signOut()
    expect(d.save).toMatchObject({ coins: 0, owner: '', purse: '' })
    d.save = { ...d.save, ...earn(d.save, 7) }
    await login(d)
    expect(d.save.coins).toBe(57)
  })
  it('進度存不上去就不登出，也不清掉', async () => {
    Cloud.kept.clear()
    const d = device('a', parseSave('{"coins":50}'))
    await login(d)
    d.cloud.down = true
    await d.keeper.signOut()
    expect(d.save.coins).toBe(50)
    expect(d.state).toMatchObject({ email: 'winter@example.com', busy: null, trouble: 'offline' })
  })
  it('等雲端的時候又賺到金幣，不會被蓋掉，而且記得還沒存', async () => {
    Cloud.kept.clear()
    const d = device('a', parseSave('{"coins":50}'))
    d.cloud.during = () => { d.save = { ...d.save, ...earn(d.save, 5) } }
    await login(d)
    expect(d.save.coins).toBe(55)
    expect(d.state.safe).toBe(false)
  })
  it('刪除帳號後雲端沒有了，這台的還在，可以重新登入', async () => {
    Cloud.kept.clear()
    const d = device('a', parseSave('{"coins":50}'))
    await login(d)
    await d.keeper.erase()
    expect(Cloud.kept.size).toBe(0)
    expect(d.save).toMatchObject({ coins: 50, owner: '' })
    await login(d)
    expect(d.save.coins).toBe(50)
  })
  it('登入過期後換另一個人登入，不會拿到前一個人的進度', async () => {
    Cloud.kept.clear()
    const d = device('b', { ...parseSave('{"coins":50}'), owner: 'winter', purse: 'a' }, new Cloud('summer'))
    await d.keeper.prepare()
    expect(d.state.trouble).toBe('expired')
    await d.keeper.signIn()
    expect(d.save).toMatchObject({ coins: 0, owner: 'summer' })
  })
  it('清掉進度時留下操作方式，也不會重新上教學', () => {
    expect(cleared(save({ muted: true, hand: 'right', best: 9 }))).toMatchObject({ muted: true, hand: 'right', best: 0, taught: true })
  })
})
