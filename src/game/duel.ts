import { BOARDS, sportOf, type BoardId } from './carve'
import { cleanName, SOMEONE } from './challenge'
import { EDITION } from './daily'
import { findEvent, type RaceEvent } from './gates'
import { Live, type Spot } from './live'
import { findOutfit } from './outfits'
import type { Stance } from './skater'

/**
 * 雙人即時對戰：兩支手機各自滑、各自計時，經過一個房間告訴對方自己在哪裡、過每一門花幾秒。
 * 這裡是房間的規則，不知道資料怎麼傳；怎麼傳在 Wire，由 src/line.ts 接上 Firebase。
 * 房間裡的東西是對方寫的，readRoom 每一項都要檢查。
 */

/** 房間的寫法或比賽的規則改了就加一，兩邊版本不同時才不會比錯。 */
const VERSION = 1
/** 網址裡放房間代號的地方 */
export const ROOM_LINK = '#d='
const CODE_LENGTH = 10
/** 房間最多留多久（毫秒） */
const LASTS = 864e5
/** 兩人都準備好以後，隔幾毫秒正式出發；要留時間讓兩邊都收到，再倒數三拍 */
const LEAD = 5000
/** 多久傳一次位置（秒） */
const BEAT = 0.2
/** 離開或斷線超過幾秒就算棄權 */
export const AWAY = 10
/** 房主離開後，房間留幾秒等他回來；兩個人都到過就只留 AWAY 秒 */
export const HOLD = 120
/** 兩幀隔這麼久，代表畫面剛才停住了，不能怪對方沒有消息 */
const HICCUP = 1

/** 和房間之間的線路。路徑都從房間底下算起，空字串是整個房間。 */
export interface Wire {
  /** 自己的代號 */
  readonly me: string
  readonly online: boolean
  /** 兩邊共用的時間（毫秒） */
  now(): number
  read(code: string): Promise<unknown>
  /** 一次改好幾個地方，null 是清掉；不准改就會失敗。 */
  write(code: string, values: Record<string, unknown>): Promise<void>
  watch(code: string, tell: (room: unknown) => void, lost: () => void): () => void
  /** 記在這台裝置上的字：自己最後開的房間 */
  memo: string
  /** 也記在這台裝置上：在現在這個房間贏了幾場，重新載入才不會歸零 */
  tally: string
  /** 斷線時請伺服器在 path 記下時間；連回來由 Duel 看過時間再清掉。 */
  attend(code: string, path: string): () => void
}

/** offline 連不上，gone 房間不在了，full 已經有兩個人，version 兩邊的遊戲版本不同 */
export type DuelTrouble = 'offline' | 'gone' | 'full' | 'version'
export class DuelError extends Error {
  readonly trouble: DuelTrouble
  constructor(trouble: DuelTrouble) {
    super(trouble)
    this.trouble = trouble
  }
}

/** 一位玩家的樣子。 */
export interface Gear { name: string; outfit: string; board: BoardId; stance: Stance | null }
/** ready 是準備好要滑第幾場；gone 是什麼時候斷線的（毫秒），0 是還連著。 */
export interface Player extends Gear { ready: number; gone: number }
export interface End { time: number; missed: number; splits: number[]; marks: string }
interface Run { heat: number; spot: Spot | null; splits: number[]; end: End | null }
/** 一場比賽：第幾場、什麼時候出發、誰棄權了。 */
interface Heat { n: number; at: number; out: string | null }
export interface Room { event: RaceEvent; host: string; guest: string | null; players: Map<string, Player>; heat: Heat | null; runs: Map<string, Run> }

type Raw = Record<string, unknown>
const isRaw = (v: unknown): v is Raw => !!v && typeof v === 'object'
const raw = (v: unknown): Raw => (isRaw(v) ? v : {})
const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const count = (v: unknown) => (isNumber(v) && Number.isInteger(v) && v >= 0 ? v : 0)
const text = (v: unknown) => (typeof v === 'string' ? v : '')
const hundredths = (t: number) => Math.round(t * 100)

/** 過每一門的時間要愈來愈大，不然從那裡開始都不要。 */
function readSplits(v: unknown) {
  const list = Array.isArray(v) ? v : Object.values(raw(v)), bad = list.findIndex((t, i) => !isNumber(t) || t <= (i ? list[i - 1] : 0))
  return (bad < 0 ? list : list.slice(0, bad)).slice(0, 128).map((t: number) => t / 100)
}
function readPlayer(v: unknown): Player | null {
  const { name, outfit, board, stance, ready, gone } = raw(v), id = BOARDS.find((b) => b.id === board)?.id
  if (!id) return null
  const feet = stance === 'goofy' ? 'goofy' : 'regular'
  return { name: cleanName(text(name)) || SOMEONE, outfit: findOutfit(text(outfit)).id, board: id, stance: sportOf(id) === 'board' ? feet : null, ready: count(ready), gone: count(gone) }
}
function readRun(v: unknown): Run {
  const { heat, spot, splits, end } = raw(v), at = raw(spot), last = raw(end), done = readSplits(last.splits)
  return {
    heat: count(heat), splits: readSplits(splits),
    spot: [at.t, at.x, at.z, at.lift].every(isNumber) ? at as unknown as Spot : null,
    end: done.length ? { time: done.at(-1)!, missed: count(last.missed), splits: done, marks: text(last.marks).replace(/[^csm]/g, '').slice(0, 128) } : null,
  }
}
/** 讀出房間；不能用的話說明原因。now 是現在的時間，太舊的房間不算。 */
export function readRoom(v: unknown, now: number): Room | DuelTrouble {
  if (!isRaw(v) || !isRaw(v.info)) return 'gone'
  const { info } = v, event = findEvent(text(info.event)), host = text(info.host)
  if (info.version !== VERSION || info.edition !== EDITION || !event) return 'version'
  if (!host || !isNumber(info.made) || now - info.made > LASTS) return 'gone'
  const players = new Map<string, Player>(), runs = new Map<string, Run>(), heat = raw(v.heat), n = count(heat.n)
  const guest = text(v.guest) || null
  for (const id of [host, guest]) {
    const player = id && readPlayer(raw(v.players)[id])
    if (id && player) players.set(id, player)
    if (id && isRaw(v.runs) && v.runs[id]) runs.set(id, readRun(v.runs[id]))
  }
  return { event, host, guest, players, runs, heat: n && isNumber(heat.at) ? { n, at: heat.at, out: text(heat.out) || null } : null }
}

/** 從網址或貼上的訊息裡找房間代號。 */
export function findRoom(message: string) {
  return new RegExp(`(?:#|%23)d(?:=|%3D)([\\w-]{${CODE_LENGTH}})(?![\\w-])`, 'i').exec(message)?.[1] ?? null
}
/** 隨機的房間代號，猜不到，所以只有拿到連結的人進得來。 */
function newCode() {
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
  return Array.from(crypto.getRandomValues(new Uint8Array(CODE_LENGTH)), (b) => letters[b % 64]).join('')
}

const gearOf = ({ name, outfit, board, stance }: Gear) => ({ name: cleanName(name), outfit, board, stance })

/** 房間還等房主幾秒；房主在的話是 null。met 是兩個人都到過房間了。 */
function timeLeft({ host, players }: Room, met: boolean, now: number) {
  const gone = players.get(host)?.gone
  return gone ? (met ? AWAY : HOLD) - (now - gone) / 1000 : null
}
/** 自己開的房間記成代號，兩個人都到過就加上這個記號 */
const MET = '+'

/** 先看看房間裡是誰、比哪條賽道，還沒有進去。房主離開太久的房間就算關了，因為沒有伺服器會準時來刪。 */
export async function peek(wire: Wire, code: string): Promise<Room> {
  const room = readRoom(await wire.read(code), wire.now())
  if (typeof room === 'string') throw new DuelError(room)
  const met = room.host === wire.me ? wire.memo === code + MET : !!room.guest && !!room.heat
  if ((timeLeft(room, met, wire.now()) ?? 1) <= 0) {
    if (room.host === wire.me) await wire.write(code, { '': null }).catch(() => {})
    throw new DuelError('gone')
  }
  if (room.host !== wire.me && room.guest && room.guest !== wire.me) throw new DuelError('full')
  return room
}
/** 開一個房間。 */
export async function openRoom(wire: Wire, event: RaceEvent, gear: Gear) {
  const code = newCode(), old = wire.memo.slice(0, CODE_LENGTH)
  const info = { version: VERSION, edition: EDITION, event: event.id, host: wire.me, made: Math.round(wire.now()) }
  await wire.write(code, { info, [`players/${wire.me}`]: { ...gearOf(gear), ready: 0 } })
  // 上次的房間可能還留著；早就不在的話會失敗，沒關係
  if (old) wire.write(old, { '': null }).catch(() => {})
  wire.memo = code
  return new Duel(wire, code, await peek(wire, code))
}
/** 進朋友的房間；重新整理網頁，或再點一次自己傳的連結，回到自己的房間也是。 */
export async function enterRoom(wire: Wire, code: string, gear: Gear) {
  const { host } = await peek(wire, code), mine = { [`players/${wire.me}`]: { ...gearOf(gear), ready: 0 } }
  try {
    await wire.write(code, host === wire.me ? mine : { guest: wire.me, ...mine })
  } catch {
    // 剛好有別人先進去，或房間剛好關掉
    await peek(wire, code)
    throw new DuelError('offline')
  }
  return new Duel(wire, code, await peek(wire, code))
}

/** 規則裡需要知道的自己這一趟。 */
export interface Runner { x: number; z: number; speed: number; lift: number; splits: readonly number[]; marks: string; missed: number; finished: boolean }

/** 在這個房間裡各贏幾場。friend 是和誰比的，換了人就重新算；n 是最後算進來的那一場，won 是那一場誰贏（代號，平手是空字串）。 */
interface Tally { friend: string; mine: number; theirs: number; n: number; won: string | null }
/** 記成一串字：房間、對方、前面各贏幾場、第幾場和誰贏。 */
const writeTally = (code: string, { friend, mine, theirs, n, won }: Tally) => JSON.stringify([code, friend, mine, theirs, n, won])
function readTally(text: string, code: string): Tally {
  try {
    const [room, friend, mine, theirs, n, won] = JSON.parse(text)
    if (room === code && typeof friend === 'string') return { friend, mine: count(mine), theirs: count(theirs), n: count(n), won: typeof won === 'string' ? won : null }
  } catch { /* 沒有記過 */ }
  return { friend: '', mine: 0, theirs: 0, n: 0, won: null }
}
/** 房間裡最後一場誰贏（代號，平手是空字串）；還沒比完是 null。兩個人都滑完就只看時間，中間斷線過也算數。 */
function winnerOf({ heat, host, guest, runs }: Room) {
  if (!heat || !guest) return null
  const [a, b] = [host, guest].map((id) => { const run = runs.get(id); return run?.heat === heat.n ? run.end : null })
  if (a && b) return a.time === b.time ? '' : a.time < b.time ? host : guest
  return heat.out === host ? guest : heat.out === guest ? host : null
}

/** 正在比的這一場。 */
interface Match { n: number; id: string; friend: Player; live: Live; out: string | null; theirs: Run | null; mine: End | null }

/** 給介面看的房間。 */
export interface DuelState {
  code: string
  hosting: boolean
  /** 房間關掉了，或網路上找不到了 */
  closed: boolean
  online: boolean
  ready: boolean
  /** 房主不在：還等他幾秒，數完房間就關掉；沒有在等是 null */
  holding: number | null
  /** 房間裡的朋友；還沒來是 null */
  friend: (Gear & { ready: boolean; gone: boolean }) | null
  /** 在這個房間裡，兩個人各贏幾場 */
  score: { mine: number; theirs: number }
  /** 正在比或剛比完的那一場 */
  match: {
    /** 第幾場 */
    n: number
    friend: Player
    /** 對方過了幾門 */
    passed: number
    /** 誰棄權了 */
    out: 'me' | 'friend' | null
    mine: End | null
    theirs: End | null
    /** 可以看輸贏了 */
    settled: boolean
  } | null
}

/** 自己在一個房間裡：告訴對方自己的狀況，也收對方的。每一幀呼叫 tick。 */
export class Duel {
  readonly code: string
  readonly event: RaceEvent
  closed = false
  private readonly wire: Wire
  private room: Room
  private readonly stops: (() => void)[] = []
  private match: Match | null = null
  /** 滑過或錯過的最後一場 */
  private last: number
  /** 房主已經叫了第幾場 */
  private called = 0
  /** 兩個人同時在房間裡過；正在確認房主是不是真的沒回來 */
  private met: boolean
  private checking = false
  /** 對方幾秒沒有消息；自己斷線幾秒 */
  private silent = 0
  private cut = 0
  /** 這一場出發後幾秒，以及上次傳位置的時間 */
  private clock = 0
  private sent = 0
  private passed = 0
  private tally: Tally

  constructor(wire: Wire, code: string, room: Room) {
    this.wire = wire
    this.code = code
    this.room = room
    this.event = room.event
    this.last = room.heat?.n ?? 0
    this.met = !!room.guest && !!room.heat
    this.tally = readTally(wire.tally, code)
    this.count()
    this.stops.push(
      wire.watch(code, this.hear, () => { this.closed = true }),
      wire.attend(code, `players/${wire.me}/gone`),
    )
  }

  private get hosting() { return this.room.host === this.wire.me }
  private get friendId() { return this.hosting ? this.room.guest : this.room.host }
  private get friend() { return (this.friendId && this.room.players.get(this.friendId)) || null }
  private get self() { return this.room.players.get(this.wire.me) ?? null }
  get now() { return this.wire.now() }

  /** 傳出去；房間剛關掉時會失敗，等 hear 知道就好。 */
  private send(values: Record<string, unknown>) { if (!this.closed) this.wire.write(this.code, values).catch(() => {}) }

  private hear = (v: unknown) => {
    if (this.closed) return
    const room = readRoom(v, 0), { match, wire: { me, online } } = this
    if (typeof room === 'string') {
      this.closed = true
      return
    }
    this.room = room
    this.count()
    // 斷線以後連回來了，或伺服器現在才發現之前斷過線；房主離開太久，房間就不留了
    if (online && this.self?.gone) {
      if (this.hosting && (timeLeft(room, this.met, this.now) ?? 1) <= 0) {
        this.giveUp()
        this.leave()
        return
      }
      this.send({ [`players/${me}/gone`]: null })
    }
    this.met = !!room.guest && (this.met || (!!this.friend && !this.friend.gone))
    if (this.hosting) this.note()
    if (!match) return
    if (room.heat?.n === match.n) match.out ??= room.heat.out
    const run = room.runs.get(match.id)
    if (run?.heat !== match.n) return
    if (run.spot && run.spot.t !== match.theirs?.spot?.t) {
      match.live.add(run.spot)
      this.silent = 0
    }
    match.theirs = run
  }

  /** 把最後一場的輸贏記下來。同一場可能先算棄權，後來又收到成績，所以先留著，下一場才加進去。 */
  private count() {
    const { room, friendId, tally, wire } = this, won = winnerOf(room), n = room.heat?.n ?? 0
    if (!friendId || won === null) return
    const base = friendId !== tally.friend ? { mine: 0, theirs: 0 } : n > tally.n ? this.score : tally
    this.tally = { friend: friendId, mine: base.mine, theirs: base.theirs, n, won }
    const text = writeTally(this.code, this.tally)
    if (wire.tally !== text) wire.tally = text
  }
  private get score() {
    const { tally: { mine, theirs, won, friend }, wire: { me } } = this
    return { mine: mine + (won === me ? 1 : 0), theirs: theirs + (won && won === friend ? 1 : 0) }
  }

  /** 房主記住兩個人到過了沒，關掉再回來時才知道能等多久。 */
  private note() {
    const memo = this.code + (this.met ? MET : '')
    if (this.wire.memo !== memo) this.wire.memo = memo
  }
  /** 等房主的時間數完了。自己也可能剛連回來，所以先問清楚他是不是真的還沒回來。 */
  private async expire() {
    this.checking = true
    const room = await this.wire.read(this.code).then((v) => readRoom(v, 0), () => null)
    this.checking = false
    if (!this.closed && room && typeof room === 'object' && (timeLeft(room, this.met, this.now) ?? 1) <= 0) this.leave()
  }

  /** 換了名字、造型或雪板；換了就要重新按準備好。 */
  dress(gear: Gear) {
    const next = gearOf(gear), { self } = this
    if (!self || (['outfit', 'board', 'stance'] as const).every((key) => self[key] === next[key]) && self.name === (next.name || SOMEONE)) return
    this.send({ [`players/${this.wire.me}`]: { ...next, ready: 0 } })
  }
  setReady(ready: boolean) { this.send({ [`players/${this.wire.me}/ready`]: ready ? this.last + 1 : 0 }) }

  /** 兩個人都準備好、該站上起點了：回傳什麼時候出發（毫秒，共用的時間）。 */
  get call() {
    const { heat } = this.room
    return !this.closed && heat && heat.n > this.last ? heat.at : null
  }
  /** 站上起點，開始新的一場。 */
  begin(start: { x: number; z: number; heading: number }) {
    const { room: { heat }, friendId, friend } = this
    this.last = heat!.n
    this.clock = this.sent = this.passed = this.silent = this.cut = 0
    if (!friend) return null
    this.match = { n: heat!.n, id: friendId!, friend, live: new Live(start), out: heat!.out, theirs: null, mine: null }
    this.send({ [`runs/${this.wire.me}`]: { heat: heat!.n }, [`players/${this.wire.me}/ready`]: 0 })
    return { ...this.match.friend, live: this.match.live }
  }

  /** 每一幀呼叫一次；dt 是真的過了幾秒，畫面停住時會很大。 */
  tick(dt: number) {
    const { match, wire, room: { heat }, self, friend } = this
    if (this.closed) return
    if (!this.hosting && !this.checking && (timeLeft(this.room, this.met, this.now) ?? 1) <= 0) void this.expire()
    const next = this.last + 1
    if (this.hosting && this.called < next && self?.ready === next && friend?.ready === next && !friend.gone && (heat?.n ?? 0) < next) {
      this.called = next
      wire.write(this.code, { heat: { n: next, at: Math.round(wire.now()) + LEAD } }).catch(() => { this.called = 0 })
    }
    if (!match || match.out || this.settled) return
    this.cut = wire.online ? 0 : this.cut + dt
    if (!match.mine && (dt > AWAY || this.cut > AWAY)) this.giveUp()
    this.silent = dt > HICCUP || !wire.online ? 0 : this.silent + dt
    if (this.silent > AWAY && !match.theirs?.end) this.send({ 'heat/out': match.id })
  }
  /** 出發以後每一幀呼叫一次，把自己的狀況傳過去；停下來就不用再傳位置。 */
  report(dt: number, run: Runner) {
    const { match, wire } = this
    if (!match) return
    this.clock += dt
    const path = `runs/${wire.me}`, values: Record<string, unknown> = {}
    // 斷線時不傳位置，不然連回來會一口氣送出一大串舊的
    if (wire.online && this.clock >= this.sent + BEAT && !(match.mine && run.speed <= 0)) {
      this.sent = this.clock
      const round = (v: number) => Math.round(v * 100) / 100
      values[`${path}/spot`] = { t: round(this.clock), x: round(run.x), z: round(run.z), lift: round(Math.max(0, run.lift)) }
    }
    if (run.splits.length > this.passed) {
      this.passed = run.splits.length
      values[`${path}/splits`] = run.splits.map(hundredths)
    }
    if (run.finished && !match.mine) {
      const { missed, marks } = run, splits = run.splits.map(hundredths)
      match.mine = { time: splits.at(-1)! / 100, missed, marks, splits: splits.map((t) => t / 100) }
      values[`${path}/end`] = { missed, marks, splits }
    }
    if (Object.keys(values).length) this.send(values)
  }
  /** 棄權。 */
  giveUp() {
    if (!this.match || this.match.mine) return
    this.match.out ??= this.wire.me
    this.send({ 'heat/out': this.wire.me })
  }

  /** 第幾場 */
  get heat() { return this.last }
  /** 對方過每一門的時間。 */
  get theirSplits(): readonly number[] { return this.match?.theirs?.splits ?? [] }
  private get out() {
    const { match } = this
    if (!match || (match.mine && match.theirs?.end)) return null
    if (match.out) return match.out === this.wire.me ? 'me' : 'friend'
    return !match.theirs?.end && (this.closed || this.friendId !== match.id) ? 'friend' : null
  }
  private get settled() {
    const { match } = this
    return !!match && (this.out !== null || (!!match.mine && !!match.theirs?.end))
  }

  snapshot(): DuelState {
    const { match, friend, self } = this, next = this.last + 1, left = this.hosting ? null : timeLeft(this.room, this.met, this.now)
    return {
      code: this.code, hosting: this.hosting, closed: this.closed, online: this.wire.online, ready: self?.ready === next,
      holding: left === null ? null : Math.max(0, Math.ceil(left)),
      friend: friend && { ...friend, ready: friend.ready === next, gone: !!friend.gone },
      score: this.score,
      match: match && { n: match.n, friend: match.friend, passed: this.theirSplits.length, out: this.out, mine: match.mine, theirs: match.theirs?.end ?? null, settled: this.settled },
    }
  }

  /** 離開房間：房主離開，房間就關掉；客人離開，還可以換別人進來。 */
  leave() {
    const { wire, room, code, closed } = this, { me } = wire
    this.stops.forEach((stop) => stop())
    this.closed = true
    if (closed) return
    const gone = room.host === me ? { '': null } : { guest: null, [`players/${me}`]: null, [`runs/${me}`]: null }
    wire.write(code, gone).catch(() => {})
  }
}
