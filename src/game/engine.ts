import * as THREE from 'three'
import { GameAudio, isPlace } from './audio'
import { boardsOf, findBoard, sportOf, type BoardId, type Sport } from './carve'
import { cleanName, SOMEONE, findChallenge, findTogether, isTogether, LINK, markOf, outcome, pending, readChallenge, resortOf, startOf, writeChallenge, type Challenge, type Trouble } from './challenge'
import { dailyEvent, dayIn, dayOf, extend, forget, streakOn } from './daily'
import { unfold } from '../depot'
import { takeUnsure } from '../move'
import { arriveBy, chooseSport, finish, setOff, type Outing } from '../track'
import { ACCOUNTS, DUELS } from '../firebase'
import { banterOf, lastOvertake, type Banter } from './banter'
import { DuelError, enterRoom, findRoom, openRoom, peek, ROOM_LINK, type Duel, type DuelState, type DuelTrouble, type Gear, type Wire } from './duel'
import { GateMode, type Against, type GateResult, type Opponent } from './gate-mode'
import { COUNT_IN } from './gate-ride'
import type { GateState } from './gate-rider'
import { EVENTS, findEvent, NATURAL, type RaceEvent } from './gates'
import { addRun, climbOf, faster, joined, targetOf, type Climb, type Group, type Member } from './league'
import { daysLeft, findGroup, LEAGUE_LINK, weeklyEvent, weekOf, type Week } from './league-link'
import { courseOf, homeOf, isDuelPage, LESSON } from './lesson'
import { GlideIn, type Arriving } from './glide-in'
import { Keeper, NOBODY, VaultError, type AccountState } from './keeper'
import { findOutfit, onDisplay, OUTFITS, unseen } from './outfits'
import { isParcel, labelled, pack, unpack } from './parcel'
import { nextStamp, passport } from './passport'
import { SHRINE } from './resorts/finds'
import { HOTEL_START } from './resorts/starts'
import { merge, worthKeeping } from './progress'
import { levelsFor, Pace } from './quality'
import { Race } from './race'
import { storyOf } from './report'
import type { RideState, Rival } from './mountain-rider'
import type { ResortMode } from './resort-mode'
import { ResortShelf } from './resort-shelf'
import { GLANCES, MAP_HINTS, MapCue, ShareSign } from './nudge'
import { entryOf } from './company'
import type { Route } from './ghost'
import { cut, type Stretch } from './stretch'
import type { Entry, Resort, Run, Start } from './resort'
import type { ResortId } from './resorts'
import { COURSE_LINK, findCourse, writeCourse, type CourseInvite } from './course-link'
import { findInvite, markOfRun, RUN_LINK, runOf, writeInvite, type RunInvite } from './run-link'
import { findShort } from './short-link'
import { traceOf } from './ride-log'
import type { Action, Rider, Stage } from './rider'
import { RoadRider, type Moment, type PlayerState, type Scene } from './road-rider'
import type { CrowdLevel } from './crowd'
import { balance, earn, hasCarved, isUndecided, loadSave, pay, raceKey, recordKey, stanceOn, takeBoard, writeSave, type HudStyle, type Mode, type RaceRecord, type SaveData } from './save'
import { Sim } from './sim'
import type { Input, JumpMode, Skater, Stance } from './skater'
import { clamp, groundHeight } from './terrain'
import { TICKETS, ticketTo, tripOf } from './tickets'
import { lookOf, themeAt, THEMES, type ThemeId } from './themes'
import { Atmosphere, createMaterials } from './view/atmosphere'
import { award, deedsOf, gained, MEDALS, outdo, prized, progress, type Deed, type MedalId, type Won } from './medals'
import { AvalancheView } from './view/avalanche'
import type { ClosetView } from './view/closet'
import type { Pit } from './view/pit'
import { RACK } from './view/rack'
import { STAND } from './view/stand'
import type { Frame, Places } from './view/podium'
import { Snowfall, SnowSpray } from './view/effects'
import { GhostView } from './view/ghost'
import { say } from '../text'
import { putLink } from '../put-link'

const UP = new THREE.Vector3(0, 1, 0)

/** 首頁的圓按鈕和板子，點一下換下一種 */
const CROWD_LEVELS: CrowdLevel[] = ['empty', 'normal', 'busy']
const after = <T>(all: readonly T[], now: T) => all[(all.indexOf(now) + 1) % all.length]
/** 在首頁換了什麼，以及小甯說幾秒 */
type Change = ThemeId | CrowdLevel | Sport
const REMARK = 2.6

/** menu 是首頁，人站在上次那座雪場的起點；road 是雪崩山路的入口，closet 是更衣室，profile 是「滑雪護照」。resorts 是雪場列表，loading 是正在準備要去的雪場；map 是選起點的立體地圖，atlas 是滑到一半打開來看的同一張地圖，遊戲會停住；boards 是競速練習選雪板；sport 是第一次從分享的雪道進來，選雙板或單板 */
export type Screen = 'menu' | 'road' | 'closet' | 'profile' | 'resorts' | 'loading' | 'map' | 'boards' | 'sport' | 'playing' | 'paused' | 'atlas' | 'over'
export interface Result {
  score: number; distance: number; coins: number; deliveries: number; tricks: number; bestCombo: number; isBest: boolean
}
export interface RaceResult {
  /** 0 是左邊的玩家 1，1 是右邊的玩家 2，null 是平手 */
  winner: 0 | 1 | null
  /** time 為 null 代表還沒滑到終點 */
  players: { time: number | null; remaining: number; deliveries: number; tricks: number; coins: number }[]
}
/** 朋友分享的雪道；mate 有值是揪我一起滑他那一趟，這時不看 run */
export type Invite = RunInvite & { mate?: Challenge }

export interface GameState {
  screen: Screen
  /** 首頁的雪山準備好了；還沒好時先用縮圖蓋著 */
  scenic: boolean
  /** 一人玩時一筆，兩人比賽時依左右各一筆 */
  players: PlayerState[]
  /** 比賽倒數的秒數，0 為已出發；一人玩時為 null */
  countdown: number | null
  /** 已出發多久 */
  elapsed: number
  /** 目前領先或已獲勝的是誰，只在有人抵達後才有值 */
  winner: 0 | 1 | null
  result: Result | null
  raceResult: RaceResult | null
  /** 在真實雪場滑行時的狀態，其他玩法為 null */
  ride: RideState | null
  /** 競速練習的狀態與剛滑完的成績，其他玩法為 null */
  gate: GateState | null
  gateResult: GateResult | null
  /** 第一次來競速練習：選雪板的畫面只留推薦的雪板和出發 */
  brief: boolean
  /** 選起點時挑的樹林區（官網的名字）；挑的是起點時是 null */
  wood: string | null
  /** 正在前往哪一座雪場、準備到哪裡（0 到 1） */
  bound: ResortId
  loading: number
  /** 下載不到雪場的資料，可能是網路斷了 */
  stranded: boolean
  /** 朋友傳來、還沒贏過的挑戰 */
  challenge: Challenge | null
  /** 剛打開或貼上的挑戰為什麼讀不出來 */
  trouble: Trouble | 'lost' | 'missing' | 'unreached' | null
  /** 朋友分享、還沒去滑的雪道 */
  invite: Invite | null
  /** 朋友分享的賽道：站在那條的起點，要超過他的成績；離開就清掉 */
  goal: CourseInvite | null
  /** 提醒可以分享雪道的路牌出現了 */
  sign: boolean
  /** 坐纜車時，正在提醒小地圖可以點 */
  mapCue: boolean
  /** 剛從朋友分享的連結滑進來；沒有在進來時是 null */
  arriving: Arriving | null
  /** 分享完要說的話；沒有是 null */
  notice: Notice | null
  /** 這一趟正在和哪位朋友比；自己滑時是 null */
  rival: Challenge | null
  /** 挑戰朋友的紀錄時剛剛超車，兩個人各說一句 */
  banter: Banter | null
  /** 剛滑完的是第幾次挑戰；以前就贏過，或還沒滑完是 null */
  tries: number | null
  /** 對戰等不到人，先滑一趟要留給朋友；這時滑完最主要的按鈕是傳給朋友 */
  leaving: boolean
  /** 雙人對戰：正在連線、朋友找我、在房間裡，或連不上；沒有在對戰是 null */
  duel: DuelScene | null
  /** 朋友群組每週排名：正在開群組、正在看排名，或已經站在這一週的起點；沒有在比是 null */
  league: LeagueScene | null
  /** 先去學一分鐘，學完要去比的房間 */
  promised: { code: string; name: string } | null
  /** 從 LINE 帶過來、還沒決定要不要收下的進度 */
  parcel: SaveData | null
  /** 剛從這個起點第一次滑到山腳，蓋了章 */
  stamped: Stamped | null
  /** 剛拿到、正在畫面上給人看的徽章 */
  medal: Won | null
  /** 第一趟拿到的徽章，滑完的畫面才一次頒 */
  prizes: Won[]
  /** 打開分享視窗時，要傳給朋友的那一趟；這時遊戲停住 */
  sharing: Challenge | null
  /** 正在和誰一起滑；自己滑的時候是 null */
  mate: string | null
  /** 在更衣室試穿、還沒買的造型 */
  fitting: string | null
  /** 用手指玩：滑行時畫面上有按鈕，說明也不提按鍵 */
  touch: boolean
  save: SaveData
  /** 用 Google 登入的帳號，進度存到雲端 */
  account: AccountState
}

/** 複製好了；或瀏覽器不讓複製，要自己選的訊息。 */
export type Notice = 'copied' | { message: string }

/** 剛蓋的章：哪個起點、這座雪場蓋了幾個，以及下一個去哪裡蓋（全部蓋滿是 null）。 */
export interface Stamped { name: string; resort: string; done: number; total: number }

/** 群組的排名。me 是自己的身分；crowned 有值是上一週的前幾名，還沒看過頒獎，先看完才開始滑。climb 是剛滑完那一趟名次怎麼變；saved 是那一趟存進去了沒。 */
export interface League { group: Group; week: Week; me: string; rows: Member[]; crowned: Member[] | null; climb: Climb | null; saved: 'yes' | 'sending' | 'failed' }
/** new 是正在取名字開群組，failed 是剛剛沒開成；reading 是正在連線；lost 是找不到或連不上。 */
export type LeagueScene = { phase: 'new'; failed: boolean } | { phase: 'reading' } | { phase: 'lost'; id: string; missing: boolean } | ({ phase: 'open' } & League)

/** joining 是正在連線；invited 是打開了朋友的房間連結，還沒加入；room 是在房間裡。 */
export type DuelScene =
  | { phase: 'joining' }
  | { phase: 'invited'; from: Gear; event: RaceEvent }
  | { phase: 'room'; room: DuelState; /** 比賽中打開選單；比賽不會停 */ menu: boolean; /** 不等對方，先看自己的成績 */ early: boolean; /** 剛剛有人超車，兩個人各說一句 */ banter: Banter | null }
  | { phase: 'trouble'; trouble: DuelTrouble }

/** 自由滑一趟的條件：單板時哪隻腳在前（雙板是 null）、有多少人、和誰比。 */
interface Terms { stance: Stance | null; crowd: CrowdLevel; rival: Challenge | null }

const WASD: Record<string, Action> = { KeyA: 'left', KeyD: 'right', KeyW: 'up', KeyS: 'down' }
const ARROWS: Record<string, Action> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' }
/** 每位玩家的按鍵：一人玩時兩組方向鍵都能用；兩人時左手邊 WASD、右手邊方向鍵。 */
const SOLO_KEYS: Record<string, Action>[] = [{ ...WASD, ...ARROWS, Space: 'jump', KeyC: 'look' }]
const DUO_KEYS: Record<string, Action>[] = [{ ...WASD, Space: 'jump' }, { ...ARROWS, Enter: 'jump', NumpadEnter: 'jump' }]

const HUD_INTERVAL = 0.08
/** 更衣室一張卡片的照片多大（像素，拍的時候放大兩倍） */
const FACE = { width: 120, height: 150 }
/** 離開滑道幾公尺以後，暫停時會有「回到滑道」 */
const STRAY = 4
/** 朋友那一段的最後離終點線超過幾公尺，就是只帶到半路 */
const HALFWAY = 30
/** 螢幕是不是直的 */
export const UPRIGHT = matchMedia('(orientation: portrait)')
/** 按住左右鍵時，大地圖每秒轉多少 */
const MAP_SPIN = 1.1
const INTRO_TIME = 1.25
/** 準備雪場時，每一幀最多花幾毫秒：坐纜椅的畫面蓋住時全力做（剛好少於兩幀，纜椅由瀏覽器自己移動，不會卡），看列表時只趁空檔做一點 */
const LOADING_BUDGET = 28
const IDLE_BUDGET = 5
/** 打開列表後先等幾秒再開始準備，畫面才會立刻出現 */
const IDLE_WAIT = 0.4

/** 對戰時一幀最多推進幾秒；更久的話是畫面停住了，時間照算 */
const DUEL_STEP = 0.25
/** 頭離雪面多高 */
const HEAD = 1.7
/** 超車時說的話留幾秒 */
const SHOUT = 2.6
/** 站上起點以後最多等幾毫秒就開始倒數 */
const PATIENCE = 5000
/** 拿到的徽章顯示幾秒 */
const MEDAL_TIME = 2.4

/** 分段時間是不是最佳那一趟留下的。 */
const isBest = (trace: readonly number[], best: number) => Math.abs(trace.at(-1)! - best) < 0.06

/** 連線等幾毫秒就算連不上 */
const DIAL = 15000
/** 等太久就算失敗；Firebase 沒有網路時會一直等下去。 */
const within = <T,>(work: Promise<T>, limit: number) => Promise.race([work, new Promise<never>((_, fail) => { setTimeout(() => fail(new Error('連線太久沒有回應')), limit) })])

/** 串起規則、畫面、聲音與輸入；React 只訂閱 getState()。 */
export class Engine {
  private state: GameState
  private readonly listeners = new Set<() => void>()
  private readonly renderer: THREE.WebGLRenderer
  private readonly atmosphere: Atmosphere
  private readonly avalanche: AvalancheView
  private readonly snowfall: Snowfall
  private readonly stage: Stage
  /** 第二位玩家到需要時才建立 */
  private readonly pool: RoadRider[] = []
  private riders: RoadRider[] = []
  private race: Race | null = null
  /** 目前或上次去的雪場 */
  private resort: ResortMode | null = null
  private readonly shelf: ResortShelf
  /** 列表或首頁已經打開幾秒 */
  private listed = 0
  /** 載入畫面已經出現 */
  private covered = false
  /** 雪場準備好以後要做的事 */
  private arrive = () => {}
  /** 競速練習；玩別的時候為 null */
  private gates: GateMode | null = null
  /** 競速練習在哪條賽道 */
  private event: RaceEvent = EVENTS[0]
  /** 雙人對戰的線路，連過一次就留著 */
  private wire: Promise<Wire> | null = null
  /** 正在的房間；還沒進去時是 null */
  private duel: Duel | null = null
  /** 正在比的對手 */
  private opponent: Opponent | null = null
  /** 打開的房間連結是哪一間 */
  private doorway = ''
  /** 每次連線或離開就加一，晚到的結果才不會算進來 */
  private visitNumber = 0
  /** 先去上教學，挑戰暫時收起來 */
  private postponed = false
  /** 目前人在雪場（選起點或滑行），而不是雪崩山路 */
  private away = false
  /** 在雪崩山路的入口或更衣室；已經出發是 null */
  private staged: Scene | null = null
  /** 更衣室是從哪裡打開的，穿好了要回到那裡 */
  private closetFrom: 'menu' | 'profile' | 'road' = 'menu'
  /** 雪場列表是從選起點的地圖打開的，返回時回到地圖 */
  private fromMap = false
  /** 從首頁的小按鈕重新打開收起來的挑戰；這時才能刪掉 */
  private reopened = false
  /** 選雪板、入口和更衣室的畫面空出來的地方，見 framePit */
  private pit: Pit | null = null
  private mapCover = { left: 0, right: 0, bottom: 0, top: 0 }

  private last = 0
  private time = 0
  /** 這一幀遊戲世界前進的秒數，暫停時為 0 */
  private step = 0
  private hudClock = 0
  private banked = false
  /** 電腦跟不上時自動降低畫質 */
  private readonly levels = levelsFor(devicePixelRatio)
  private readonly pace = new Pace(this.levels.length)
  /** 畫面目前照多大的視窗畫 */
  private readonly size = { width: 0, height: 0 }
  private readonly at = new THREE.Vector3()

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFShadowMap

    const scene = new THREE.Scene()
    const materials = createMaterials()
    const kept = loadSave(), today = dayOf(new Date())
    const save = { ...kept, races: forget(kept.races, today), ghosts: forget(kept.ghosts, today) }
    this.atmosphere = new Atmosphere(scene, materials)
    const spray = new SnowSpray(scene, materials)
    this.stage = { scene, materials, spray, audio: new GameAudio(save.muted), ghost: new GhostView(scene, materials, spray), host: new GhostView(scene, materials, spray) }
    this.avalanche = new AvalancheView(scene)
    this.snowfall = new Snowfall(scene)
    this.state = { screen: 'menu', scenic: false, players: [], countdown: null, elapsed: 0, winner: null, result: null, raceResult: null, ride: null, gate: null, gateResult: null, brief: false, bound: save.resort, loading: 0, wood: null, stranded: false, challenge: pending('', save.challenge), trouble: null, invite: null, goal: null, sign: false, mapCue: false, arriving: null, notice: null, rival: null, mate: null, banter: null, tries: null, leaving: false, duel: null, league: null, promised: null, parcel: null, stamped: null, medal: null, prizes: [], sharing: null, fitting: null, touch: matchMedia('(hover: none) and (pointer: coarse)').matches, save, account: NOBODY }
    this.shelf = new ResortShelf(this.stage, this.renderer, (act) => {
      const seen = this.pool.filter((r) => r.world.visible)
      seen.forEach((r) => { r.world.visible = false })
      act()
      seen.forEach((r) => { r.world.visible = true })
    })
    this.prepare()
    this.backfill()
    this.openLink()

    addEventListener('resize', this.resize)
    addEventListener('keydown', this.keyDown)
    addEventListener('keyup', this.keyUp)
    addEventListener('blur', this.onBlur)
    addEventListener('pointerdown', this.onPointer)
    document.addEventListener('visibilitychange', this.onHide)
    addEventListener('paste', this.onPaste)
    addEventListener('hashchange', this.openLink)
    this.resize()
    this.renderer.setAnimationLoop(this.frame)
    if (ACCOUNTS) this.keeper.start()
  }

  /** 玩家 1 的規則狀態，方便在主控台查看。 */
  get sim() { return this.riders[0].sim }
  /** 雪場裡的規則狀態。 */
  get freeRide() { return this.resort?.rider.sim ?? null }
  /** 競速練習的規則狀態。 */
  get gateRide() { return this.gates?.rider.sim ?? null }
  /** 第幾位玩家現在在滑的狀態，不管是哪一種玩法。 */
  skaterOf(player: number): Skater { return this.gateRide ?? (this.away ? this.freeRide : null) ?? this.riders[player].sim }
  /** 競速練習和即時對戰正在刻滑的狀態；沒有的話是 null。 */
  get carver() { return this.gateRide }
  /** 競速的賽道，站上起點後才有。 */
  get track() { return this.gates?.track ?? null }
  /** 雪場的地形與起點，進入雪場後才有。 */
  get place() { return this.resort?.resort ?? null }
  /** 玩家在雪場的位置，不管是在滑雪還是坐纜車。 */
  get whereabouts() { return this.resort?.whereabouts ?? null }
  /** 一起滑的影子在哪裡；沒有影子時是 null。 */
  get ghostSpot() { return this.stage.ghost.spot }
  /** 自己的頭在畫面上的哪裡，對戰時說的話放在旁邊。 */
  get headSpot() {
    const { sim: { x, y, z }, camera } = this.gates!.rider, p = this.at.set(x, y + HEAD, z).project(camera)
    return { x: ((p.x + 1) / 2) * innerWidth, y: ((1 - p.y) / 2) * innerHeight }
  }
  /** 影子的名牌要畫在畫面上的哪裡。 */
  get ghostTag() { return this.stage.ghost.tag((this.gates ?? this.resort!).rider.camera) }

  // ---- React 介面 ----
  subscribe = (fn: () => void) => {
    this.listeners.add(fn)
    return () => { this.listeners.delete(fn) }
  }
  getState = () => this.state
  get touch() { return this.state.touch }
  /** 在選單裡，重新載入網頁也不會打斷什麼。正在說明挑戰為什麼打不開時不算，不然來不及看。 */
  get interruptible() { return ['menu', 'road', 'closet', 'profile', 'resorts'].includes(this.state.screen) && !this.state.trouble && !this.state.duel && !this.state.parcel && !this.state.account.busy }
  /** 現在用什麼滑：鍵盤、螢幕上的按鈕，或直拿手機的單手滑。 */
  get grip(): 'keys' | 'pads' | 'thumb' { return !this.state.touch ? 'keys' : this.state.save.oneHand && UPRIGHT.matches ? 'thumb' : 'pads' }

  /** 換場的聲音播到哪個畫面。暫停、大地圖和結算不算換場，所以繼續和重滑不會出聲 */
  private heard: Screen = 'menu'
  /** 換到另一個畫面的聲音。要趕在準備新畫面之前播，不然那段時間卡住，聽起來就慢半拍；所以要花時間準備的地方自己先呼叫，其他由 set 呼叫。 */
  private announce(screen: Screen) {
    const from = this.heard, { audio } = this.stage
    if (from === screen) return
    if (screen === 'playing') {
      this.heard = screen
      // 競速練習和兩個人比賽有倒數
      if (!this.gates && (this.away || !this.race)) audio.push()
    } else if (isPlace(screen)) {
      this.heard = screen
      audio.visit(screen)
    }
  }
  /** 面板滑上來、滑下去的聲音。 */
  sheet = (open: boolean) => {
    this.stage.audio.unlock()
    this.stage.audio.sheet(open)
  }
  private set(patch: Partial<GameState>) {
    if (patch.screen) this.announce(patch.screen)
    // 在頒獎台試穿到一半就去別的地方，當作沒有換
    if (patch.screen && patch.screen !== 'over' && this.state.screen === 'over' && this.state.fitting) patch = { fitting: null, ...patch }
    this.state = { ...this.state, ...patch }
    this.listeners.forEach((fn) => fn())
  }
  private saveWith(patch: Partial<SaveData>) {
    const look = 'outfit' in patch || 'board' in patch || 'stance' in patch || 'name' in patch
    const next = { ...this.state.save, ...patch, ...(look ? { lookAt: Date.now() } : {}) }, { medals, won } = award(next, Date.now())
    const purses = won.length ? prized(next.purses, medals) : next.purses, save = won.length ? { ...next, medals, purses, coins: balance(purses) } : next
    this.won.push(...won)
    writeSave(save)
    this.set({ save })
    this.keeper.touch()
  }

  // ---- 徽章 ----
  /** 剛拿到、還沒給人看的徽章 */
  private won: Won[] = []
  /** 這一枚還要顯示幾秒；負的是等前面的畫面收起來 */
  private shine = 0
  /** 補發以前就達成的；一次很多枚，所以不跳出來，「滑雪護照」會有紅點。 */
  private backfill() {
    const waiting = [...this.won]
    if (award(this.state.save, 0).won.length) this.saveWith({})
    this.won = waiting
  }
  /** 有還沒看過的徽章。 */
  get unseen() { const { save } = this.state; return gained(save) > save.admired }
  /** 打開徽章布，都看過了。 */
  admire = () => { if (this.unseen) this.saveWith({ admired: gained(this.state.save) }) }
  /** 做到了一件徽章要看的事；比記著的好才存。 */
  private achieve(now: Partial<Record<Deed, number>>) {
    const deeds = outdo(this.state.save.deeds, now)
    if (deeds) this.saveWith({ deeds })
  }
  /** 一枚一枚給人看，剛從朋友的連結滑進來時先等一等。第一趟的先收著，滑完的畫面才一次頒。 */
  private showMedals(dt: number) {
    const { screen, medal, prizes, ride, arriving, sharing } = this.state
    if (prizes.length && !ride?.beginner) this.set({ prizes: [] })
    if (screen !== 'playing' && screen !== 'over') {
      // 離開滑行就不再跳，「滑雪護照」的紅點還在
      if (!['paused', 'atlas'].includes(screen)) {
        this.won = []
        if (medal) this.set({ medal: null })
      }
      return
    }
    if (sharing) return
    if (medal) {
      if ((this.shine -= dt) <= 0) {
        this.set({ medal: null })
        this.shine = 0
      }
      return
    }
    if (ride?.beginner) {
      if (!this.won.length || !ride.onward) return
      this.stage.audio.medal()
      this.set({ prizes: [...prizes, ...this.won] })
      this.won = []
      return
    }
    const [next] = this.won
    if (!next || arriving || this.duelMenu) return
    // 連續次數升級時大圖案在同一個地方，等它縮小
    const wait = next.id === 'flow' || next.id === 'king' ? 1.25 : 0.35
    if ((this.shine += dt) < wait) return
    this.won.shift()
    this.shine = MEDAL_TIME
    this.stage.audio.medal()
    this.set({ medal: next })
  }

  // ---- 帳號 ----
  /** 用 Google 登入、存檔、登出。介面直接呼叫它。 */
  readonly keeper = new Keeper({
    save: () => this.state.save,
    adopt: (save) => this.adopt(save),
    tell: (account) => this.set({ account }),
    open: () => import('../account').then(({ open }) => open()).catch((error) => { throw error instanceof VaultError || navigator.onLine ? error : new VaultError('offline') }),
    today: () => this.today,
    newId: () => crypto.randomUUID().slice(0, 8),
  })
  /** 換成和雲端合好的存檔。滑到一半時角色先不換，回到選單才換。 */
  private adopt(save: SaveData) {
    const before = this.state.save, { screen, fitting } = this.state
    writeSave(save)
    this.set({ save, ...(fitting && save.owned.includes(fitting) ? { fitting: null } : {}) })
    if (screen === 'menu' && (before.taught !== save.taught || before.resort !== save.resort)) this.goHome()
    else if (['menu', 'road', 'closet', 'profile'].includes(screen) && (['outfit', 'board', 'stance'] as const).some((key) => before[key] !== save[key])) this.equip()
    this.backfill()
  }
  /** 該不該提醒可以登入保存進度；看過一次就不再提醒。 */
  get nudging() { const { save } = this.state; return ACCOUNTS && !save.owner && !save.nudged && worthKeeping(save) }
  /** 打開帳號的畫面。 */
  openAccount = () => {
    if (!this.state.save.nudged) this.saveWith({ nudged: true })
    void this.keeper.prepare()
  }

  // ---- 從 LINE 帶到瀏覽器 ----
  /** 打開瀏覽器時接在網址後面的進度。 */
  packed = () => {
    const { save } = this.state, mine = labelled(save, crypto.randomUUID().slice(0, 8))
    // 記號要留著，下次再帶才認得出是同一台
    if (mine !== save) this.saveWith({ purse: mine.purse, purses: mine.purses })
    return pack(mine)
  }
  /** 收下帶過來的進度，和這裡的合在一起。 */
  unpackParcel = () => {
    const { parcel, save } = this.state
    if (!parcel) return
    this.set({ parcel: null })
    this.adopt(merge(labelled(save, crypto.randomUUID().slice(0, 8)), parcel, this.today))
    this.keeper.touch()
  }
  dropParcel = () => this.set({ parcel: null })

  // ---- 影子 ----
  /** 有錄到路線的最快一趟；還沒有的話是 null。 */
  private recall(key: string): Challenge | null {
    const { ghosts } = this.state.save, kept = ghosts[key] ? readChallenge(ghosts[key]) : null
    if (!kept || typeof kept !== 'object') return null
    // 以前留的影子沒有寫每一門過得怎樣，從成績補上
    const record = this.state.save.races[key]
    return { ...kept, name: say.names.bestGhost, marks: kept.marks || (record?.time === kept.time ? record.marks : '') }
  }
  /** 這一趟比留著的影子快，就換成這一趟。加入影子以前的紀錄沒有路線，所以從下一趟開始留。 */
  private withGhost(key: string, run: Omit<Challenge, 'name' | 'outfit' | 'route'>, route: Challenge['route'] | null) {
    const { ghosts, outfit } = this.state.save, kept = this.recall(key)
    if (!route || (kept && kept.time <= run.time)) return ghosts
    return { ...ghosts, [key]: writeChallenge({ ...run, name: '', outfit, route }) }
  }

  // ---- 分享雪道 ----
  /** 剛從朋友分享的連結滑進來，時間慢慢變快，畫面慢慢恢復成平常的樣子 */
  private gliding: GlideIn | null = null
  /** 碰了畫面或按了鍵；works 是 false 代表那樣碰不會轉彎。 */
  private nudge(works = true) {
    if (!this.gliding || this.state.screen !== 'playing') return
    this.stage.audio.unlock()
    this.gliding.touch(works)
  }
  /** 進來的這一段走多快；都恢復了就結束。 */
  private glide(dt: number) {
    if (!this.gliding) return dt
    const step = this.gliding.update(dt), { shown, hint } = this.gliding.state, { arriving } = this.state
    // 一直沒碰就滑到山腳的，換成「接下來去哪裡」
    if (this.gliding.done || this.freeRide!.finished) this.endGlide()
    else if (shown !== arriving?.shown || hint !== arriving.hint) this.set({ arriving: { shown, hint } })
    return step
  }
  private endGlide() {
    this.gliding = null
    if (this.state.arriving) this.set({ arriving: null })
  }
  /** 要分享的是哪一條：正在滑的，或最近滑過的；樹林區也算，去搭車的聯絡道和沒有名字的樹林不算。 */
  get sharedRun(): Run | null {
    const sim = this.freeRide, { place } = this
    if (!sim || !place || !this.away || this.gates) return null
    return [...[...sim.visited].reverse(), sim.run, sim.safe.run, sim.start.run].find((r) => r && place.shareable(r)) ?? null
  }
  /** 接在網址後面的那一段，朋友打開就站在這條雪道的入口。 */
  inviteTo = (run: Run) => RUN_LINK + writeInvite({ name: this.state.save.name, resort: this.place!.id as ResortId, run: markOfRun(run) })
  /** 路牌記得哪一段提醒過了 */
  private signOf = ({ names }: Pick<Stretch, 'names'>) => `${this.place!.id}/${names.join('/')}`
  /** 分享過這一條了，這次不用再提醒；紅點也收起來。 */
  sentRun = (run: Run) => this.sent({ names: [run.name] })
  private sent(what: Pick<Stretch, 'names'>) {
    this.shareSign.skip(this.signOf(what))
    this.glancing = false
    this.saveWith({ glances: GLANCES })
    this.set({ sign: false })
  }
  tell = (notice: Notice | null) => this.set({ notice })
  private readonly shareSign = new ShareSign()
  /** 這次打開暫停選單，「分享雪道」旁邊有紅點 */
  glancing = false
  /** 自己在雪場隨意滑，不是在教學或比賽，才提醒可以分享。 */
  private get relaxed() {
    const { ride, rival } = this.state
    return this.away && !this.gates && !!ride && !ride.beginner && !rival
  }
  /** 暫停鍵上要有紅點。第一趟先不要。 */
  get dotted() {
    const { glances, times } = this.state.save
    return this.relaxed && glances < GLANCES && Object.keys(times).length > 0
  }
  /** 現在可以提醒分享哪一段：剛滑完的，而且下面沒有別的東西擋著。 */
  private get signable(): Stretch | null {
    const { ride } = this.state, sim = this.freeRide
    if (!this.relaxed || this.gliding || !ride || !sim || ride.lobby || ride.alighting) return null
    if (ride.ascent || ride.fork || ride.moguls || ride.dock || ride.hotel || ride.hint || sim.finished || sim.crash > 0) return null
    return sim.log.stretches.done
  }
  private remind(dt: number) {
    const done = this.signable, sign = this.shareSign.update(dt, done && this.signOf(done))
    if (sign !== this.state.sign) this.set({ sign })
  }
  private readonly mapCue = new MapCue()
  /** 坐纜車時手是空的，這時才提醒小地圖可以點。 */
  private pointAtMap(dt: number) {
    const { ride, medal, sharing, save: { mapHints } } = this.state, on = this.mapCue.update(dt, !!ride?.ascent && !ride.ascent.cue, !medal && !sharing, mapHints)
    if (on === this.state.mapCue) return
    if (on) this.saveWith({ mapHints: mapHints + 1 })
    this.set({ mapCue: on })
  }
  private forgetInvite() {
    this.clearInvite()
    this.set({ invite: null })
  }
  /** 網址留著分享的雪道，滑到一半重新載入才回得來；去別的地方就清掉。 */
  private clearInvite() {
    if (findInvite(location.hash) || findTogether(location.hash)) putLink()
  }
  /** 雪山準備好了：人直接從分享的雪道滑出去，不用按任何按鈕。 */
  private slideIn(ready: ResortMode, invite: Invite) {
    const entry = this.entryFor(invite, ready.resort)
    if (!entry) {
      this.set({ trouble: 'lost' })
      this.forgetInvite()
      this.goHome()
      return
    }
    const { save } = this.state
    this.company = invite.mate ? { run: invite.mate, entry } : null
    // 第一次玩的人先不要遇到人潮
    this.depart(entry.start, true, Object.keys(save.times).length ? this.usualTerms : { ...this.usualTerms, crowd: 'empty' }, entry)
    if (!isUndecided(save)) {
      ready.slideIn(invite.name)
      this.glideOff(invite, entry)
      return
    }
    // 還沒選過：先站在入口，選了雙板或單板才滑出去
    ready.line(invite.name, save.stance)
    this.measure()
    this.advance(0)
    this.draw()
    this.set({ screen: 'sport', scenic: true })
  }
  /** 從分享的連結來，選好滑雙板還是單板，馬上滑出去；以前存的「簡潔」也換成現在預設的「專業」。 */
  startWith = (sport: Sport) => {
    const { screen, invite } = this.state, { resort } = this
    if (screen !== 'sport' || !invite || !resort) return
    this.stage.audio.unlock()
    // 選的就是原本那種板也算選過；不一樣的由 setSport 記
    if (sportOf(this.state.save.board) === sport) chooseSport(sport)
    this.setSport(sport)
    this.saveWith({ picked: true, hud: 'pro' })
    resort.rider.pick(this.stance)
    this.glideOff(invite, resort.entry!)
  }
  /** 從分享的雪道滑出去：時間慢慢變快，畫面上的東西一樣一樣出現。 */
  private glideOff(invite: Invite, entry: Entry) {
    // 才剛從別人那裡收到這一條，滑完下一條再提醒
    this.shareSign.skip(this.signOf({ names: [entry.way.run.name] }))
    this.gliding = new GlideIn()
    this.trackRide('friend')
    // 會自己滑雪道了，就不用再從教學開始
    this.saveWith({ mode: 'resort', resort: invite.resort, taught: true, ...(entry.midway ? {} : { start: entry.start.id }) })
    this.measure()
    // 第一次畫會久一點，趁照片還蓋著時先畫好
    this.advance(0)
    this.draw()
    this.set({ screen: 'playing', scenic: true, invite: null, arriving: this.gliding.state, ride: this.resort!.snapshot() })
  }

  /** 朋友分享的要站在哪裡：一條雪道的入口，或朋友那一趟開始的地方；已經沒有了是 null。 */
  private entryFor(invite: Invite, place: Resort): Entry | null {
    if (!invite.mate) {
      const run = runOf(invite, place)
      return run && place.entryTo(run)
    }
    const start = startOf(invite.mate, place)
    return start && entryOf(invite.mate.route, start, place)
  }

  // ---- 一起滑 ----
  /** 正在和誰一起滑，以及從哪裡開始；換別的地方滑就結束 */
  private company: { run: Challenge; entry: Entry } | null = null
  /** 剛滑完的這一趟，可以揪朋友一起滑；滑太久沒有留下路線是 null */
  private tour: Challenge | null = null
  get canInvite() { return !!this.tour }
  /** 滑到一半時，剛剛那一段可以揪朋友一起滑。 */
  get recent(): Stretch | null {
    const sim = this.freeRide
    return sim && this.relaxed && !sim.finished && !this.resort!.ascent && !this.resort!.lobby ? sim.log.stretches.recent : null
  }
  /** 傳出去的是哪裡：照順序滑過的雪道；wild 是自己鑽樹林，從第一條到最後一條。寫在給朋友的訊息裡。 */
  toured: Pick<Stretch, 'names' | 'wild'> = { names: [], wild: false }
  /** 打開分享視窗，揪朋友一起滑：滑到山腳是整趟，滑到一半是剛剛那一段，關掉以後還停在暫停。 */
  inviteAlong = () => {
    const { tour, recent } = this, run = tour ?? (recent && this.pack(recent))
    if (!run) return
    if (!tour && recent) {
      this.toured = recent
      this.sent(recent)
    }
    this.stage.audio.ambience(0, 0, 0)
    this.skiers.forEach((r) => r.release())
    this.set({ sharing: { ...run, name: this.state.save.name }, ...(tour ? {} : { screen: 'paused' as const }) })
  }
  /** 把一段路線做成傳給朋友的樣子；朋友站不上去的話是 null。 */
  private pack(stretch: Stretch): Challenge | null {
    const { start, log } = this.freeRide!, route = cut(log.recorder, stretch, (r) => !!entryOf(r, start, this.place!))
    return route && this.alongside(route, (route.x.length - 1) * route.gap)
  }
  private alongside(route: Route, time: number): Challenge {
    const { start, natural } = this.freeRide!
    return { name: '', outfit: this.state.save.outfit, board: null, stance: natural, course: { resort: this.place!.id as ResortId, start: markOf(start.id), crowded: false, together: true }, time, missed: 0, splits: [], marks: '', route }
  }
  /** 收到朋友揪的一起滑：和分享的雪道一樣，不經過首頁，直接滑出去。 */
  private joinFriend(mate: Challenge) {
    this.set({ invite: { name: mate.name, resort: resortOf(mate), run: 0, mate }, trouble: null })
    this.toMenu()
    // 網址留著，重新載入還在這裡
    putLink(LINK + writeChallenge(mate))
  }

  // ---- 分享練習的賽道 ----
  /** 接在網址後面的那一段：現在這條賽道，加上剛剛滑的成績。 */
  courseLink = ({ time, missed }: RaceRecord) => COURSE_LINK + writeCourse({ name: this.state.save.name, event: this.event.id, time, missed })
  /** 去朋友分享的賽道，直接站上起點；第一次來的人一樣只看到最少的選項。 */
  private toFriend(goal: CourseInvite, link: string) {
    const code = link.match(/(?:#|%23)g(?:=|%3D)([\w-]*)/i)![1]
    this.forgetInvite()
    putLink(COURSE_LINK + code)
    this.toCourse(findEvent(goal.event)!, goal)
  }
  private dropGoal = () => {
    if (findCourse(location.hash)) putLink()
    this.set({ goal: null })
  }
  /** 不比朋友的成績，自己選賽道。朋友分享的是別天的賽道時，換到今天的。 */
  pickCourse = () => {
    this.dropGoal()
    const today = dailyEvent(this.today)
    if (![today, ...EVENTS].some(({ id }) => id === this.event.id)) this.chooseCourse(today.id)
  }

  // ---- 朋友的挑戰 ----
  /** 去朋友滑過的賽道，直接站上起點，朋友在旁邊等。code 有值是從連結來的：留在網址上，重新載入還在這裡。 */
  private toRival(rival: Challenge, code = '') {
    if (!('event' in rival.course)) return
    this.forgetInvite()
    if (code) putLink(LINK + code)
    this.toCourse(findEvent(rival.course.event)!, null, rival)
  }
  private forgetRival() {
    if (!this.state.invite?.mate && findChallenge(location.hash)) putLink()
  }
  /** 首頁要顯示的挑戰。 */
  get invitation() { return this.state.invite || this.postponed || this.state.save.shelved ? null : this.state.challenge }
  /** 按過「先不要」、收在首頁小按鈕裡的挑戰。 */
  get shelved() { return this.state.save.shelved ? this.state.challenge : null }
  /** 首頁的挑戰是第二次看，「先不要」換成「不比了」。 */
  get reconsidering() { return this.reopened }
  /** 收到一段文字；裡面有挑戰就回首頁顯示，讀不出來就說明原因。 */
  private receive(text: string) {
    // 又收到別的，前一個短網址就不用等了
    this.fetching = null
    const short = findShort(text)
    if (short) {
      void this.fetchDare(short)
      return
    }
    // 還在選雙板或單板時打開別的連結，就不去原本那條了
    if (this.state.screen === 'sport' && (findRoom(text) || findCourse(text))) this.set({ invite: null })
    const room = findRoom(text)
    if (room && DUELS) {
      if (room !== this.duel?.code) this.knock(room)
      return
    }
    const group = findGroup(text)
    if (group && DUELS) {
      if (group === this.league?.group.id) return
      // 已經加入過的是自己回來看，不是朋友帶來的
      if (!this.state.save.groups.some((g) => g.id === group)) arriveBy('league')
      void this.enterLeague(group)
      return
    }
    const invite = findInvite(text)
    if (invite) {
      if (invite === 'lost') this.forgetInvite()
      else arriveBy('run')
      this.set(invite === 'lost' ? { trouble: invite } : { invite, trouble: null })
      this.toMenu()
      return
    }
    const goal = findCourse(text)
    if (goal) {
      this.toMenu()
      if (typeof goal === 'string') this.set({ trouble: goal })
      else {
        arriveBy('course')
        this.toFriend(goal, text)
      }
      return
    }
    const found = findChallenge(text)
    if (!found) return
    if (typeof found === 'object') arriveBy(isTogether(found) ? 'together' : 'dare')
    if (typeof found === 'object' && isTogether(found)) {
      this.joinFriend(found)
      return
    }
    this.forgetInvite()
    this.postponed = this.reopened = false
    if (typeof found === 'string') this.set({ trouble: found })
    else {
      const code = writeChallenge(found), { challenge, tries } = this.state.save
      // 重新打開同一個挑戰，次數接著算
      this.saveWith({ challenge: code, shelved: false, tries: code === challenge ? tries : 0 })
      this.set({ challenge: found, trouble: null })
      this.toMenu()
      this.toRival(found, code)
      return
    }
    this.toMenu()
  }
  /** 正在問的是哪一個短網址 */
  private fetching: string | null = null
  /** 短網址：先跟資料庫拿整串的挑戰，再和長的一樣處理。剛打開網頁時 main.ts 已經換好了，這裡是遊戲開著時收到的，或剛才沒拿到。 */
  private async fetchDare(short: string) {
    this.fetching = short
    const found = await unfold(short)
    if (this.fetching !== short) return
    this.fetching = null
    // 連不上時網址留著，重新載入就會再試一次
    if (found !== 'unreached' && findShort(location.hash)) putLink()
    if (typeof found === 'object') this.receive(LINK + found.code)
    else this.set({ trouble: found })
  }
  /** 網址裡有挑戰就收下來，是「即時對戰」的網址就直接過去；再把網址清乾淨，重新整理時才不會又跳出來。 */
  private openLink = () => {
    const { hash } = location, unsure = takeUnsure()
    // 像是從舊網址帶來的，但是看不出來：先問過玩家
    if (unsure) this.set({ parcel: unsure })
    if (isParcel(hash)) {
      history.replaceState(null, '', location.pathname)
      void unpack(hash).then((parcel) => { if (parcel) this.set({ parcel }) })
      return
    }
    if (findShort(hash)) {
      // 已經在對戰的房間裡就留在原地
      if (this.duel) putLink(ROOM_LINK + this.duel.code)
      else this.receive(hash)
      return
    }
    // 房間的連結留在網址上：手機切去傳訊息時，網頁可能會重新載入，這樣才回得來
    if (findRoom(hash) && DUELS) {
      this.receive(hash)
      return
    }
    // 群組也留在網址上，離開才清掉
    if (findGroup(hash) && DUELS) {
      if (this.duel) putLink(ROOM_LINK + this.duel.code)
      else this.receive(hash)
      return
    }
    // 分享的雪道也留在網址上，去別的地方才清掉，重新整理還回得來
    if (findInvite(hash)) {
      this.receive(hash)
      return
    }
    // 分享的賽道也是，重新載入還在同一條的起點；離開才清掉
    if (findCourse(hash)) {
      // 已經在對戰的房間裡就留在原地
      if (this.duel) putLink(ROOM_LINK + this.duel.code)
      else this.receive(hash)
      return
    }
    const direct = isDuelPage(hash), dare = findChallenge(hash)
    if (!direct && !dare) return
    // 競速的挑戰和一起滑也留在網址上，離開才清掉
    if (dare && typeof dare === 'object' && ('event' in dare.course || isTogether(dare))) {
      if (this.duel) putLink(ROOM_LINK + this.duel.code)
      else this.receive(hash)
      return
    }
    putLink()
    if (direct) {
      // 已經在房間裡就留在原地
      if (this.duel) return
      if (this.state.screen !== 'menu' || this.state.duel) this.toMenu()
      this.practise()
      return
    }
    this.receive(hash)
  }
  /** 接受挑戰：到同一條賽道或同一個起點。 */
  accept = () => {
    const { challenge, screen } = this.state
    if (!challenge || screen !== 'menu') return
    // 直接來比賽的人，回首頁時不用再從教學開始
    this.saveWith({ taught: true })
    if (!('event' in challenge.course)) {
      this.go()
      return
    }
    this.toRival(challenge)
  }
  /** 先學一分鐘再比；教完回首頁，挑戰還在。 */
  learnFirst = () => {
    const { duel } = this.state, code = this.doorway
    if (duel?.phase === 'invited') {
      this.hangUp()
      // 連結留在網址上，學到一半重新載入也回得到房間
      putLink(ROOM_LINK + code)
      this.set({ promised: { code, name: duel.from.name } })
      this.go()
      return
    }
    this.postponed = true
    this.goHome()
    this.go()
  }
  /** 先不要比：挑戰收成首頁的小按鈕，之後還找得到。 */
  shelve = () => {
    this.reopened = false
    this.saveWith({ shelved: true })
    this.goHome()
  }
  /** 從首頁的小按鈕重新看收起來的挑戰。 */
  unshelve = () => {
    this.reopened = true
    this.saveWith({ shelved: false })
    this.goHome()
  }
  /** 不比了，刪掉挑戰。 */
  decline = () => {
    this.reopened = false
    this.forgetRival()
    this.saveWith({ challenge: '', shelved: false, tries: 0 })
    this.set({ challenge: null, rival: null })
    if (this.state.screen === 'menu') this.goHome()
    else if (this.state.screen === 'boards') this.equip()
  }
  clearTrouble = () => this.set({ trouble: null })
  /** 自由滑和朋友比時，直接回到起點再比一次。 */
  rematch = () => {
    const { rival, screen } = this.state, start = rival && this.place && startOf(rival, this.place)
    if (!start || this.gates || (screen !== 'playing' && screen !== 'paused')) return
    this.launchRide(start, 'again', this.termsOf(rival))
  }
  /** 直接從起點滑出去。 */
  private launchRide(start: Start, from: Outing['from'], terms = this.usualTerms, entry: Entry | null = null) {
    this.stage.spray.clear()
    this.depart(start, true, terms, entry)
    this.trackRide(from)
    this.resort!.offer()
    this.measure()
    this.set({ screen: 'playing', ride: this.resort!.snapshot() })
  }
  /** 記下開始滑雪場的一趟。 */
  private trackRide(from: Outing['from']) {
    setOff({ mode: this.state.rival ? 'dare' : 'resort', from, board: this.state.save.board, resort: this.place!.id as ResortId, start: this.freeRide!.start.id, lesson: !!this.resort!.lesson })
  }
  /** 記下開始競速的一趟。 */
  private trackRace(from: Outing['from']) {
    const { rival, save: { board } } = this.state, { event } = this
    setOff({ mode: this.opponent ? 'duel' : this.league ? 'league' : rival ? 'dare' : 'gates', from, board, resort: event.resort, event })
  }
  /** 剛滑完一趟：算第幾次挑戰；贏過朋友的話，下次打開就不用再提起。離開以前還是可以繼續比。 */
  private settleDuel(time: number) {
    const { rival } = this.state
    // 和朋友比完一趟，輸贏都算
    if (rival || this.opponent) this.achieve({ duel: 1 })
    if (!rival || this.league) return
    const { challenge, tries } = this.state.save, won = outcome(time, rival.time) === 'won'
    this.set({ tries: challenge ? tries + 1 : null })
    if (challenge) this.saveWith({ tries: tries + 1 })
    if (!won) return
    this.saveWith({ challenge: '', shelved: false, tries: 0 })
    this.set({ challenge: null })
  }

  // ---- 群組每週排名 ----
  /** 正在哪個群組比；還在連線或開群組時是 null。 */
  get league(): League | null { return this.state.league?.phase === 'open' ? this.state.league : null }
  /** 每次換群組或離開就加一，晚到的結果才不會算進來 */
  private leagueVisit = 0
  /** 站上這一週的起點，從哪裡來都一樣。 */
  private toLeague(league: LeagueScene, hash = '') {
    this.toMenu()
    if (hash) putLink(hash)
    this.set({ league, trouble: null })
    this.toCourse(weeklyEvent(weekOf(Date.now())), null)
  }
  /** 打開群組排名：去過的直接去最近那一個，沒有就開新的。 */
  openLeague = () => {
    const [latest] = this.state.save.groups
    if (latest) void this.enterLeague(latest.id)
    else this.newLeague()
  }
  newLeague = () => this.toLeague({ phase: 'new', failed: false })
  /** 開一個群組，接著就站在起點等著揪人。 */
  createLeague = async (name: string) => {
    const clean = cleanName(name), visit = ++this.leagueVisit
    if (!clean) return
    this.set({ league: { phase: 'reading' } })
    try {
      const { found } = await import('../ledger'), group = await within(found(clean), DIAL)
      if (visit === this.leagueVisit) await this.enterLeague(group.id)
    } catch (error) {
      console.error(error)
      if (visit === this.leagueVisit) this.set({ league: { phase: 'new', failed: true } })
    }
  }
  /** 進一個群組：先站上這一週的起點，排名讀到了再出現。 */
  enterLeague = async (id: string) => {
    this.toLeague({ phase: 'reading' }, LEAGUE_LINK + id)
    const visit = ++this.leagueVisit
    try {
      const { visit: look } = await import('../ledger'), found = await within(look(id), DIAL)
      if (visit !== this.leagueVisit) return
      if (!found) {
        this.saveWith({ groups: this.state.save.groups.filter((g) => g.id !== id) })
        this.set({ league: { phase: 'lost', id, missing: true } })
        return
      }
      const { group, week, me, rows, past } = found, before = this.state.save.groups.find((g) => g.id === id)
      // 上一週的頒獎只看一次；第一次來、上一週又沒滑的人不用看
      const crowned = past.length && (before ? before.seen < week - 1 : past.some((m) => m.uid === me)) ? past : null
      this.saveWith({ groups: joined(this.state.save.groups, group, crowned ? before?.seen ?? 0 : week - 1) })
      this.set({ league: { phase: 'open', group, week, me, rows, crowned, climb: null, saved: 'yes' } })
      if (this.state.screen === 'boards') this.greetLeague()
    } catch (error) {
      console.error(error)
      if (visit === this.leagueVisit) this.set({ league: { phase: 'lost', id, missing: false } })
    }
  }
  /** 已經站在起點，排名也讀到了：要追的人站到旁邊，或先頒上一週的獎。 */
  private greetLeague() {
    const { league, gates } = this
    if (!league || !gates) return
    if (league.crowned) {
      gates.crown(league.crowned.slice(0, 3).map(({ run }) => ({ ...run, board: run.board! })))
      return
    }
    this.set({ rival: targetOf(league.rows, league.me)?.run ?? null })
    this.equip()
  }
  /** 看完上一週的頒獎，開始滑這一週的。 */
  leaveCrown = () => {
    const { league } = this
    if (!league?.crowned) return
    this.saveWith({ groups: joined(this.state.save.groups, league.group, league.week - 1) })
    this.patchLeague({ crowned: null })
    this.lineUp(false)
    this.greetLeague()
  }
  private patchLeague(patch: Partial<League>) { if (this.league) this.set({ league: { ...this.league, phase: 'open', ...patch } }) }
  /** 追的是第幾名，寫在影子的名牌上。 */
  private get targetTag() {
    const { league } = this, target = league && this.state.rival && targetOf(league.rows, league.me)
    return target ? say.league.tag(league.rows.indexOf(target) + 1, target.run.name) : undefined
  }
  /** 剛滑完一趟：名次馬上算好，再存進資料庫。 */
  private rankRun() {
    const { league, thisRun: run } = this
    if (!league) return
    if (!run) {
      this.patchLeague({ climb: null })
      return
    }
    const before = league.rows, rows = addRun(before, league.me, run)
    this.patchLeague({ rows, climb: climbOf(before, rows, league.me), saved: 'sending' })
    this.before = before
    void this.postRun(before)
  }
  /** 滑這一趟以前的排名 */
  private before: Member[] = []
  /** 存進群組，再看一次最新的排名：滑的時候別人可能也滑了。 */
  private async postRun(before: Member[]) {
    const { league } = this, visit = this.leagueVisit
    if (!league) return
    const { group: { id }, week, me, rows } = league, mine = rows.find((m) => m.uid === me)!
    try {
      const { post, visit: look } = await import('../ledger')
      await within(post(id, week, mine), DIAL)
      if (visit !== this.leagueVisit || this.league?.week !== week) return
      // 存的時候又滑完一趟的話，由那一趟接著更新
      if (this.league.rows.find((m) => m.uid === me) !== mine) return
      this.patchLeague({ saved: 'yes' })
      const fresh = await within(look(id), DIAL)
      if (visit !== this.leagueVisit || !this.league || this.league.rows.find((m) => m.uid === me) !== mine || fresh?.week !== week) return
      const now = [...fresh.rows.filter((m) => m.uid !== me), mine].sort(faster)
      this.patchLeague({ rows: now, climb: this.league.climb && climbOf(before, now, me) })
    } catch (error) {
      console.error(error)
      if (visit === this.leagueVisit && this.league?.saved === 'sending') this.patchLeague({ saved: 'failed' })
    }
  }
  /** 剛剛沒存進去，再試一次。 */
  repost = () => {
    if (!this.league) return
    this.patchLeague({ saved: 'sending' })
    void this.postRun(this.before)
  }
  /** 換星期了：剛剛的排名已經結束，重新打開就會看到頒獎和新的賽道。 */
  private get overdue() { return !!this.league && this.league.week !== weekOf(Date.now()) }
  /** 這一週還剩幾天，今天也算。 */
  get daysLeft() { return daysLeft(Date.now()) }
  private leaveLeague() {
    this.leagueVisit++
    if (findGroup(location.hash)) putLink()
    if (this.state.league) this.set({ league: null })
  }

  // ---- 雙人對戰 ----
  /** 這個版本能不能對戰。 */
  get duels() { return DUELS }
  /** 能不能登入帳號。 */
  get accounts() { return ACCOUNTS }
  /** 是從朋友的連結來的，不是自己開的房間 */
  get visiting() { return !!this.doorway }
  private get gear(): Gear {
    const { name, outfit, board } = this.state.save
    return { name, outfit, board, stance: this.stance }
  }
  /** 連線並做一件事；中途離開的話，結果就不要了。 */
  private async dial<T>(act: (wire: Wire) => Promise<T>, then: (result: T) => void, unwanted?: (result: T) => void) {
    const visit = ++this.visitNumber
    this.set({ duel: { phase: 'joining' } })
    try {
      this.wire ??= import('../line').then(({ connect }) => connect())
      const result = await within(this.wire.then(act), DIAL)
      if (visit === this.visitNumber) then(result)
      else unwanted?.(result)
    } catch (error) {
      if (!(error instanceof DuelError)) {
        console.error(error)
        this.wire = null
      }
      if (visit === this.visitNumber) this.set({ duel: { phase: 'trouble', trouble: error instanceof DuelError ? error.trouble : 'offline' } })
    }
  }
  /** 打開房間的連結：先看是誰、比哪條賽道。 */
  private knock(code: string) {
    this.toMenu()
    this.doorway = code
    putLink(ROOM_LINK + code)
    void this.dial(async (wire) => ({ room: await peek(wire, code), me: wire.me }), ({ room, me }) => {
      const mine = room.host === me
      this.set({ duel: { phase: 'invited', from: room.players.get(room.host) ?? { ...this.gear, name: SOMEONE }, event: room.event } })
      // 自己開的房間不用再問，直接回去
      if (mine) this.joinDuel()
      else arriveBy('duel')
    })
  }
  /** 開一個房間，比現在選的賽道。 */
  openDuel = () => {
    if (this.state.screen !== 'boards' || this.duel) return
    this.stage.audio.unlock()
    this.dropGoal()
    this.forgetRival()
    this.set({ rival: null, brief: false, leaving: false })
    void this.dial((wire) => openRoom(wire, this.event, this.gear), this.moveIn, (duel) => duel.leave())
  }
  /** 加入朋友的房間，再去準備雪場。 */
  joinDuel = () => {
    const { duel, screen } = this.state
    if (duel?.phase !== 'invited' || screen !== 'menu') return
    this.saveWith({ taught: true })
    this.set({ rival: null, brief: false })
    this.event = duel.event
    void this.dial((wire) => enterRoom(wire, this.doorway, this.gear), this.moveIn, (room) => room.leave())
    this.travel(duel.event.resort, this.openBoards)
  }
  private moveIn = (duel: Duel) => {
    this.duel = duel
    putLink(ROOM_LINK + duel.code)
    this.set({ brief: false })
    // 連線的時候可能換了雪板
    duel.dress(this.gear)
    if (this.state.screen === 'boards') this.equip()
    this.tellRoom()
  }
  private tellRoom(patch: { menu?: boolean; early?: boolean; banter?: Banter | null } = {}) {
    const { duel } = this.state, before = duel?.phase === 'room' ? duel : { menu: false, early: false, banter: null }
    if (this.duel) this.set({ duel: { phase: 'room', menu: before.menu, early: before.early, banter: before.banter, ...patch, room: this.duel.snapshot() } })
  }
  setReady = (ready: boolean) => {
    this.stage.audio.unlock()
    this.duel?.setReady(ready)
  }
  /** 名字寫好了，讓房間裡的人看到。 */
  tellName = () => this.duel?.dress(this.gear)
  /** 離開房間；還在選雪板的話就留在原地自己練習。 */
  leaveDuel = () => {
    const { screen } = this.state, here = screen === 'boards' || screen === 'over' || screen === 'playing'
    this.hangUp()
    if (here && this.gates) {
      this.set({ screen: 'over' })
      this.openBoards()
    }
  }
  /** 朋友一直沒來：關掉房間，先滑一趟，滑完再把紀錄傳給他。 */
  goAhead = () => {
    this.leaveDuel()
    this.set({ leaving: true })
    this.launch()
  }
  /** 學完了，去朋友的房間。 */
  keepPromise = () => this.toMenu()
  private hangUp() {
    this.visitNumber++
    this.duel?.leave()
    this.duel = this.opponent = null
    this.doorway = ''
    if (findRoom(location.hash)) putLink()
    if (this.state.duel) this.set({ duel: null })
  }
  /** 這一場不比了，回到房間。 */
  giveUp = () => {
    this.duel?.giveUp()
    this.backToRoom()
  }
  backToRoom = () => {
    if (!this.duel) return
    this.tellRoom({ menu: false, early: false })
    this.set({ screen: 'over' })
    this.openBoards()
  }
  /** 不等對方滑完，先看自己的成績。 */
  stopWaiting = () => this.tellRoom({ early: true })
  /** 正在對戰，遊戲不能停。 */
  private get dueling() { return !!this.opponent && this.state.screen === 'playing' }
  private get duelMenu() { return this.state.duel?.phase === 'room' && this.state.duel.menu }

  /** 每一幀看看房間：該出發了就站上起點，再一起倒數。raw 是真的過了幾秒。 */
  private tickDuel(raw: number) {
    const { duel, gates } = this
    if (!duel) return
    duel.tick(raw)
    const { screen } = this.state
    if (duel.call !== null && gates && (screen === 'boards' || screen === 'over')) {
      const { start } = gates.track, at = duel.call
      const opponent = duel.begin({ x: start.x, z: start.z, heading: gates.rider.sim.heading })
      if (opponent) {
        this.opponent = { ...opponent, splits: () => duel.theirSplits }
        // 時間對不準的話，也不要讓人站著一直等
        this.setOffAt = Math.min(at - COUNT_IN * 1000, duel.now + PATIENCE)
        this.lineUp(false)
        this.trackRace(screen === 'boards' ? 'entry' : 'again')
        this.set({ screen: 'playing' })
        this.shouted = -1
        this.tellRoom({ menu: false, early: false, banter: null })
      }
    }
    if (screen === 'over') this.award()
    if (this.shouting > 0 && (this.shouting -= raw) <= 0) this.tellRoom({ banter: null })
    this.duelClock += raw
    if (this.duelClock > HUD_INTERVAL) {
      this.duelClock = 0
      const { duel: scene } = this.state, room = duel.snapshot()
      if (scene?.phase === 'room' && JSON.stringify(scene.room) !== JSON.stringify(room)) this.tellRoom()
    }
  }
  /** 兩個人都有結果了，開始頒獎。自己棄權時不頒。 */
  private award() {
    const { duel, gates } = this, { rival, tries } = this.state
    if (!gates || gates.awarding || !gates.lastResult) return
    if (!duel) {
      // 群組裡沒有人可以追（第一個滑，或已經是第一名）：自己站上台
      if (!rival && this.league?.climb) gates.award(this.gear, this.gear, null, this.gear)
      if (!rival) return
      const { record } = gates.lastResult, won = record.time <= rival.time, me = this.gear, friend: Gear = { ...rival, board: rival.board! }
      gates.award(won ? me : friend, won ? friend : me, storyOf(record, rival, tries ?? 0), me)
      return
    }
    const { match } = duel.snapshot()
    if (!match?.settled || !match.mine || match.out === 'me') return
    const { mine, theirs, friend } = match, won = !theirs || mine.time <= theirs.time
    const me = this.gear, winner = won ? me : friend, loser = won ? friend : me
    // 平手時兩支手機都把房主放在右邊，畫面才會一樣
    const flip = theirs?.time === mine.time && !duel.snapshot().hosting
    gates.award(flip ? loser : winner, flip ? winner : loser, theirs && storyOf(mine, theirs, match.n), me)
  }
  /** 在頒獎台上原地試穿朋友那一套；沒有離開，所以房間還在。null 是換回自己的。 */
  tryHere = (outfit: string | null) => {
    if (!this.gates?.awarding) return
    this.stage.audio.unlock()
    this.set({ fitting: outfit && findOutfit(outfit).id })
    this.gates.dress(outfit ?? this.state.save.outfit, !!outfit)
  }
  /** 就穿頒獎台上試的這一套；還沒有的用金幣買。 */
  keepHere = () => {
    const { fitting, save } = this.state
    if (!fitting || !save.owned.includes(fitting) && save.coins < findOutfit(fitting).price) return
    this.set({ fitting: null })
    this.chooseOutfit(fitting)
    this.gates?.dress(fitting, false)
    // 房間裡的朋友，下一場會看到新的樣子
    this.duel?.dress(this.gear)
  }
  /** 介面量好剩下的地方，頒獎台就放進去。回傳兩個人在畫面上的哪裡；還沒開始頒獎是 null。 */
  frameStage = (frame: Frame) => this.gates?.frameStage(frame) ?? null
  /** 拍一張頒獎照貼到新的畫布上，frame 是照片多大、人放在哪裡；放大 ratio 倍來拍。畫面馬上換回來，看不出來。 */
  photograph(frame: Frame, ratio: number) {
    const { gates } = this
    if (!gates?.awarding) return null
    let places: Places | null = null
    const sheet = this.develop(frame, ratio, () => { places = gates.photograph(this.renderer, this.stage.scene, this.atmosphere, this.snowfall, frame) })
    return { sheet, places: places! as Places }
  }
  /** 拍一張剛剛那一趟過門時的樣子，人在照片的右邊。還沒過門是 null。 */
  photographRun(size: { width: number; height: number }, ratio: number) {
    const { gates } = this
    if (!gates?.lastResult) return null
    let taken = false
    const sheet = this.develop(size, ratio, () => { taken = gates.snap(this.renderer, this.stage.scene, this.atmosphere, this.snowfall, size) })
    return taken ? sheet : null
  }
  /** 把畫布暫時換成照片的大小，拍好貼到新的畫布上，再換回來。 */
  private develop(frame: { width: number; height: number }, ratio: number, shoot: () => void) {
    const { renderer } = this
    renderer.setPixelRatio(ratio)
    renderer.setSize(frame.width, frame.height, false)
    shoot()
    const sheet = Object.assign(document.createElement('canvas'), { width: frame.width * ratio, height: frame.height * ratio })
    sheet.getContext('2d')!.drawImage(renderer.domElement, 0, 0)
    this.resize()
    this.draw()
    return sheet
  }
  private duelClock = 0
  /** 上次超車是在第幾門，以及那句話還要留幾秒 */
  private shouted = -1
  private shouting = 0
  /** 有人超車就讓兩個人各說一句；滑完以後不說。 */
  private shout(gates: GateMode) {
    const { sim } = gates.rider, { duel } = this, theirs = duel ? duel.theirSplits : this.state.rival!.splits
    const overtake = sim.finished ? null : lastOvertake(sim.splits, theirs, gates.track.gates.length)
    if (!overtake || overtake.gate === this.shouted || duel?.snapshot().match?.out) return
    this.shouted = overtake.gate
    this.shouting = SHOUT
    this.stage.audio.overtake(overtake.mine)
    if (duel) this.tellRoom({ banter: banterOf(overtake, duel.heat) })
    else this.set({ banter: banterOf(overtake, this.state.save.tries + 1) })
  }
  /** 對戰什麼時候開始倒數（毫秒，兩邊共用的時間） */
  private setOffAt = 0
  /** 對戰時推進遊戲：時間一直走，畫面停住的部分算進成績。 */
  private advanceDuel(gates: GateMode, raw: number) {
    const { sim } = gates.rider, duel = this.duel!
    const lost = Math.max(0, raw - DUEL_STEP)
    if (sim.waiting) {
      const late = (duel.now - this.setOffAt) / 1000
      if (late >= 0) {
        gates.go()
        // 晚了多少就少倒數多少，兩邊才會同時出發
        sim.fallBehind(late)
      }
    } else if (lost) sim.fallBehind(lost)
    this.advance(Math.min(raw, DUEL_STEP))
    if (this.duel && !sim.waiting && !sim.countdown) {
      const { x, z, y, speed, splits, marks, missed, finished } = sim
      duel.report(raw, { x, z, speed, lift: y - gates.track.resort.heightAt(x, z), splits, marks, missed, finished })
      this.shout(gates)
    }
  }

  // ---- 傳給朋友 ----
  /** 現在的起點，成績和影子存在哪個鍵。 */
  private get key() {
    const { start, crowd } = this.freeRide!
    return recordKey(start.id, !!crowd)
  }
  /** 雪場現在的起點有一趟可以傳給朋友。 */
  get canShare() { return !this.freeRide?.midway && !!this.state.save.ghosts[this.key] }
  /** 打開分享視窗，傳的是最快的那一趟。 */
  share = () => {
    const sharing = this.recall(this.key)
    if (!sharing) return
    this.stage.audio.ambience(0, 0, 0)
    this.skiers.forEach((r) => r.release())
    this.set({ sharing })
  }
  closeShare = () => {
    this.stage.audio.unlock()
    this.set({ sharing: null })
  }
  /** 剛滑完的這一趟，可以傳給朋友挑戰；滑太久沒有留下路線是 null。 */
  get thisRun(): Challenge | null { return this.lastRun && { ...this.lastRun, name: this.state.save.name } }
  private lastRun: Challenge | null = null
  /** 打開分享視窗，傳的是剛滑完的這一趟。 */
  shareThisRun = () => this.set({ sharing: this.thisRun })
  setName = (name: string) => this.saveWith({ name: cleanName(name) })

  // ---- 操作 ----
  /** 在雪崩山路出發；滑完時再呼叫就是重來一趟。 */
  start = () => {
    if (this.state.screen !== 'road' && this.state.screen !== 'over') return
    this.stage.audio.unlock()
    this.staged = null
    const again = this.state.screen === 'over'
    if (again) this.prepare()
    for (const r of this.riders) {
      r.release()
      r.startFromFront(!!this.race)
    }
    this.pushHud()
    this.measure()
    this.set({ screen: 'playing', result: null, raceResult: null })
    if (this.race) this.stage.audio.tick()
    setOff({ mode: this.race ? 'duo' : 'road', from: again ? 'again' : 'entry', board: this.state.save.board })
  }
  pause = () => this.halt(false)
  /** 滑到一半按右上角的設定：停下來直接打開設定，關掉以後是暫停的畫面。 */
  adjust = () => this.halt(true)
  /** 這次停下來是為了打開設定 */
  tuning = false
  private halt(tuning: boolean) {
    if (this.dueling) {
      this.skiers.forEach((r) => r.release())
      this.tellRoom({ menu: true })
      return
    }
    if (this.state.screen !== 'playing' || this.state.sharing || (!this.away && this.sim.over)) return
    this.tuning = tuning
    this.stage.audio.ambience(0, 0, 0)
    this.skiers.forEach((r) => r.release())
    this.glancing = this.dotted && !!this.sharedRun
    if (this.glancing) this.saveWith({ glances: this.state.save.glances + 1 })
    this.set({ screen: 'paused' })
  }
  resume = () => {
    if (this.duelMenu) {
      this.stage.audio.unlock()
      this.tellRoom({ menu: false })
    }
    if (this.state.screen !== 'paused') return
    // 手機切到別的 App 再回來，聲音要重新打開
    this.stage.audio.unlock()
    this.set({ screen: 'playing' })
  }
  /** 從暫停的地方回到這一趟的起點，重新滑。 */
  restart = () => {
    if (this.state.screen !== 'paused' || !this.away || this.gates) return
    const { entry } = this.resort!
    if (this.state.rival) this.rematch()
    else if (entry) this.launchRide(entry.start, 'again', this.usualTerms, entry)
    else this.ride()
  }
  toMenu = () => {
    const { promised } = this.state
    this.announce('menu')
    this.hangUp()
    this.leaveLeague()
    this.set({ promised: null, sign: false, wood: null })
    this.dropGoal()
    this.forgetRival()
    this.endGlide()
    if (!this.state.invite) this.clearInvite()
    if (!this.away) this.bank()
    this.gates?.dispose()
    this.gates = null
    this.stage.audio.ambience(0, 0, 0)
    this.set({ screen: 'menu', result: null, raceResult: null, ride: null, gate: null, gateResult: null, rival: null, sharing: null, fitting: null, banter: null, leaving: false })
    this.goHome()
    if (!this.state.account.safe) this.keeper.save()
    // 學完了回首頁，就接著看朋友的邀請；還沒學完就離開的也是，才不會找不到
    if (promised) this.knock(promised.code)
  }

  // ---- 首頁 ----
  get home() { return this.state.invite?.resort ?? homeOf(this.state.save, this.invitation) }
  private goHome() {
    // 教學上完了，換朋友的挑戰
    if (this.state.save.taught) this.postponed = false
    this.set({ scenic: false, loading: 0 })
    this.stageHome()
  }
  private entered = false
  /** 讓玩家站在要出發的地方當首頁的背景。雪場還沒準備好就什麼都不做，由 frame 接著準備。fresh 是換一批人。 */
  private stageHome(fresh = true) {
    const ready = this.shelf.take(this.home)
    if (!ready) return
    this.enter(ready)
    const { invitation } = this, { invite } = this.state, { resort } = ready, lesson = !invitation && !this.state.save.taught
    if (invite) {
      this.slideIn(ready, invite)
      return
    }
    // 朋友的挑戰如果是自由滑，就先站在同一個起點
    if (invitation && 'resort' in invitation.course) {
      const start = startOf(invitation, resort)
      if (!start) {
        this.set({ trouble: 'gone' })
        this.decline()
        return
      }
      this.depart(start, true, this.termsOf(invitation))
    } else if (lesson) this.depart(resort.starts.find((s) => s.id === LESSON.start)!, true, { ...this.usualTerms, crowd: 'empty' })
    else this.depart(this.usual(resort), fresh)
    // 朋友在等的時候站的是自己，其他時候是小甯來邀請
    ready.wait(lesson, !invitation && !this.state.duel)
    // 打開遊戲第一次看到首頁時才演開場；朋友在等的、不想看到動畫的就不演
    if (!this.entered && !invitation && !this.state.duel && !matchMedia('(prefers-reduced-motion: reduce)').matches) ready.enter()
    this.entered = true
    this.measure()
    this.advanceHome(ready, 0)
    // 第一次畫會久一點，趁縮圖還蓋著時先畫好
    this.draw()
    this.set({ scenic: true })
  }
  private advanceHome(resort: ResortMode, dt: number) {
    resort.idle(dt, this.time)
    this.stage.spray.update(dt)
  }
  /** 從首頁直接滑出去；雪山還沒準備好就先顯示載入畫面。 */
  go = () => {
    if (this.state.screen !== 'menu') return
    this.stage.audio.unlock()
    const setOff = () => {
      const resort = this.resort!
      this.saveWith(resort.lesson ? { mode: 'resort' } : { mode: 'resort', resort: this.home, start: this.freeRide!.start.id })
      resort.setOff()
      this.trackRide('home')
      this.set({ screen: 'playing', ride: resort.snapshot() })
    }
    if (this.state.scenic) setOff()
    else this.travel(this.home, () => {
      this.stageHome()
      if (this.state.scenic) setOff()
      else this.set({ screen: 'menu' })
    })
  }
  /** 會玩的人可以跳過教學；想再看一次也可以。 */
  setTaught = (taught: boolean) => {
    this.saveWith({ taught })
    if (this.state.screen === 'menu') this.goHome()
  }
  /** 從首頁去即時對戰和競速練習的起點。滑過的人直接看到今天的賽道，第一次來的人從固定的那條開始，用最適合的板。 */
  practise = () => {
    if (this.state.screen !== 'menu') return
    this.toCourse(courseOf(this.state.save, this.today), null)
  }
  private toCourse(event: RaceEvent, goal: CourseInvite | null, rival: Challenge | null = null) {
    this.event = event
    const { save } = this.state
    if (!this.seasoned) this.saveWith(takeBoard(save, NATURAL[sportOf(save.board)][this.event.kind]))
    this.set({ rival, goal, brief: !this.seasoned })
    this.travel(this.event.resort, this.openBoards)
  }
  /** 滑完競速練習，直接找朋友比同一條賽道。 */
  findFriend = () => {
    this.openBoards()
    this.openDuel()
  }
  /** 第一次來的人想自己選賽道、雪板和天色。 */
  showChoices = () => this.set({ brief: false })
  /** 雪崩山路的入口：選一個人送貨或兩個人比賽。 */
  openRoad = () => {
    // 兩個人比賽要用鍵盤
    if (this.state.save.mode !== 'duo' || this.state.touch) this.saveWith({ mode: 'solo' })
    this.toRoad('road')
  }
  openCloset = () => {
    const { screen } = this.state
    // 滑完雪崩山路來換衣服的，穿好了接著滑
    this.closetFrom = screen === 'profile' ? 'profile' : screen === 'over' ? 'road' : 'menu'
    this.novel = unseen(this.state.save).map((o) => o.id)
    this.toRoad('closet')
    if (this.novel.length) this.saveWith({ viewed: [...this.state.save.viewed, ...this.novel] })
  }
  /** 更衣室裡還沒看過的新造型，這次打開時標著「新」 */
  novel: readonly string[] = []
  /** 更衣室的卡片用的照片：每一套各拍一張，由左到右排成一排。拍過就留著。 */
  faces = ''
  private photographFaces(room: ClosetView) {
    const { renderer, stage: { scene }, atmosphere, riders: [rider] } = this, { width, height } = FACE
    const camera = new THREE.PerspectiveCamera(25, width / height, 0.1, 60)
    rider.skier.root.visible = rider.world.visible = this.avalanche.visible = this.snowfall.visible = false
    this.at.set(rider.sim.x, rider.sim.y, rider.sim.z)
    atmosphere.update(themeAt(0), this.at, camera, this.time, 0)
    this.faces = this.develop({ width: width * OUTFITS.length, height }, 2, () => {
      renderer.setScissorTest(true)
      room.portraits(OUTFITS, camera, (i) => {
        renderer.setViewport(i * width, 0, width, height)
        renderer.setScissor(i * width, 0, width, height)
        renderer.render(scene, camera)
      })
    }).toDataURL('image/jpeg', 0.86)
    rider.skier.root.visible = true
    this.dress()
  }
  /** 在更衣室轉身；by 是多少弧度。 */
  turnFigure = (by: number) => this.riders[0].turn(by)
  /** 點了更衣室的哪裡（像素）：點到站在後面的人，就試穿他那一套。 */
  tapCloset = (x: number, y: number) => {
    const { room, camera } = this.riders[0], id = room?.hit(camera, (x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2)
    if (id) this.tryOn(id)
  }
  /** 首頁的人在畫面上的哪裡（像素）：正中間、頭頂、腳底和半個身體寬。看不到時是 null。 */
  get figure() {
    if (!this.away || !this.resort || !this.state.scenic || this.resort.rider.entering) return null
    const { camera, skier: { root } } = this.resort.rider, seen = (y: number) => this.at.copy(root.position).setY(root.position.y + y).project(camera).clone()
    const feet = seen(0), head = seen(2.5)
    if (feet.z > 1 || Math.abs(feet.x) > 1) return null
    const px = (v: number) => ((v + 1) / 2) * innerWidth, py = (v: number) => ((1 - v) / 2) * innerHeight
    return { x: px(feet.x), top: py(head.y), bottom: py(feet.y), half: (py(feet.y) - py(head.y)) * 0.3 }
  }
  /** 小甯說的話要放在畫面上的哪裡（像素），尖角朝下對著她的頭；沒有說話是 null。 */
  get speech(): { line: 'invite' | 'again' | 'follow' | 'bye' | Change; x: number; y: number } | null {
    const { resort, state: { screen, save } } = this
    if (!resort || !this.away || this.gates) return null
    if (screen === 'menu') {
      const at = resort.rider.hosted ? this.figure : null
      return at && { line: this.remark && this.time < this.remark.until ? this.remark.line : save.taught ? 'again' : 'invite', x: at.x, y: at.top }
    }
    return screen === 'playing' ? resort.spoken : null
  }
  /** 首頁的衣架在畫面上哪裡（像素），x、rail 是下面那根橫桿的正中間；沒有擺出來是 null。 */
  get stall() {
    return this.outline(this.resort?.rider.stall, RACK)
  }
  /** 插在首頁雪地上的板子在畫面上哪裡，x、rail 是掛按鈕的地方。 */
  get planted() { return this.outline(this.resort?.rider.spare, STAND) }
  private outline(thing: THREE.Object3D | null | undefined, { half, high, low }: typeof RACK) {
    if (!thing || !this.state.scenic) return null
    const { camera } = this.resort!.rider
    const ends = [[0, low], [-half, 0], [half, 0], [-half, high], [half, high]].map(([x, y]) => this.at.set(x, y, 0).applyAxisAngle(UP, thing.rotation.y).add(thing.position).project(camera).clone())
    if (ends.some((p) => p.z > 1)) return null
    const xs = ends.map((p) => ((p.x + 1) / 2) * innerWidth), ys = ends.map((p) => ((1 - p.y) / 2) * innerHeight)
    return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys), x: xs[0], rail: ys[0] }
  }
  /** 擺出首頁的衣架和另一種板子（swap），或縮回雪裡。 */
  hangRack = (out: boolean, small = false, swap = false) => this.resort?.rider.hang(out, small, swap)
  /** 在首頁換了天色、人潮或板子，小甯接著說的那一句 */
  private remark: { line: Change; until: number } | null = null
  /** 首頁的天色、人潮和板子都是點一下換下一種，小甯說換成了什麼。 */
  nextSky = () => {
    const sky = after(THEMES.map((t) => t.id), this.state.save.sky)
    this.setSky(sky)
    this.comment(sky)
  }
  nextCrowd = () => {
    const crowd = after(CROWD_LEVELS, this.state.save.crowd)
    this.setCrowd(crowd)
    this.comment(crowd)
  }
  swapSport = () => {
    const sport = sportOf(this.state.save.spare)
    this.setSport(sport)
    this.comment(sport)
  }
  private comment(line: Change) { this.remark = { line, until: this.time + REMARK } }
  leaveCloset = () => (this.closetFrom === 'profile' ? this.openProfile() : this.closetFrom === 'road' ? this.openRoad() : this.toMenu())
  /** 「滑雪護照」：滑雪護照、成績、帳號和設定。 */
  openProfile = () => this.toRoad('profile')
  /** 回到山路的起點，站在拱門前面。 */
  private toRoad(screen: Scene) {
    this.stage.audio.unlock()
    this.announce(screen)
    if (this.away) this.leaveResort()
    else this.bank()
    this.stage.audio.ambience(0, 0, 0)
    this.set({ fitting: null })
    this.staged = screen
    this.prepare()
    const { room } = this.riders[0]
    if (room && !this.faces) this.photographFaces(room)
    this.set({ screen, result: null, raceResult: null, ride: null, gate: null, gateResult: null, rival: null })
    // 第一次畫會久一點，趁前一個畫面還在時先畫好
    this.advance(0)
    this.draw()
  }

  // ---- 真實雪場 ----
  /** 雪場列表。上次去的那座會趁這時候先準備。 */
  openResorts = () => {
    if (this.state.screen !== 'menu' && this.state.screen !== 'map') return
    this.stage.audio.unlock()
    this.listed = 0
    this.fromMap = this.state.screen === 'map'
    this.set({ screen: 'resorts', ride: null })
  }
  /** 雪場列表的返回會回到地圖，不是首頁。 */
  get backToMap() { return this.fromMap }
  /** 沒有換雪場，回到原本的畫面。 */
  leaveResorts = () => (this.fromMap ? this.openMap() : this.toMenu())
  /** 從列表選一座雪場；還沒準備好就先顯示載入畫面。 */
  chooseResort = (id: ResortId) => {
    if (this.state.screen !== 'resorts') return
    this.saveWith({ resort: id })
    this.travel(id, this.openMap)
  }
  /** 滑完一趟，拿一張票去別座雪場：直接在最有名的那條滑，不經過地圖。 */
  useTicket = (id: ResortId) => {
    if (!this.asking) return
    const ticket = ticketTo(id)
    this.resort!.rider.release()
    this.set({ screen: 'paused', wood: null })
    this.saveWith({ mode: 'resort', resort: id, taught: true })
    this.clearInvite()
    this.travel(id, () => {
      const ready = this.shelf.take(id)!, entry = tripOf(ready.resort, ticket)
      this.enter(ready)
      if (ticket.sky) ready.sky = ticket.sky
      this.saveWith({ start: entry.start.id })
      this.launchRide(entry.start, 'ticket', this.usualTerms, entry)
    })
  }
  /** 從「滑雪護照」直接去滑一個起點。 */
  rideFrom = (resort: ResortId, start: string) => {
    if (this.state.screen !== 'profile') return
    this.saveWith({ mode: 'resort', resort, start })
    this.set({ wood: null })
    this.travel(resort, () => {
      this.enter(this.shelf.take(resort)!)
      this.ride()
    })
  }
  /** 從「滑雪護照」去拿一枚徽章：到最容易拿到的地方。 */
  goFor = (id: MedalId) => {
    if (this.state.screen !== 'profile') return
    const { save } = this.state, pages = passport(save.times)
    if (id === 'clean' || id === 'duel') this.toCourse(courseOf(save, this.today), null)
    else if (id === 'daily') this.toCourse(dailyEvent(this.today), null)
    else if (id === 'soak') this.rideFrom('naeba', HOTEL_START)
    else if (id === 'shrine') {
      this.saveWith({ resort: 'nekoma' })
      this.travel('nekoma', () => {
        this.openMap()
        this.chooseWood(SHRINE.grove)
      })
    } else {
      // 要新起點的去還沒滑過的（整座滑遍去說明寫的那一座）；其他的在上次那裡就做得到
      const near = id === 'whole' && progress(save, MEDALS.find((m) => m.id === id)!)?.resort
      const fresh = id === 'tour' ? pages.filter((p) => !p.done) : near ? pages.filter((p) => p.resort.id === near) : pages, next = nextStamp(fresh, save.resort)
      const stay = ['first', 'tour', 'whole'].includes(id) ? null : pages.find((p) => p.resort.id === save.resort)!.stamps.find((s) => s.start === save.start)
      if (stay || !next) this.rideFrom(save.resort, (stay ?? pages.find((p) => p.resort.id === save.resort)!.stamps[0]).start)
      else this.rideFrom(next.resort.id, next.stamp.start)
    }
  }
  /** 前往一座雪場，準備好了再做 arrive；要等的話先顯示載入畫面。 */
  private travel(id: ResortId, arrive: () => void) {
    this.stage.audio.unlock()
    if (this.shelf.take(id)) {
      arrive()
      return
    }
    this.covered = false
    this.arrive = arrive
    this.set({ screen: 'loading', bound: id, loading: this.shelf.work(id, 0) })
  }
  /** 換到雪場的舞台。 */
  private enter(ready: ResortMode) {
    const { audio, spray } = this.stage
    audio.ambience(0, 0, 0)
    if (this.resort !== ready) this.resort?.hide()
    this.resort = ready
    ready.sky = this.state.save.sky
    ready.sparse = this.levels[this.pace.level].sparse
    this.dress()
    const { resort } = ready
    spray.ground = (x, z) => resort.heightAt(x, z)
    if (!this.away) {
      this.away = true
      this.pool.forEach((r) => r.bench())
      this.avalanche.visible = false
      this.atmosphere.enter(true)
    }
    spray.clear()
  }
  /** 顯示整座雪場，選從哪裡滑下去。雪場要先準備好。 */
  openMap = () => {
    const { resort: id } = this.state.save
    const ready = this.shelf.take(id)
    // 滑到一半要先暫停；滑完一趟在選接下來去哪裡時，可以直接打開
    if ((this.state.screen === 'playing' && !this.state.ride?.onward) || !ready) return
    this.announce('map')
    this.skiers.forEach((r) => r.release())
    this.enter(ready)
    ready.showMap()
    this.saveWith({ mode: 'resort', start: this.usual(ready.resort).id })
    if (!ready.resort.special(this.state.wood)) this.set({ wood: null })
    this.set({ screen: 'map', ride: null, rival: null })
    // 第一次畫會久一點，趁列表或載入畫面還在時先畫好，才不會露出前一個場景
    this.draw()
  }
  /** 上次選的起點；在這座雪場還沒選過，就從有初級道的地方出發。 */
  private usual({ starts, gentlest }: Resort) { return starts.find((s) => s.id === this.state.save.start) ?? starts.find((s) => s.id === LESSON.start) ?? gentlest }
  chooseStart = (start: string) => {
    this.saveWith({ start })
    this.set({ wood: null })
  }
  /** 選起點時改挑一片樹林區或一條 PARK，起點換成過去最近的那一站；null 是回去挑起點。 */
  chooseWood = (ja: string | null) => {
    const into = this.place?.special(ja), way = into && this.place!.wayInto(into)
    if (way) this.saveWith({ start: way.start.id })
    this.set({ wood: way ? into.ja : null })
  }
  /** 從選好的起點出發；暫停時再呼叫一次就是重滑。 */
  ride = () => {
    const start = this.place?.starts.find((s) => s.id === this.state.save.start)
    if (!this.resort || !start || this.state.screen === 'playing') return
    // 會自己選起點了，就不用再從教學開始
    if (!this.state.save.taught) this.saveWith({ taught: true })
    const { wood, screen } = this.state, into = this.place!.special(wood), way = into && this.place!.wayInto(into)
    const from = screen === 'paused' ? 'again' : screen === 'map' ? 'map' : 'passport'
    if (way) this.launchRide(way.start, from, this.usualTerms, { ...way, into })
    else this.launchRide(start, from)
  }
  /** 平常照玩家的設定。 */
  private get usualTerms(): Terms {
    return { stance: this.stance, crowd: this.state.save.crowd, rival: null }
  }
  /** 現在滑單板的話，是哪隻腳在前；滑雙板是 null。 */
  private get stance() { return stanceOn(this.state.save.board, this.state.save.stance) }
  /** 和朋友比時，有沒有人照對方的才公平；玩家自己的設定不變。 */
  private termsOf(rival: Challenge): Terms {
    const { crowd } = this.state.save, crowded = 'resort' in rival.course && rival.course.crowded
    return { stance: this.stance, crowd: !crowded ? 'empty' : crowd === 'empty' ? 'normal' : crowd, rival }
  }
  /** fresh 代表從地圖或首頁出發，雪場裡換一批人；搭車上山接著滑則還是同一批。entry 是指定站在哪條雪道的入口；從中途開始的沒有紀錄可以比。 */
  private depart(start: Start, fresh: boolean, { stance, crowd, rival }: Terms = this.usualTerms, entry: Entry | null = null) {
    const { jumpMode, traces, times, farthest, finds } = this.state.save, { resort } = this.resort!
    if (!entry || entry !== this.company?.entry) this.company = null
    const mate = this.company?.run ?? null
    this.tour = null
    // 一起滑時不放人，朋友才不會從別人身上穿過去
    if (mate) crowd = 'empty'
    const key = recordKey(start.id, crowd !== 'empty'), own = !entry?.midway, trace = own ? traces[key] : undefined
    // 舊存檔只有最佳時間、沒有分段時間，這時先和上一趟比
    const other: Rival | null = rival ? { trace: traceOf(rival.route, rival.time, resort), name: rival.name }
      : trace ? { trace, name: isBest(trace, times[key]) ? say.names.best : say.names.last } : null
    // 自己的影子只在競速練習，風景留給想慢慢滑的人
    this.resort!.lead = rival?.route ?? null
    this.endGlide()
    if (!entry || entry.into) this.clearInvite()
    this.resort!.entry = entry
    this.resort!.begin(start, stance, jumpMode, crowd, fresh, other, mate ? { ...mate, together: true, halts: resort.toFinish(mate.route.x.at(-1)!, mate.route.z.at(-1)!).gap > HALFWAY } : rival)
    this.resort!.cast = { me: { name: '', outfit: this.state.save.outfit, board: this.state.save.board, stance }, mate: mate && { name: mate.name, outfit: mate.outfit, board: mate.board ?? 'all', stance: mate.stance } }
    this.resort!.rider.farthest = farthest
    this.resort!.rider.finds = finds
    this.set({ rival, mate: mate?.name ?? null, stamped: null })
  }
  /** 滑到一半打開或收起大地圖。 */
  toggleAtlas = () => {
    const { screen } = this.state
    if (!this.away || this.gates || this.resort!.lobby || (screen !== 'playing' && screen !== 'atlas')) return
    const open = screen === 'playing'
    this.resort!.rider.release()
    this.resort!.unfold(open)
    if (open) this.stage.audio.ambience(0, 0, 0)
    else this.stage.audio.unlock()
    if (open && this.state.save.mapHints < MAP_HINTS) this.saveWith({ mapHints: MAP_HINTS })
    this.mapCue.stop()
    this.set({ screen: open ? 'atlas' : 'playing', mapCue: false })
  }
  /** 改滑由左數來第 at 條雪道。 */
  choose = (at: number) => {
    if (!this.away || this.gates || this.state.screen !== 'playing' || !this.resort!.choose(at)) return
    this.stage.audio.unlock()
    this.set({ ride: this.resort!.snapshot() })
  }
  /** 坐上旁邊的纜車；滑完一趟以後是最近的那條，離得遠也直接帶過去。 */
  board = () => {
    if (!this.away || this.gates || this.state.screen !== 'playing' || !this.resort!.board()) return
    this.stage.audio.board()
    this.stage.spray.clear()
    this.set({ ride: this.resort!.snapshot() })
  }
  /** 滑完的畫面正開著。 */
  get asking() { return this.state.screen === 'playing' && !!this.state.ride?.onward && !this.state.ride.hotel && !this.state.ride.folded }
  /** 收起或打開滑完的畫面。 */
  fold = (folded: boolean) => {
    if (!this.state.ride?.onward || this.state.screen !== 'playing') return
    this.resort!.fold(folded)
    this.set({ ride: this.resort!.snapshot() })
  }
  /** 滑完的畫面量好了，人要站在 frame 裡面。 */
  frameFinale = (frame: Frame) => this.resort?.frameFinale(frame)
  /** 滑完的畫面上，可以去的其他雪場。 */
  get elsewhere() { return TICKETS.filter((t) => t.resort !== this.place!.id).map((t) => t.resort) }
  /** 坐纜車時轉頭看風景 amount 弧度。 */
  gaze = (amount: number) => { if (this.resort?.ascent) this.resort.rider.gaze(amount) }
  /** 坐車時畫面上的按鈕，和跳躍鍵一樣：直接到站、站起來，或不等下車直接站到入口。 */
  skipLift = () => { if (this.resort?.ascent || this.resort?.alight) this.resort.rider.jumpTapped = true }
  /** 走進旁邊的飯店，或從大廳走出來。 */
  visit = () => {
    if (!this.away || this.gates || this.state.screen !== 'playing' || !this.resort!.visit()) return false
    this.set({ ride: this.resort!.snapshot() })
    return true
  }
  /** 離開滑道、迷路或卡住了，暫停時要給「回到滑道」。 */
  get strayed() {
    const sim = this.freeRide
    if (!sim || !this.away || this.gates || this.resort!.finale || this.resort!.ascent || this.resort!.alight || this.resort!.lobby) return false
    return !!sim.hint || (!sim.finished && !sim.grove && !sim.dock && sim.clearance > STRAY)
  }
  /** 迷路或卡住時回到滑道上。 */
  backToRun = () => {
    if (!this.away || this.gates || this.resort!.ascent || this.resort!.alight || this.resort!.lobby || (this.state.screen !== 'playing' && this.state.screen !== 'paused')) return
    this.freeRide!.returnToRun()
    this.resume()
  }
  setSky = (sky: ThemeId) => {
    if (this.resort) this.resort.sky = sky
    this.saveWith({ sky })
  }
  /** 地圖的左邊、下面、右邊和上面被面板或瀏海蓋住多少像素。 */
  coverMap = (left: number, bottom: number, right = 0, top = 0) => { this.mapCover = { left, bottom, right, top } }
  /** 地圖靠近看一個起點，null 是看整座山。 */
  aimMap = (id: string | null) => this.resort?.aimMap(this.place?.starts.find((s) => s.id === id) ?? null)
  /** 正在搭的纜車，沒有就是 null。 */
  get riding() { return this.resort?.ascent ?? null }
  /** 滑到一半的大地圖靠近看這一趟，whole 是看整座山；fly 是慢慢移過去。 */
  aimPath = (path: { x: number; z: number }[], whole: boolean, fly: boolean) => this.resort?.aimPath(path, whole, fly)
  turnMap = (amount: number) => this.resort?.turnMap(amount)
  /** 起點在畫面上的位置，讓標籤貼在山上。 */
  projectStart = (id: string) => {
    const start = this.place?.starts.find((s) => s.id === id)
    return start ? this.resort!.project(start) : null
  }
  /** 雪地上某個位置在地圖畫面上的哪裡。 */
  projectSpot = (spot: { x: number; z: number }) => this.resort!.project(spot)

  private leaveResort() {
    this.away = false
    this.gates?.dispose()
    this.gates = null
    this.resort!.hide()
    this.atmosphere.enter(false)
    this.stage.spray.ground = groundHeight
  }
  /** 過終點線的那一刻記下成績。 */
  private recordRide() {
    const { times, traces, farthest, finds } = this.state.save
    const { rider } = this.resort!
    if (rider.farthest > farthest) this.saveWith({ farthest: rider.farthest })
    // 找到的當下就收好，沒滑到山腳也算
    if (rider.finds.some((id) => !finds.includes(id))) this.saveWith({ finds: [...new Set([...finds, ...rider.finds])] })
    const { start, crowd, log, natural, midway, visited } = this.freeRide!, id = recordKey(start.id, !!crowd)
    const result = this.resort!.settle(times[id], this.state.rival)
    if (!result) return
    finish(result.time)
    this.achieve({ run: 1 })
    this.saveWith(earn(this.state.save, result.coins))
    const { route } = log.recorder
    // 滑太久、整趟留不下來的，就傳最後那一段
    const end = log.stretches.recent
    if (!this.resort!.lesson) this.tour = route ? this.alongside(route, result.time) : end && this.pack(end)
    if (this.tour) this.toured = route ? { names: [...new Set(visited.filter((r) => this.place!.shareable(r)).map((r) => r.name))], wild: false } : end!
    if (midway) return
    this.settleDuel(result.time)
    const fresh = !Object.keys(times).some((key) => key.split('+')[0] === start.id)
    if (this.resort!.lesson) this.saveWith({ taught: true })
    // 留最佳那一趟的分段時間；還沒有的話先留這一趟
    const keep = !result.isBest && traces[id] && isBest(traces[id], times[id])
    const course = { resort: this.place!.id as ResortId, start: markOf(start.id), crowded: !!crowd }
    this.saveWith({
      times: { ...times, [id]: result.best }, traces: keep ? traces : { ...traces, [id]: result.trace },
      ghosts: this.resort!.lesson ? this.state.save.ghosts : this.withGhost(id, { board: null, stance: natural, course, time: result.time, missed: 0, splits: [], marks: '' }, log.recorder.route),
    })
    if (fresh) this.stamp(start.id)
  }

  /** 第一次從這個起點滑到山腳，蓋章。 */
  private stamp(start: string) {
    const pages = passport(this.state.save.times), { resort, stamps, done } = pages.find((p) => p.resort.id === this.place!.id)!
    const mark = stamps.find((s) => s.start === start)
    if (!mark) return
    this.stage.audio.stamp()
    this.set({
      stamped: { name: mark.name, resort: resort.name, done, total: stamps.length },
    })
  }

  // ---- 競速練習 ----
  /** 今天是哪一天，用來決定每日賽道。 */
  get today() { return dayOf(new Date()) }
  /** 滑過競速的人，今天的賽道還沒滑。 */
  get fresh() {
    const { save } = this.state, { id } = dailyEvent(this.today)
    return this.seasoned && !Object.keys(save.races).some((key) => key.startsWith(`${id}+`))
  }
  /** 每日賽道連續滑了幾天。 */
  get streak() { return streakOn(this.state.save.streak, this.today) }
  /** 可以選的賽道：今天的、固定的；正在比的如果是別天的，也放進來。 */
  get courses(): RaceEvent[] {
    const list = [dailyEvent(this.today), ...EVENTS]
    return list.some(({ id }) => id === this.event.id) ? list : [...list, this.event]
  }
  /** 選雪板時換一條賽道，可能要換到另一座雪場。 */
  chooseCourse = (id: string) => {
    const event = findEvent(id)
    if (this.state.screen !== 'boards' || !event || id === this.event.id || this.duel) return
    this.event = event
    this.gates!.dispose()
    this.gates = null
    this.travel(event.resort, this.openBoards)
  }
  /** 站上起點選雪板；滑完或暫停時呼叫就是換一塊。雪場要先準備好。 */
  openBoards = () => {
    const { screen, brief } = this.state, ready = this.shelf.take(this.event.resort)
    if (screen === 'playing' || !ready) return
    this.announce('boards')
    if (!this.gates) {
      this.gates = new GateMode(this.stage, ready, this.event)
      this.gates.rider.pit = this.pit
      this.enter(ready)
    }
    this.opponent = null
    this.chaseNext()
    this.lineUp(false)
    this.saveWith({ mode: 'gates' })
    // 暫停或滑完再來是為了換雪板，直接給全部的選項
    this.set({ screen: 'boards', brief: brief && screen !== 'paused' && screen !== 'over' })
    if (this.league?.crowned) this.greetLeague()
    // 第一次畫會久一點，趁前一個畫面還在時先畫好
    this.advance(0)
    this.draw()
  }
  /** 介面量好按鈕和下面那排東西佔掉哪裡以後呼叫，起點的拱門和人就會放進剩下的空間。回傳拱門到第幾個像素。 */
  framePit = (pit: Pit) => {
    this.pit = pit
    if (this.gates) return this.gates.rider.frame(pit)
    return this.away ? pit.top : this.riders[0].frame(pit, this.middle)
  }
  chooseBoard = (board: BoardId) => {
    this.saveWith(takeBoard(this.state.save, board))
    this.equip()
  }
  /** 在雙板和單板之間切換，換成那一種上次用的板。 */
  setSport = (sport: Sport) => {
    const { board, spare } = this.state.save
    if (sportOf(board) === sport) return
    chooseSport(sport)
    this.chooseBoard(spare)
    this.saveWith({ picked: true })
  }
  /** 滑單板時哪隻腳在前。 */
  setStance = (stance: Stance) => {
    this.saveWith({ stance })
    this.equip()
  }
  /** 看得到角色的時候，馬上換成選好的板；正在滑的這一趟不變。 */
  private equip() {
    const { screen, scenic, save: { board, stance } } = this.state
    if (screen === 'boards') this.gates!.equip(board, stance, this.against)
    else if (screen === 'menu' && scenic) this.stageHome(false)
    else if (!this.away) for (const { sim } of this.riders) sim.stance = this.stance
    this.dress()
    this.duel?.dress(this.gear)
  }
  /** 從起點出發；滑到一半或滑完時呼叫就是重來一趟。對戰要兩個人一起出發，不能自己重來。 */
  launch = () => {
    if (!this.gates || this.duel) return
    if (this.overdue) {
      void this.enterLeague(this.league!.group.id)
      return
    }
    if (this.league?.crowned) return
    if (this.state.screen === 'over') this.chaseNext()
    this.trackRace(this.state.screen === 'boards' ? 'entry' : 'again')
    if (this.state.screen === 'boards') this.gates.go()
    else this.lineUp(true)
    this.set({ screen: 'playing', gate: this.gates.snapshot(), gateResult: null, banter: null, tries: null })
  }
  /** 在群組裡比：下一趟追現在的前一名。 */
  private chaseNext() {
    const { league } = this
    if (league) this.set({ rival: targetOf(league.rows, league.me)?.run ?? null })
  }
  private lineUp(go: boolean) {
    const { board, stance, jumpMode } = this.state.save
    this.stage.audio.ambience(0, 0, 0)
    this.stage.spray.clear()
    this.shouted = -1
    this.gates!.lineUp(board, stance, jumpMode, this.against, go)
    this.measure()
    this.set({ gate: this.gates!.snapshot(), gateResult: null, banter: null, tries: null })
  }
  /** 滑完過競速至少一趟。 */
  get seasoned() { return hasCarved(this.state.save) }
  /** 競速滑過現在這種板（雙板或單板），不用再提醒按鍵。 */
  get trained() { return hasCarved(this.state.save, boardsOf(this.carver!.board.sport)) }
  /** 用現在這塊雪板滑完過一趟。 */
  get practised() { return hasCarved(this.state.save, [findBoard(this.state.save.board)]) }
  /** 用現在這塊雪板在這條賽道的最佳成績。 */
  private get fastest() { return this.state.save.races[this.course] ?? null }
  /** 這條賽道、這塊雪板的紀錄存在哪裡。 */
  private get course() { return raceKey(this.gates!.track.event.id, this.state.save.board) }
  /** 競速練習這一趟要跟誰比。 */
  private get against(): Against { return { best: this.fastest, rival: this.state.rival, shadow: this.state.save.shadow && !this.duel ? this.recall(this.course) : null, duel: this.opponent, tag: this.targetTag } }

  private advanceGates(gates: GateMode, dt: number) {
    const { rider } = gates, { audio, spray } = this.stage
    this.step = dt
    this.time += dt
    gates.advance(dt, this.time)
    spray.update(dt)
    rider.ageToasts(dt)
    const result = gates.settle()
    if (result) {
      finish(result.record.time)
      const { record, isBest } = result, { races, streak } = this.state.save, { event } = gates.track, { board: { id: board }, natural: stance } = rider.sim, key = raceKey(event.id, board), day = dayIn(event.id)
      const run = { board, stance, course: { event: event.id }, ...record }, { route } = rider.sim.log.recorder
      this.lastRun = route && { ...run, route, name: '', outfit: this.state.save.outfit }
      this.saveWith({
        races: isBest ? { ...races, [key]: record } : races, streak: day === null ? streak : extend(streak, day, this.today),
        ghosts: this.withGhost(key, run, route), ...earn(this.state.save, result.coins),
      })
      if (!record.missed) this.achieve({ clean: 1 })
      this.settleDuel(record.time)
      this.rankRun()
    }
    this.achieve(deedsOf(rider.sim))
    if (this.state.screen !== 'playing') return
    if (this.state.rival && !this.duel) {
      if (this.shouting > 0 && (this.shouting -= dt) <= 0) this.set({ banter: null })
      this.shout(gates)
    }
    const scene = this.state.duel
    // 對戰時等對方也滑完，再一起看結果
    if (gates.over && (scene?.phase !== 'room' || scene.early || !scene.room.match || scene.room.match.settled)) {
      if (this.duelMenu) this.tellRoom({ menu: false })
      audio.ambience(0, 0, 0)
      this.award()
      this.set({ screen: 'over', gate: gates.snapshot(), gateResult: gates.lastResult })
      this.keeper.save()
      return
    }
    audio.heat = rider.body.heat
    audio.ambience(rider.sim.speed, rider.carving, 0, rider.skidding, rider.body.underfoot)
    this.hudClock += dt
    if (this.hudClock > HUD_INTERVAL || rider.toastsChanged) {
      this.hudClock = 0
      this.set({ gate: gates.snapshot() })
    }
  }

  // ---- 設定與換裝 ----
  toggleMute = () => {
    const muted = !this.state.save.muted
    this.stage.audio.setMuted(muted)
    this.saveWith({ muted })
    // 打開聲音時馬上聽得到；瀏覽器要點過才准出聲
    if (muted) return
    this.stage.audio.unlock()
    this.stage.audio.polite()
  }
  /** 立即生效，暫停中切換也可以馬上比較兩種手感。 */
  setJumpMode = (jumpMode: JumpMode) => {
    for (const { sim } of this.skiers) {
      sim.jumpMode = jumpMode
      sim.charge = 0
    }
    this.saveWith({ jumpMode })
  }
  /** 對戰時卡住或離賽道太遠：回到賽道上，時間照算。 */
  unstick = () => { if (this.dueling && this.gateRide!.hint) this.gateRide!.returnToRun(true) }
  setHud = (hud: HudStyle) => this.saveWith({ hud })
  setOneHand = (oneHand: boolean) => this.saveWith({ oneHand })
  setHand = (hand: SaveData['hand']) => this.saveWith({ hand })
  /** 下次出發時生效。 */
  setShadow = (shadow: boolean) => this.saveWith({ shadow })
  /** 下次出發時生效，同一趟的成績才有得比。 */
  setCrowd = (crowd: CrowdLevel) => {
    this.saveWith({ crowd })
    if (this.state.screen === 'menu' && this.state.scenic) this.stageHome()
  }
  /** 在雪崩山路選一個人或兩個人。 */
  setMode = (mode: Extract<Mode, 'solo' | 'duo'>) => {
    if (this.state.screen !== 'road' || mode === this.state.save.mode) return
    this.saveWith({ mode })
    this.prepare()
  }
  /** 在更衣室點一套造型：有的就穿上，還沒有的先試穿，離開時換回來。 */
  tryOn = (id: string) => {
    const owned = this.state.save.owned.includes(id)
    this.set({ fitting: owned ? null : findOutfit(id).id })
    if (owned) this.chooseOutfit(id)
    else {
      this.dress()
      this.riders[0].skier.popPack()
    }
  }
  /** 買下正在試穿的造型；金幣不夠就不買。 */
  buy = () => {
    const { fitting, save } = this.state
    if (!fitting || save.coins < findOutfit(fitting).price) return
    this.set({ fitting: null })
    this.chooseOutfit(fitting)
  }
  /** 已擁有就穿上；買得起就購買並穿上。 */
  chooseOutfit = (id: string) => {
    const outfit = findOutfit(id)
    const { owned, coins } = this.state.save
    if (!owned.includes(id)) {
      if (coins < outfit.price) return
      this.stage.audio.unlock()
      this.stage.audio.buy()
      this.saveWith({ ...pay(this.state.save, outfit.price), owned: [...owned, id], outfit: id })
      this.riders[0].burst()
    } else {
      this.saveWith({ outfit: id })
    }
    this.dress()
    this.riders[0].skier.popPack()
  }

  /** 穿上選好的造型、帶上選好的雪板。玩家 2 目前自動穿上和玩家 1 顏色差很多的造型，方便辨認。 */
  private dress() {
    const { fitting, save: { outfit: worn, board } } = this.state, outfit = fitting ?? worn
    this.riders[0].wear(findOutfit(outfit))
    this.riders[0].room?.show(onDisplay(this.state.save.owned, outfit))
    this.resort?.wear(findOutfit(outfit), board)
    this.resort?.rider.stock(onDisplay(this.state.save.owned, outfit, 3))
    this.resort?.rider.plant(this.state.save.spare)
    this.gates?.rider.wear(findOutfit(outfit))
    this.riders[1]?.wear(findOutfit(outfit === 'courier' || outfit === 'sakura' ? 'mint' : 'courier'))
    for (const r of this.riders) r.deck = board
  }

  /** 準備一條新賽道，玩家站在起點。 */
  private prepare() {
    const { mode, jumpMode } = this.state.save
    const players = mode === 'duo' && (!this.staged || this.staged === 'road') ? 2 : 1
    const seed = (Math.random() * 2 ** 31) | 0
    this.race = players === 2 ? new Race(seed, jumpMode) : null
    while (this.pool.length < players) this.pool.push(new RoadRider(this.stage))
    this.riders = this.pool.slice(0, players)
    this.pool.slice(players).forEach((r) => r.bench())
    const sims = this.race?.sims ?? [new Sim(seed, jumpMode)]
    sims.forEach((s) => { s.stance = this.stance })
    this.riders.forEach((r, i) => {
      r.reset(sims[i])
      r.pit = this.pit
    })
    if (this.staged) for (const r of this.riders) r.pose(this.staged, this.middle)
    this.dress()
    this.stage.spray.clear()
    this.banked = false
  }

  /** 結算這一趟：金幣入帳、更新最佳紀錄。只會執行一次。 */
  private bank(): Result | null {
    if (this.banked || this.sim.time === 0) return null
    this.banked = true
    const { save } = this.state
    const coins = this.riders.reduce((sum, r) => sum + r.sim.coins, 0)
    if (this.race) {
      // 比賽不算個人紀錄，但兩人撿的金幣都會存起來
      this.saveWith(earn(save, coins))
      return null
    }
    const { score } = this.sim
    const distance = Math.floor(this.sim.distance)
    const isBest = score > save.best
    this.saveWith({
      ...earn(save, coins), best: Math.max(save.best, score), bestDistance: Math.max(save.bestDistance, distance),
    })
    return { score, distance, coins, deliveries: this.sim.deliveries, tricks: this.sim.tricks, bestCombo: this.sim.bestCombo, isBest }
  }

  // ---- 輸入 ----
  private get keys() { return this.race && !this.away ? DUO_KEYS : SOLO_KEYS }
  /** 目前場上受按鍵控制的玩家。 */
  private get skiers() { return this.gates ? [this.gates.rider] : this.away && this.resort ? [this.resort.rider] : this.riders }

  /** 按下一個動作；鍵盤和螢幕上的按鈕都走這裡，滑起來才會一樣。 */
  private act(rider: Rider, action: Action, repeat = false) {
    this.nudge()
    // 按住不放走進大廳的，要重新按才算，不然馬上又走出去
    if (!repeat || !(this.away && this.resort!.lobby)) rider.held.add(action)
    if (action === 'jump' && !repeat) rider.jumpTapped = true
  }
  /** 手指按下、放開螢幕上的按鈕。 */
  press = (action: Action) => { if (this.state.screen === 'playing' && !this.duelMenu) this.act(this.skiers[0], action) }
  /** 單手滑的手指在哪裡，空中轉幾度看這個；沒按著是 null。 */
  slide = (at: Input['slide']) => { this.skiers[0].slide = at }
  lift = (action: Action) => { this.skiers[0].held.delete(action) }
  /** 這個動作現在是不是按著。 */
  holding = (action: Action) => this.skiers[0].held.has(action)

  private keyDown = (e: KeyboardEvent) => {
    // 正在寫名字，按鍵不是給遊戲的
    if (this.state.sharing) return
    if (this.state.touch) this.set({ touch: false })
    if (e.code === 'KeyM' && !e.repeat) {
      if (this.away && !this.gates && this.state.screen !== 'menu') this.toggleAtlas()
      else this.toggleMute()
    }
    if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) {
      if (this.duelMenu) this.resume()
      else if (this.state.screen === 'playing') this.pause()
      // 在房間裡不小心按到，朋友就找不到人了
      else if (this.state.screen === 'boards' && this.duel) return
      else if (this.state.screen === 'atlas') this.toggleAtlas()
      else if (this.state.screen === 'closet') this.leaveCloset()
      else if (this.state.screen === 'resorts') this.leaveResorts()
      else if (['map', 'boards', 'road', 'profile'].includes(this.state.screen)) this.toMenu()
      else this.resume()
    }
    if (this.duelMenu) return
    if (e.code === 'KeyR' && !e.repeat && this.dueling) this.unstick()
    // 競速滑到一半或滑完，都可以馬上重來
    if (e.code === 'KeyR' && !e.repeat && this.gates && (this.state.screen === 'playing' || this.state.screen === 'over')) this.launch()
    if (this.state.screen !== 'playing' && this.state.screen !== 'atlas') return
    if (e.code === 'KeyF' && !e.repeat && this.relaxed && this.state.screen === 'playing') {
      this.inviteAlong()
      // 分享視窗一打開就在寫名字，這個字不要打進去
      e.preventDefault()
      return
    }
    if (e.code === 'KeyR' && !e.repeat && !this.asking) {
      if (this.away && this.resort!.ascent) this.rematch()
      else this.backToRun()
    }
    if ((e.code === 'Enter' || e.code === 'NumpadEnter') && !e.repeat && this.away) {
      if (!this.visit()) this.board()
      e.preventDefault()
    }
    const pick = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5'].indexOf(e.code)
    if (e.code === 'Digit0' && !e.repeat) this.fold(this.asking)
    if (this.asking) {
      if (pick < 0 || e.repeat) return
      const { elsewhere } = this
      if (!pick) this.board()
      else if (pick <= elsewhere.length) this.useTicket(elsewhere[pick - 1])
      else this.openMap()
      return
    }
    this.keys.forEach((map, i) => {
      const action = map[e.code]
      if (!action) return
      this.act(this.skiers[i], action, e.repeat)
      e.preventDefault()
    })
  }
  private keyUp = (e: KeyboardEvent) => {
    this.keys.forEach((map, i) => {
      const action = map[e.code]
      if (action) this.skiers[i].held.delete(action)
    })
  }
  private onBlur = () => this.pause()
  /** 手機切到別的 App，或鎖上螢幕。 */
  private onHide = () => {
    if (document.hidden) this.pause()
    // 離開前把還沒存的存上去；回來時看看別台有沒有新的
    if (!document.hidden || !this.state.account.safe) this.keeper.save()
  }
  /** 碰到遊戲畫面就換成用手指玩；點選單的按鈕不算，不然畫面一變就會點歪。 */
  private onPointer = (e: PointerEvent) => {
    // 第一次打開聲音要一點時間，手指一碰到就先準備，放開時才來得及
    this.stage.audio.unlock()
    if (!(e.target as Element).closest('button, a')) this.nudge(e.pointerType === 'touch')
    if (e.pointerType === 'touch' && !this.state.touch && !(e.target as Element).closest('button, a, label, input')) this.set({ touch: true })
  }
  /** 貼上朋友傳來的訊息，就能打開裡面的挑戰。 */
  private onPaste = (e: ClipboardEvent) => {
    if (this.state.sharing || ['sport', 'playing', 'atlas', 'loading'].includes(this.state.screen)) return
    this.receive(e.clipboardData?.getData('text') ?? '')
  }

  // ---- 每幀 ----
  private frame = (ms: number) => {
    const raw = (ms - this.last) / 1000
    this.last = ms
    this.tickDuel(raw)
    // 手機轉向或收起網址列時，不一定每次都會通知
    if (innerWidth !== this.size.width || innerHeight !== this.size.height) this.resize()
    if (this.shelf.failed !== this.state.stranded) this.set({ stranded: this.shelf.failed })
    const { screen, scenic } = this.state
    if ((screen === 'playing' || screen === 'sport' || (screen === 'menu' && scenic)) && this.pace.update(raw)) this.applyQuality()
    if (this.state.screen === 'loading') {
      this.load()
      return
    }
    if (this.state.screen === 'resorts' || (this.state.screen === 'menu' && !this.state.scenic)) {
      // 列表或坐纜椅的畫面蓋住整個視窗，這時不用畫，趁空檔先準備
      if (this.state.screen === 'menu') {
        const loading = this.shelf.work(this.home, LOADING_BUDGET)
        if (loading === 1) this.stageHome()
        else this.climb(loading)
        return
      }
      this.listed += Math.min(raw, 0.05)
      if (this.listed > IDLE_WAIT) this.shelf.work(this.state.save.resort, IDLE_BUDGET)
      return
    }
    if (this.state.screen === 'paused' || this.state.sharing) this.step = 0
    else if (this.state.screen === 'atlas') {
      // 只有地圖會動，遊戲停在原地
      this.step = clamp(raw, 0, 0.05)
      this.resort!.turnMap(-this.resort!.rider.readInput().steer * MAP_SPIN * this.step)
    } else if (this.dueling && this.gates) this.advanceDuel(this.gates, raw)
    else this.advance(clamp(raw, 0, 0.05))
    this.showMedals(clamp(raw, 0, 0.05))
    this.draw()
  }

  /** 載入畫面蓋住整個視窗，這時只準備雪場，不畫後面的場景。 */
  private load() {
    if (!this.covered) {
      // 先讓載入畫面出現，下一幀才開始忙
      this.covered = true
      return
    }
    const loading = this.shelf.work(this.state.bound, LOADING_BUDGET)
    if (loading < 1) this.climb(loading)
    else this.arrive()
  }
  /** 告訴畫面準備到哪裡。差不到半個百分點就先不說，才不會每一幀都重畫介面。 */
  private climb(loading: number) {
    if (Math.abs(loading - this.state.loading) >= 0.005) this.set({ loading })
  }

  /** 推進遊戲 dt 秒。 */
  advance(dt: number) {
    if (this.gates) {
      this.advanceGates(this.gates, dt)
      return
    }
    if (this.away) {
      this.advanceRide(dt)
      return
    }
    const { sim, race } = this
    const playing = this.state.screen === 'playing'
    const active = playing || this.state.screen === 'over'
    // 被追上的瞬間放慢，看清楚雪牆蓋下來
    const step = sim.over && sim.overTime < 0.9 ? dt * 0.5 : dt
    this.step = step
    this.time += step
    if (active) {
      const inputs = this.riders.map((r) => r.readInput())
      if (race) this.advanceRace(race, step, inputs)
      else sim.update(step, inputs[0])
      for (const r of this.riders) {
        r.jumpTapped = false
        r.handleEvents()
        this.achieve(deedsOf(r.sim))
      }
      if (playing && race?.over) this.finishRace(race)
      if (playing && !race && sim.over && sim.overTime > 1.9) {
        finish(sim.time)
        this.set({ screen: 'over', result: this.bank() })
      }
    }
    this.animate(step, active)
    for (const r of this.riders) r.ageToasts(dt)
    this.hudClock += dt
    if (playing && (this.hudClock > HUD_INTERVAL || this.riders.some((r) => r.toastsChanged))) this.pushHud()
  }

  private advanceRide(raw: number) {
    const resort = this.resort!, { rider } = resort, dt = this.state.screen === 'playing' ? this.glide(raw) : raw
    this.step = dt
    this.time += dt
    if (this.state.screen === 'menu' || this.state.screen === 'sport') this.advanceHome(resort, dt)
    if (this.state.screen !== 'playing') return
    const top = resort.advance(dt, this.time)
    this.recordRide()
    const { met } = rider.sim, { lobby } = resort
    this.achieve({ ...deedsOf(rider.sim), hare: Math.min(met.hare, 1), fox: Math.min(met.fox, 1), serow: Math.min(met.serow, 1), soak: Number(lobby?.rest?.how === 'soak' && lobby.ease === 1) })
    this.remind(dt)
    this.pointAtMap(dt)
    if (top) {
      // 到站了，從山上接著滑，並記成新的一趟
      this.stage.audio.arrive()
      this.depart(top, false)
      this.trackRide('lift')
      resort.dismount()
      this.measure()
      rider.animate(0, this.time, lookOf(resort.sky))
      this.chooseStart(top.id)
    }
    this.stage.spray.update(dt)
    this.stage.audio.heat = rider.body.heat
    if (resort.lobby || resort.finale) this.stage.audio.ambience(0, 0, 0)
    else this.stage.audio.ambience(resort.ascent ? resort.ascent.speed : Math.abs(rider.sim.speed), resort.ascent ? 0 : rider.carving, 0, resort.ascent ? 0 : rider.skidding, resort.ascent ? null : rider.underfoot)
    rider.ageToasts(dt)
    this.hudClock += dt
    if (this.hudClock > HUD_INTERVAL || rider.toastsChanged) {
      this.hudClock = 0
      this.set({ ride: resort.snapshot() })
    }
  }

  private advanceRace(race: Race, dt: number, inputs: readonly Input[]) {
    const { audio } = this.stage
    const before = Math.ceil(race.countdown)
    const hadWinner = race.winner !== null
    race.update(dt, inputs)
    const now = Math.ceil(race.countdown)
    if (now !== before) {
      if (now > 0) audio.tick()
      else audio.go()
      this.pushHud()
    }
    if (race.winner !== null && !hadWinner) {
      audio.win()
      this.riders[race.winner].cheering = true
    }
  }

  private finishRace(race: Race) {
    finish(this.sim.time)
    this.bank()
    this.set({
      screen: 'over',
      raceResult: {
        winner: race.winner,
        players: race.sims.map((s) => ({
          time: s.finishTime, remaining: Math.max(0, Math.ceil(s.goal! - s.distance)), deliveries: s.deliveries, tricks: s.tricks, coins: s.coins,
        })),
      },
    })
  }

  private pushHud() {
    this.hudClock = 0
    this.set({
      players: this.riders.map((r) => r.snapshot()),
      countdown: this.race && Math.ceil(this.race.countdown), elapsed: this.sim.time, winner: this.race?.winner ?? null,
    })
  }

  /** 大家站的地方的正中間 */
  private get middle() { return this.riders.reduce((sum, r) => sum + r.sim.x, 0) / this.riders.length }

  private animate(dt: number, active: boolean) {
    const { riders, race, sim, time } = this
    const moment: Moment = {
      time, active,
      intro: race ? race.countdown > 1.4 : sim.time < INTRO_TIME,
      waiting: !!race && race.countdown > 0,
      center: this.middle,
    }
    for (const r of riders) r.animate(dt, moment)
    if (riders.some((r) => r.seesAvalanche)) this.avalanche.update(-sim.avalanche - riders[0].looming, time, this.stage.spray)
    this.stage.spray.update(dt)

    if (this.waiting) return
    const loudest = (of: (r: RoadRider) => number) => Math.max(...riders.map(of))
    this.stage.audio.heat = loudest((r) => r.body.heat)
    if (sim.over) this.stage.audio.ambience(0, 0, Math.max(0, 1 - sim.overTime / 2.5))
    else this.stage.audio.ambience(moment.waiting ? 0 : loudest((r) => r.sim.speed), loudest((r) => r.carving), loudest((r) => r.danger), loudest((r) => r.skidding), this.crunch)
  }

  /** 兩人比賽時，聽得到的是壓得比較深的那一位腳下的雪。 */
  private get crunch() {
    return this.riders.map((r) => r.body.underfoot).reduce((a, b) => (!a || (b && b.edge > a.edge) ? b : a), null)
  }

  /** 站在山路的拱門前，還沒出發。 */
  private get waiting() { return ['road', 'closet', 'profile'].includes(this.state.screen) }

  /** 一人時畫滿整個視窗；兩人比賽時左右各畫一次。還沒出發時只畫一次。 */
  private draw() {
    const { renderer, riders, atmosphere } = this
    const { scene } = this.stage
    this.snowfall.visible = this.away || !riders[0].room
    if (this.gates) {
      this.gates.draw(renderer, scene, atmosphere, this.snowfall, this.time)
      return
    }
    if (this.away) {
      if (this.state.screen === 'map' || this.state.screen === 'atlas') this.resort!.drawMap(renderer, scene, atmosphere, this.time, this.step, this.mapCover)
      else this.resort!.drawRide(renderer, scene, atmosphere, this.snowfall, this.time)
      return
    }
    const split = riders.length > 1 && !this.waiting
    const half = Math.round(innerWidth / 2)
    riders.forEach((r, i) => {
      if (!split && i > 0) {
        // 沒有要畫，但先把賽道準備好，出發時才不會頓一下
        r.world.update(r.sim.distance, this.time, this.step, atmosphere.lamps)
        return
      }
      const left = split ? half * i : 0
      const width = split ? (i ? innerWidth - half : half) : innerWidth
      r.setAspect(width / Math.max(1, innerHeight))
      for (const other of riders) other.world.visible = other === r && !r.room
      this.at.set(r.sim.x, r.sim.y, r.sim.z)
      atmosphere.update(themeAt(r.sim.distance), this.at, r.camera, this.time, r.sim.distance)
      r.world.update(r.sim.distance, this.time, this.step, atmosphere.lamps)
      this.snowfall.update(this.time, r.camera, renderer.domElement.height)
      this.avalanche.visible = r.seesAvalanche
      renderer.setViewport(left, 0, width, innerHeight)
      renderer.setScissor(left, 0, width, innerHeight)
      renderer.setScissorTest(split)
      renderer.render(scene, r.camera)
    })
  }

  /** 畫面剛跳到別的地方，重新量電腦跟不跟得上。 */
  private measure() {
    if (this.pace.restart()) this.applyQuality()
  }
  private applyQuality() {
    const { shade, sparse } = this.levels[this.pace.level]
    this.atmosphere.shade = shade
    if (this.resort) this.resort.sparse = sparse
    this.resize()
  }

  private resize = () => {
    Object.assign(this.size, { width: innerWidth, height: innerHeight })
    this.renderer.setPixelRatio(this.levels[this.pace.level].ratio)
    this.renderer.setSize(innerWidth, innerHeight, false)
  }
}
