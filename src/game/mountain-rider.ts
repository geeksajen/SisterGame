import * as THREE from 'three'
import { SEAT, type Alight } from './alight'
import { NEAR, type Ascent } from './ascent'
import { Body } from './body'
import { BORE } from './bridge'
import { arriving, ARRIVE, BESIDE, besideOf, type Stunt } from './entrance'
import type { FreeRide, Hint } from './freeride'
import type { LessonState } from './lesson'
import type { Lobby } from './lobby'
import type { Dock, Level, Lift, Outlook, Resort } from './resort'
import type { RideResult } from './resort-mode'
import { MOGUL } from './moguls'
import { Rider, type Stage, type Toast } from './rider'
import { AHEAD_STEP, TREE_CELL } from './resort'
import { HOLD, LIE_TIME, type Tumble } from './knock'
import { billow, GROVE_SOFT, SUNKEN, swellAt } from './view/deep-snow'
import { HomeLantern } from './view/lanterns'
import { RackView } from './view/rack'
import { StandView } from './view/stand'
import { PowderTrail, SOFT_GROOVE } from './view/effects'
import { Loose } from './view/loose'
import { discard } from './view/discard'
import { SkierView } from './view/skier'
import type { Door, Ease, RoomId } from './rooms'
import { findOutfit, NING, type Outfit } from './outfits'
import type { SimEvent, Stance } from './skater'
import { clamp, damp, lerp } from './terrain'
import type { BoardId } from './carve'
import { lanternsOf, nightOf, type Look } from './themes'
import { SPECIES } from './wildlife'
import { say } from '../text'

/** 在隧道裡，鏡頭比人高多少 */
const STOOPED = 2

/** 介面需要知道的自由滑狀態。 */
export interface RideState {
  /** 時速（公里） */
  speed: number
  /** 海拔 */
  altitude: number
  run: { name: string; level: Level } | null
  /** 站在起點選雪道時才有：由左到右的雪道，以及現在面向哪一條 */
  fork: { ways: { name: string; level: Level }[]; at: number } | null
  /** 腳下的坡度（度），負值是上坡 */
  slope: number
  /** 到終點線還要下降多少公尺 */
  drop: number
  /** 這一趟到目前為止的最高時速 */
  topSpeed: number
  /** 前方的路 */
  ahead: Outlook
  /** 騰空一陣子後才有：離地高度與騰空秒數 */
  air: { height: number; seconds: number } | null
  /** 比對手慢了幾秒，負值是比較快；name 是對手，例如「最佳」、「上次」或朋友的名字 */
  split: { seconds: number; name: string } | null
  /** 加速能量，以及正在加速 */
  boost: number
  boosting: boolean
  hint: Hint
  /** 在饅頭道上才有：連續跟上幾顆，接下來換哪一邊（0 是都可以） */
  moguls: { streak: number; next: -1 | 0 | 1 } | null
  /** 在樹林區裡才有：連續穿過幾道縫，以及最近一道是不是正好從中間過去 */
  weave: { streak: number; neat: boolean } | null
  elapsed: number
  finished: boolean
  /** 剛過終點線，正在歡呼 */
  cheering: boolean
  /** 旁邊可以搭的纜車 */
  dock: Boarding | null
  /** 滑完一趟，可以選接下來去哪裡了；again 是再滑這座雪場搭的纜車。還沒滑完、正在歡呼或在飯店門口時是 null */
  onward: { again: string } | null
  /** 玩家把滑完的畫面收起來了，想在山腳自己滑 */
  folded: boolean
  /** 旁邊可以走進去的飯店 */
  hotel: string | null
  /** 人在飯店裡 */
  lobby: Indoors | null
  /** 正在坐的纜車 */
  /** cue 是快到站時：ready 準備下車、now 現在站起來正好、done 不用再按了 */
  ascent: (Boarding & { progress: number; cue: 'ready' | 'now' | 'done' | null }) | null
  /** 剛下車，正滑去雪道的入口 */
  alighting: boolean
  /** 剛滑完那一趟的成績，再次出發前都看得到 */
  result: RideResult | null
  /** 這是第一趟，邊滑邊教；lesson 是現在要教的 */
  beginner: boolean
  /** 從出發到教完為止：畫面上只留教學，其他先收起來 */
  teaching: boolean
  lesson: LessonState | null
  /** 每次畫面跳接就加一：上車、換段、到站。從首頁直接滑出去是 0 */
  cut: number
  toasts: Toast[]
}
/** 在飯店的哪個房間；action 是按 Enter 會做什麼，resting 是正在怎麼休息。 */
export interface Indoors {
  hotel: string
  room: RoomId
  action: { do: 'door'; to: Door['to'] } | { do: Ease | 'sleep' } | null
  resting: Ease | 'asleep' | null
}
export function indoorsOf({ room, offer, rest, asleep }: Lobby, hotel: string): Indoors {
  return {
    hotel, room: room.id, resting: asleep ? 'asleep' : rest?.how ?? null,
    action: !offer ? null : offer.do === 'door' ? { do: 'door', to: offer.door.to } : { do: offer.do === 'sleep' ? 'sleep' : offer.perch.how },
  }
}

/** rise 是這條纜車從上車到下車爬升多少公尺；往山下坐時是負值。runs 和 drop 是到站後可以滑的雪道，以及到山腳的落差。 */
export interface Boarding { name: string; kind: Lift['kind']; rise: number; runs: { name: string; level: Level }[]; drop: number }

export const boardingOf = ({ lift, then, start }: Dock): Boarding => ({
  name: then ? say.names.transfer(lift.name, then.lift.name) : lift.name, kind: lift.kind, rise: Math.round((then ?? { lift }).lift.supports.at(-1)!.y - lift.supports[0].y),
  runs: (start.choices.some((r) => r.name) ? start.choices.filter((r) => r.name) : [start.run]).map(({ name, level }) => ({ name, level })), drop: start.drop,
})

/** 拿來比較的一趟：分段時間，以及要怎麼稱呼它。 */
export interface Rival { trace: readonly number[]; name: string }

/** 往前看多遠（公尺） */
export const OUTLOOK = 500
/** 騰空超過這麼久才顯示離地高度，小跳躍不會一直閃 */
const AIR_TIME = 0.2
const DEGREES = 180 / Math.PI

/** 跳躍成績有兩個數字要讀，比一般提示多留一會兒 */
const LEAP_TOAST = 3
/** 過終點線後舉手歡呼多久 */
const CHEER_TIME = 2.4
/** 在饅頭道上，鏡頭有多少看著坡下；以及雪包的起伏，鏡頭只跟著幾成 */
const CALM = 0.8
const BOB = 0.2
/** 大起伏上看前後幾公尺的彎度，以及鏡頭跟著沉下去和浮起來多少（公尺）、視角張開多少（度） */
const HEFT_SPAN = 5
const HEFT_DIP = 0.55
const HEFT_FOV = 7
/** 以及抬高幾公尺 */
const OVERLOOK = 1.5
/** 下車時鏡頭離人至少多遠（公尺） */
const BERTH = 6

/** 在箱子和鐵桿上摩擦的聲音多大 */
const GRIND = 0.5
/** 快到跳台邊緣時蹲多低 */
const COIL = 0.45

/** 在鬆雪裡：慢的時候陷多深、有速度浮起來以後還陷多深（公尺），以及換邊時起伏多少 */
const AFLOAT = 0.3
const PORPOISE = 0.18

/** 樹林區裡，鏡頭看到人的那條線離樹至少多寬才看得清楚（公尺，一般大小的樹） */
const CLEAR = 1.95
/** 霧冰樹下半截只有樹幹，不用讓那麼多 */
const CLEAR_BARE = 1.1
/** 樹林區裡鏡頭可以站的地方：往旁邊讓開和往前靠近多少（公尺） */
const SPOTS = [0, 1, 1.8].flatMap((closer) => [0, -0.8, 0.8, -1.6, 1.6, -2.4, 2.4].map((aside) => ({ aside, closer })))
/** 樹林區裡鏡頭靠近、放低和抬頭多少（公尺），才有被樹包圍的感覺 */
const CLOSER = 1.4
const LOWER = 1.15
const UPWARD = 1.1

/** 首頁的構圖：turn 是比地標再往右看多少（弧度），aside 是人往右移、away 是鏡頭離人幾公尺，fov 是視角。退遠再放大，後面的地標才會大。 */
/** up 是看人的腳上面幾公尺，沒寫就照平常的 */
interface Frame { turn: number; aside: number; away: number; fov: number; up?: number }
/** 選雙板或單板時，兩個人站在中線左右各幾公尺，以及鏡頭的構圖 */
const APART = 1.05
const LINED: Record<'wide' | 'tall', Frame> = {
  wide: { turn: 0, aside: 0, away: 9.5, fov: 38, up: 0.35 },
  tall: { turn: 0, aside: 0, away: 11.5, fov: 46, up: 1 },
}
/** 沒被選到的人留在原地；鏡頭離他這麼近（公尺）就收起來，才不會擋住畫面 */
const PASSED = 3.2
/** 首頁站在這些起點時，鏡頭不看坡下，改看山腳的地標；wide 是橫的畫面，tall 是直的。 */
const VISTAS: Record<string, { x: number; z: number; wide: Frame; tall: Frame }> = {
  // 苗場王子的高樓，左邊是一整排客房
  'naeba-第8高速リフト': { x: 1130, z: 297, wide: { turn: 0.03, aside: 2.3, away: 9, fov: 36 }, tall: { turn: -0.13, aside: -1, away: 13.5, fov: 46 } },
}

/** 首頁的衣架放在人的右邊、往前幾公尺，稍微轉向人；room 是人的右邊要留幾公尺，整個衣架才在畫面裡；斜坡上最多比人低 drop 公尺 */
const STALL = { right: 2.05, ahead: 0.2, turn: 0.12, room: 3.4, drop: 0.25 }
/** 另一種板子插在人的左邊幾公尺。直的畫面人站正中間，板子離畫面邊緣 edge 公尺，才會和右邊的衣架一樣靠邊 */
const PLANTED = { left: 1.75, most: 2.4, edge: 1 }

/** 首頁的路燈立在人後面幾公尺，以及在畫面的哪裡（-1 是左邊緣） */
const LANTERN = { ahead: 15, tall: -0.6, wide: 0.12 }

/** 首頁的路燈把人照得多亮 */
const HOME_WARMTH = 0.45

/** 站在左右哪一邊的人，各自往中間轉一點面對鏡頭（幾個 π） */
const towards = (side: number) => (side < 0 ? 0.9 : 1.08)

/** 小甯站在首頁時，從正對鏡頭再轉開多少（弧度） */
const CANDID = 0.22
/** 揮手幾秒、休息幾秒 */
const WAVING = 3
const WAVES = 5.5
/** 出發時，自己從鏡頭後面往旁邊多少公尺的地方滑進來，以及多快到位 */
const BESIDE_LENS = 1.9
const CATCH_UP = 3.4

/** 鏡頭直接到位時，當作過了這麼多秒 */
const SNAP = 10

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

/** 噴飛時在空中翻一圈多久（秒），以及鏡頭往後拉幾公尺 */
const SOMERSAULT = 0.62
const CHASE = 2.4
const ease = (k: number) => { const t = clamp(k, 0, 1); return t * t * (3 - 2 * t) }

/** 撞到人以後的樣子：往前翻、趴著滑，最後坐起來。輕輕碰到只是跌坐。 */
function sprawl({ blow, age }: Tumble) {
  if (blow === 'bump') return { sit: age < LIE_TIME.bump - 0.2 ? 1 : 0, fall: undefined }
  const t = age - HOLD[blow], up = LIE_TIME[blow] - 0.65, wild = blow === 'blast'
  return {
    sit: age > up && age < LIE_TIME[blow] - 0.18 ? 1 : 0,
    fall: { bare: true, turn: wild ? Math.PI * 2 * clamp(t / SOMERSAULT, 0, 1) : 0, flat: ease((t - (wild ? 0.42 : 0)) / 0.24) * (1 - ease((age - up) / 0.25)) },
  }
}

/** 真實雪場裡的一位玩家：可以朝任何方向滑，鏡頭跟在身後轉。 */
export class MountainRider extends Rider {
  sim: FreeRide
  private readonly resort: Resort
  /** 鏡頭朝向，慢慢追上滑行方向 */
  private aim = 0
  /** 0 在背後，π 在正面 */
  private orbit = 0
  private focusY = 0
  /** 在饅頭道上抬高一點，才看得到前面幾排雪包 */
  private high = 0
  /** 膝蓋彎多少：雪包頂上縮起來，溝裡伸直 */
  private knees = 0
  /** 樹林的大起伏：谷底被壓下去是正的，過頂變輕是負的 */
  private heft = 0
  /** 鏡頭看到的平均坡度，濾掉小起伏 */
  private slope = 0
  private pitch = 0
  private roll = 0
  /** 身體的重量、速度感和腳下的雪 */
  readonly body: Body
  /** 過終點線後過了多久 */
  private rest = 0
  /** 收起滑完的畫面；下一趟滑到山腳會再打開 */
  folded = false
  /** 站在起點等著出發（首頁），以及出發後要給的速度 */
  private waiting = false
  private pace = 0
  /** 首頁的鏡頭要看哪裡；null 是照平常看坡下 */
  private vista: (typeof VISTAS)[string] | null = null
  /** 首頁的開場：壓彎滑過的那一段，以及滑進起點以後過了多久；演完是 null */
  private entrance: { stunt: Stunt | null; real: FreeRide; time: number } | null = null
  /** 鏡頭下一幀直接到位 */
  private snap = false
  /** 首頁人旁邊的衣架；第一次站上首頁才做。beside 是這一趟有擺 */
  private rack: RackView | null = null
  /** 插在人另一邊的板子，還沒換上的那一種；planted 是哪一塊 */
  private standing: StandView | null = null
  private planted: BoardId = 'all'
  /** 黃昏時首頁的路燈 */
  private lantern: HomeLantern | null = null
  private beside = false
  private small = false
  private goods: readonly Outfit[] = []
  /** 鏡頭有多像首頁的構圖 0..1 */
  private posing = 0
  /** 選雙板或單板時站在旁邊的另一個人，選好以後留在原地；沒有的話是 null */
  private mate: { view: SkierView; x: number; z: number; side: number; board: boolean; toe: number } | null = null
  /** 選板子時的構圖；選好以後鏡頭慢慢離開它 */
  private lined = false
  /** 自己站在中線右邊幾公尺，滑出去就回到中線 */
  private side = 0
  private facedBy = 0.82
  private outfit: Outfit | null = null
  /** 站在首頁的是小甯，不是自己 */
  hosted = false
  /** 出發時還在多遠的後面（公尺），以及還剩幾成 */
  private behind = 0
  private late = 0
  /** 坐車時自己轉頭看的角度 */
  private turned = 0
  /** 剛下車，正照著它走 */
  private guide: Alight | null = null
  private steps = 0
  private gait: Alight['gait'] = 'ski'
  /** 下車時鏡頭先留在車站外面看著人滑過來，再慢慢跟到身後；swoop 是還留著幾成 */
  private swoop = 0
  private readonly post = new THREE.Vector3()
  /** 人滑過來時，鏡頭往旁邊讓開多少 */
  private readonly drift = new THREE.Vector3()
  private rival: Rival | null = null
  /** 撞到人時飛掉的雪板和雪杖，以及鏡頭跟著往後拉的程度 0..1 */
  private readonly loose = new Loose()
  private chase = 0
  /** 在樹林區裡，鏡頭往右讓開樹多少公尺 */
  private dodge = 0
  private near = 0
  private view = SPOTS[0]
  /** 鏡頭有多像在樹林裡 0..1 */
  private wooded = 0
  /** 鬆雪裡的深溝 */
  private readonly trench: PowderTrail
  /** 跳得最遠的紀錄（公尺） */
  farthest = 0
  /** 收進護照的小發現 */
  finds: readonly string[] = []

  constructor(stage: Stage, resort: Resort, sim: FreeRide) {
    super(stage, (x, z) => resort.heightAt(x, z), 0.3, 14000)
    this.resort = resort
    this.sim = sim
    this.trench = new PowderTrail(stage.scene, stage.materials, (x, z) => resort.heightAt(x, z), resort.groves.length ? SOFT_GROOVE : undefined)
    this.body = new Body(stage)
  }

  dispose() {
    super.dispose()
    this.body.dispose()
    this.rack?.dispose()
    this.standing?.dispose()
    this.lantern?.dispose()
    discard(this.trench.mesh, this.stage.materials)
  }

  protected clear() {
    super.clear()
    this.entrance = null
    this.late = 0
    this.host(false)
    this.dismiss()
    this.side = 0
    this.lined = this.beside = false
    this.rack?.stow()
    this.standing?.stow()
    this.lantern?.stow()
    this.facedBy = 0.82
    this.loose.clear()
    this.trench.clear()
    this.body.still()
  }

  /** 板子下面的雪，給聲音用；沒有在滑時是 null。 */
  get underfoot() { return this.body.underfoot }

  reset(sim: FreeRide, rival: Rival | null = null) {
    this.sim = sim
    this.rival = rival
    this.clear()
    this.shake = this.orbit = this.rest = this.posing = this.turnAround = 0
    this.folded = false
    this.waiting = false
    this.vista = null
    this.guide = null
    this.swoop = 0
    this.settle()
  }
  /** 鏡頭直接到位，不從遠處滑過去。 */
  settle() {
    const { sim } = this
    this.trail.lift()
    this.trench.lift()
    this.body.surface()
    this.aim = this.facing()
    this.focusY = sim.y
    this.slope = this.slopeAhead()
    this.high = this.chase = this.dodge = this.near = 0
    this.wooded = this.sim.grove ? 1 : 0
    this.mist = this.resort.wildAt(sim.x, sim.z)
    this.loose.clear()
  }
  /** 自己穿的是哪一套。 */
  get wearing() { return this.outfit?.id }
  /** 換成小甯站在首頁，或換回自己。 */
  private host(hosted: boolean) {
    if (this.hosted === hosted) return
    this.hosted = hosted
    const outfit = hosted ? findOutfit(NING) : this.outfit
    if (outfit) super.wear(outfit)
  }
  /** 半側身站在起點，山谷在身後。beside 是旁邊要留位置給衣架，hosted 是由小甯站在那裡。 */
  wait(beside = false, hosted = false) {
    this.waiting = true
    this.host(hosted)
    this.beside = beside
    if (beside && !this.rack) {
      this.rack = new RackView(this.stage.scene, this.stage.materials)
      this.rack.show(this.goods)
      this.standing = new StandView(this.stage.scene, this.stage.materials)
      this.lantern = new HomeLantern(this.stage.scene, this.stage.materials)
    }
    if (beside) this.plant(this.planted)
    this.vista = VISTAS[this.sim.start.id] ?? null
    this.posing = this.turnAround = 1
    this.pace = this.sim.speed
    this.sim.speed = 0
  }
  /** 首頁的開場：先看 stunt 壓彎滑過，再滑進起點停下來；沒有 stunt 就只有滑進來。要先 wait。 */
  enter(stunt: Stunt | null) {
    this.entrance = { stunt, real: this.sim, time: 0 }
    if (stunt) {
      this.sim = stunt.sim
      this.posing = this.turnAround = 0
      this.settle()
    }
  }
  /** 還在演開場。 */
  get entering() { return !!this.entrance }
  /** 壓彎那一段演完，或玩家先按了「開始滑」：回到起點，鏡頭直接換過去。 */
  private cutToStart() {
    const entrance = this.entrance!
    entrance.stunt = null
    this.sim = entrance.real
    this.body.still()
    this.posing = this.turnAround = 1
    this.settle()
    this.snap = true
  }
  /** 出發。led 是小甯先滑出去，自己從鏡頭後面滑進來；回傳她原本站的地方和面向哪裡。 */
  setOff(led = false) {
    if (!this.waiting) return null
    if (this.entrance?.stunt) this.cutToStart()
    this.entrance = null
    this.waiting = false
    this.sim.speed = this.pace
    this.host(false)
    if (!led) return null
    const { sim: { x, z }, camera } = this, turned = this.turnBy(Math.PI * this.facedBy, this.turnAround)
    this.behind = Math.hypot(camera.position.x - x, camera.position.z - z) + 1
    this.late = 1
    this.turnAround = 0
    this.facedBy = 0.82
    return { x, z, turned }
  }
  wear(outfit: Outfit) {
    this.outfit = outfit
    if (!this.hosted) super.wear(outfit)
    this.mate?.view.wear(outfit)
  }
  /** 衣架上掛哪幾套。 */
  stock(goods: readonly Outfit[]) {
    this.goods = goods
    this.rack?.show(goods)
  }
  /** 人旁邊的雪地上插哪一塊板，顏色和站在那裡的人一樣。 */
  plant(board: BoardId) {
    this.planted = board
    const outfit = this.hosted ? findOutfit(NING) : this.outfit
    if (outfit) this.standing?.show(board, outfit)
  }
  /** 擺出衣架，或縮回雪裡。small 是面板佔掉半個畫面的小視窗，鏡頭退遠一點，人才不會被蓋住；swap 是另一邊也插上可以換的板子。 */
  hang(out: boolean, small: boolean, swap: boolean) {
    if (this.rack) this.rack.out = out && this.beside && !this.entrance
    if (this.standing) this.standing.out = swap && this.rack!.out
    // 出發時不動，鏡頭才不會跳一下
    if (out) this.small = small
  }
  /** 衣架在哪裡；沒有擺出來是 null。 */
  get stall() { return this.rack?.out ? this.rack.root : null }
  /** 插在雪地上的板子在哪裡；沒有是 null。 */
  get spare() { return this.standing?.out ? this.standing.root : null }
  /** 兩個人一起站在起點：左邊滑雙板、右邊滑單板，等玩家選。 */
  line(stance: Stance) {
    const { sim } = this, view = new SkierView()
    sim.stance = null
    this.wait()
    this.vista = null
    this.lined = true
    if (this.outfit) view.wear(this.outfit)
    this.stage.scene.add(view.root)
    this.mate = { view, x: 0, z: 0, side: 0, board: true, toe: stance === 'goofy' ? -1 : 1 }
    this.spread(-1)
  }
  /** 選好了：stance 有值是單板。被選到的那個人滑出去，另一個留在原地。 */
  pick(stance: Stance | null) {
    if (!this.mate) return
    this.sim.stance = stance
    this.mate.board = !stance
    this.spread(stance ? 1 : -1)
    this.setOff()
  }
  /** 自己站在哪一邊（-1 左、1 右），另一個人站在對面。 */
  private spread(side: number) {
    const { sim, mate } = this
    this.side = side * APART
    this.facedBy = towards(side)
    if (mate) Object.assign(mate, { side: -side, x: sim.x - Math.cos(sim.heading) * this.side, z: sim.z - Math.sin(sim.heading) * this.side })
  }
  private dismiss() {
    if (this.mate) discard(this.mate.view.root, this.stage.materials)
    this.mate = null
  }
  /** 旁邊那個人的樣子；滑過他身邊以後就收起來。 */
  private accompany(time: number, dt: number, night: number) {
    const { mate, resort, sim: { heading }, camera } = this
    if (!mate) return
    const { x, z, view, side, board, toe } = mate, y = resort.heightAt(x, z)
    if (!this.waiting && Math.hypot(camera.position.x - x, camera.position.z - z) < PASSED) {
      this.dismiss()
      return
    }
    const turned = this.turnBy(Math.PI * towards(side), 1, this.deck, board ? toe : 0)
    const pitch = -Math.atan(resort.tiltAt(x, z, heading)), roll = -Math.atan(resort.tiltAt(x, z, heading + Math.PI / 2, 1))
    view.update({
      position: this.at.set(x, y + 0.06, z), yaw: -heading + turned + Math.sin(time * 0.6 + 2) * 0.1,
      pitch: pitch * Math.cos(turned) - roll * Math.sin(turned), roll: roll * Math.cos(turned) + pitch * Math.sin(turned),
      lean: 0, crouch: 0, air: 0, spin: 0, flip: 0, tumble: 0, speed: 3, visible: true, board: board ? this.stand(0, 1, this.deck, toe) : undefined,
    }, time + 1.3, dt, night)
  }

  hide() {
    this.clear()
    this.skier.root.visible = false
  }

  /** 坐纜車時，用拖曳的轉頭看。 */
  gaze(amount: number) { this.turned += amount }

  /** 坐上纜車。 */
  board() {
    this.trail.lift()
    this.release()
    this.shake = this.turned = 0
  }

  /** 從車上下來。鏡頭留在坐車時的位置；從房子裡走出來的，就在門外等。 */
  dismount(alight: Alight) {
    const { camera, post, resort } = this, { door } = alight.dock
    this.follow(alight)
    this.settle()
    if (alight.timely) this.toast(say.toasts.gotOff, 'good')
    this.swoop = 1
    post.copy(camera.position)
    const { side, ends: [, t] } = alight.dock.lift
    this.drift.set(0, 1, 0)
    if (t) this.drift.set(Math.cos(t.heading) * side * 7, 1, Math.sin(t.heading) * side * 7)
    if (!door) return
    const sin = Math.sin(door.heading), cos = Math.cos(door.heading)
    post.set(door.x + sin * 11 + cos * 6, 0, door.z - cos * 11 + sin * 6)
    post.y = resort.heightAt(post.x, post.z) + 3.4
  }
  /** 照著下車的路走；null 是走完了。 */
  follow(alight: Alight | null) {
    const { sim, stage: { audio, spray } } = this
    this.guide = alight
    this.swoop = alight ? 1 - alight.progress : 0
    sim.steer = 0
    if (!alight) return
    // 踩著雪的腳步聲；穿好雪板時拍掉一點雪
    if (Math.floor(alight.stride) !== this.steps) audio.step()
    this.steps = Math.floor(alight.stride)
    if (alight.gait === 'ski' && this.gait === 'fit') {
      audio.rustle()
      spray.burst(alight.x, alight.y, alight.z, 24, 2.4, 0)
    }
    this.gait = alight.gait
    const { x, y, z, heading, speed, steer } = alight
    Object.assign(sim, { x, y, z, heading, speed, steer })
  }

  /** 鏡頭想看的方向。 */
  private facing() {
    const { sim, resort } = this
    // 在雪包上一直左右換邊，鏡頭看著坡下才不會跟著甩
    if (sim.rhythm) {
      const off = wrap(sim.heading - resort.mogulsAt(sim.x, sim.z, 9)!.field.heading)
      return sim.heading - off * CALM * clamp((1.5 - Math.abs(off)) / 0.6, 0, 1)
    }
    return sim.heading
  }

  /** 鏡頭方向前後一段距離的平均坡度。 */
  private slopeAhead() {
    const { x, z } = this.sim
    const dx = Math.sin(this.aim), dz = -Math.cos(this.aim)
    return (this.resort.slopeHeight(x - dx * 7, z - dz * 7) - this.resort.slopeHeight(x + dx * 17, z + dz * 17)) / 24
  }

  /** 前方的路。不在滑道上時，直直往前看。 */
  private outlook(): Outlook {
    const { sim, resort } = this
    const here = resort.near(sim.x, sim.z).find((n) => n.run === sim.run)
    if (here) return resort.outlook(here.run, here.along, OUTLOOK)
    const sin = Math.sin(sim.heading), cos = Math.cos(sim.heading)
    return { heights: Array.from({ length: OUTLOOK / AHEAD_STEP + 1 }, (_, i) => resort.heightAt(sim.x + sin * i * AHEAD_STEP, sim.z - cos * i * AHEAD_STEP)), junctions: [] }
  }

  /** 滑完一趟，再滑一次要搭的纜車，是離這裡最近的；還不用選的時候是 null。 */
  get exit(): Dock | null {
    const { sim, resort } = this
    if (!sim.finished || this.rest < CHEER_TIME || sim.crash > 0 || sim.atHotel) return null
    return sim.dock ?? resort.nearestDock(sim.x, sim.z, true).dock
  }
  snapshot(): Omit<RideState, 'ascent' | 'alighting' | 'lobby' | 'result' | 'cut' | 'fork' | 'beginner' | 'teaching' | 'lesson'> {
    const { sim, resort, rival, exit } = this
    this.toastsChanged = false
    const run = sim.visited.at(-1), on = run && resort.near(sim.x, sim.z).find((n) => n.run === run)
    const line = resort.toFinish(sim.x, sim.z, sim.run ?? run)
    const behind = sim.finished || !rival ? null : sim.log.behind(rival.trace)
    return {
      slope: Math.round(Math.atan(resort.gradeAlong(sim.x, sim.z, sim.heading, 5)) * DEGREES),
      drop: sim.finished ? 0 : Math.max(0, Math.round(sim.y - resort.heightAt(line.x, line.z))),
      topSpeed: Math.round(sim.log.fastest.speed * 3.6), ahead: this.outlook(),
      air: sim.airborne && sim.airTime > AIR_TIME && sim.log.current ? { height: sim.y - resort.heightAt(sim.x, sim.z), seconds: sim.airTime } : null,
      split: behind === null ? null : { seconds: behind, name: rival!.name },
      speed: Math.round(Math.abs(sim.speed) * 3.6), altitude: Math.round(sim.altitude),
      run: run && !sim.finished && (sim.grove || sim.clearance < 12) ? { name: run.name, level: on ? resort.levelAt(run, on.along) : run.level } : null,
      boost: sim.boost, boosting: sim.boosting, hint: sim.hint,
      moguls: sim.rhythm && { streak: sim.rhythm.streak, next: -Math.sign(sim.rhythm.side) as -1 | 0 | 1 }, weave: sim.grove && { streak: sim.weave.streak, neat: sim.weave.neat }, elapsed: sim.time, finished: sim.finished,
      cheering: sim.finished && this.rest < CHEER_TIME, dock: sim.dock && boardingOf(sim.dock), onward: exit && { again: boardingOf(exit).name }, folded: this.folded,
      hotel: sim.atHotel ? resort.hotel!.name : null, toasts: this.toasts,
    }
  }

  protected handle(e: SimEvent) {
    const { sim } = this
    if (e.type === 'recover') this.loose.clear()
    if (e.type === 'crash' && e.blow && e.blow !== 'bump') {
      for (const o of this.skier.shed()) {
        this.stage.scene.add(o)
        this.loose.fling(o, sim.heading, sim.speed)
      }
    }
    if (e.type === 'crash' && e.tree) for (const side of [-1, 1]) this.shed({ ...e.tree, side })
    const { audio, spray } = this.stage
    switch (e.type) {
      case 'trick':
        audio.trick()
        this.toast(e.name, 'trick')
        break
      case 'near':
        // 樹林區裡一直都貼著樹，改成數連續幾棵
        if (sim.grove) break
        audio.near()
        this.toast(say.toasts.nearMiss, 'good')
        break
      case 'tree':
        audio.whoosh(e.side, clamp(sim.speed / 14, 0.4, 1))
        if (e.brush) {
          audio.rustle()
          this.shake = Math.max(this.shake, 0.2)
        }
        this.shed(e)
        break
      case 'gap':
        audio.weave(e.streak, e.neat)
        this.toastsChanged = true
        break
      case 'pass':
        if (e.streak) audio.polite()
        this.toast(e.streak ? (e.kind === 'lesson' ? say.toasts.school : say.toasts.passed)(e.streak) : say.toasts.tooClose, 'good')
        break
      case 'animal':
        audio.critter()
        // 同一種只在這一趟第一次遇到時說
        if (e.first) this.toast(say.toasts.met(SPECIES[e.kind]), 'place')
        break
      case 'grove':
        audio.polite()
        this.toast(e.best > 2 ? say.toasts.groveGaps(e.name, e.best) : e.clean ? say.toasts.groveClean(e.name) : say.toasts.grove(e.name), 'place', undefined, undefined, LEAP_TOAST)
        break
      case 'found': {
        const fresh = !this.finds.includes(e.id)
        if (fresh) {
          this.finds = [...this.finds, e.id]
          audio.stamp()
        }
        audio.win()
        this.toast(say.toasts.found(e.name), 'place', undefined, fresh ? say.toasts.inPassport : undefined, LEAP_TOAST)
        break
      }
      case 'mogul':
        audio.mogul(e.streak)
        spray.burst(sim.x, sim.y, sim.z, 12, 2.6, sim.speed * 0.5, sim.heading)
        this.toastsChanged = true
        break
      case 'ramp':
        audio.ramp()
        spray.burst(sim.x, sim.y, sim.z, 18, 3, sim.speed * 0.5, sim.heading)
        break
      case 'grind':
        audio.grind(e.kind)
        break
      case 'park':
        audio.polite()
        this.toast(say.toasts.park(e.name, e.count), 'place', undefined, undefined, LEAP_TOAST)
        break
      case 'jolt':
        audio.jolt()
        this.shake = Math.max(this.shake, 0.25)
        spray.burst(sim.x, sim.y, sim.z, 26, 4, sim.speed * 0.4, sim.heading)
        this.toastsChanged = true
        break
      case 'moguls':
        audio.polite()
        this.toast(e.best > 2 ? say.toasts.mogulsStreak(e.best) : say.toasts.moguls, 'place', undefined, undefined, LEAP_TOAST)
        break
      case 'leap': {
        const far = Math.round(e.leap.distance), record = far > this.farthest
        if (record) this.farthest = far
        // 平常只說做了什麼動作，才不會擋住人；破紀錄才說飛了多遠
        if (record) this.toast(say.toasts.flight(e.leap.seconds.toFixed(1), far), 'trick', undefined, say.toasts.farthest, LEAP_TOAST)
        break
      }
      case 'run':
        // 路牌會換成新的名稱
        this.toastsChanged = true
        break
      case 'return':
        this.settle()
        spray.burst(sim.x, sim.y, sim.z, 50, 5, 0)
        this.toast(sim.finished ? say.toasts.toStation : e.lost ? say.toasts.outside : say.toasts.toRun, e.lost ? 'bad' : 'good')
        break
      case 'finish':
        audio.win()
        spray.burst(sim.x, sim.y, sim.z, 70, 6, sim.speed * 0.4, sim.heading)
        this.toastsChanged = true
        break
      default:
        this.handleMotion(e, sim.heading)
    }
  }

  animate(dt: number, time: number, look: Look) {
    const { entrance } = this
    if (entrance?.stunt) {
      if (dt) entrance.stunt.step(dt)
      if (entrance.stunt.done) this.cutToStart()
    } else if (entrance && (entrance.time += dt) >= ARRIVE) this.entrance = null
    const filming = this.entrance?.stunt, sliding = this.entrance && !filming ? arriving(this.entrance.time) : null
    const { sim, resort, body } = this
    const { spray } = this.stage
    // 沒有側滑，但是單板煞車時還是會橫過來
    const ski = sim.heading + sim.slant + this.swing(dt, this.downhill()) + body.halt(sim), scrape = Math.max(body.scrape(sim), body.halting(sim))
    // 斜著落地時雪板橫著刮雪；在箱子和鐵桿上沒有雪可以刮
    this.carving = sim.grind ? 0 : Math.max(sim.airborne || sim.crash > 0 ? 0 : Math.abs(sim.steer) * 0.9 + (sim.braking ? 0.7 : 0), scrape * 1.6)
    this.skidding = sim.grind ? GRIND : scrape
    if (sim.finished) this.rest += dt
    const cheering = this.rest > 0 && this.rest < CHEER_TIME, waiting = this.waiting && !filming
    this.posing = damp(this.posing, waiting ? 1 : 0, 3.2, dt)
    this.turnAround = damp(this.turnAround, waiting ? 1 : 0, 7, dt)
    // 小甯停好以後轉過來看著鏡頭
    if (this.hosted && waiting && !sliding && !this.snap) this.facedBy = damp(this.facedBy, this.towardsLens(ski), 5, dt)
    const turned = this.turnBy(Math.PI * this.facedBy, this.turnAround)
    if (!waiting) this.side = damp(this.side, 0, 1.6, dt)

    const afoot = this.guide && this.guide.gait !== 'ski' ? this.guide : null
    // 角色貼合雪面的前後與左右坡度
    this.pitch = damp(this.pitch, Math.atan(resort.tiltAt(sim.x, sim.z, ski)), 16, dt)
    this.roll = damp(this.roll, -Math.atan(resort.tiltAt(sim.x, sim.z, ski + Math.PI / 2, 1)), 12, dt)
    const bump = sim.rhythm && !sim.airborne ? (sim.y - resort.slopeHeight(sim.x, sim.z)) / MOGUL : 0
    this.heft = damp(this.heft, this.heave(), 9, dt)
    this.knees = damp(this.knees, sim.rhythm ? lerp(-0.3, 0.6, bump) : clamp(this.heft * 1.5, -0.42, 0.55) + (sim.lipIn !== null ? clamp(1 - sim.lipIn / 0.45, 0, 1) * COIL : 0) + (sim.grind ? 0.2 : 0), 18, dt)
    const grip = sim.airborne ? 0.35 : 1, { steer } = sim
    const flat = afoot ? 0 : grip, pitch = -this.pitch * flat, roll = this.roll * flat
    const loose = sim.airborne ? 0 : sim.powder?.depth ?? (sim.grove ? resort.wildAt(sim.x, sim.z) * GROVE_SOFT : 0)
    this.mist = damp(this.mist, resort.wildAt(sim.x, sim.z), 2, dt)
    // 有速度才浮得起來；轉彎壓下去、換邊時又浮上來
    if (afoot || waiting) {
      body.sunk = damp(body.sunk, loose * (lerp(SUNKEN, AFLOAT, clamp((sim.speed - 5) / 13, 0, 1)) + (Math.abs(steer) - 0.5) * PORPOISE), 6, dt)
      body.sinking = 0
      // 樹林裡的雪面本來就有高低，不再疊一層
    } else body.float(dt, sim, loose, steer, sim.powder ? swellAt(sim.x, sim.z) : 0)
    this.at.set(sim.x, sim.y + 0.06 - body.sunk, sim.z)
    if (this.side) {
      const x = sim.x + Math.cos(sim.heading) * this.side, z = sim.z + Math.sin(sim.heading) * this.side
      this.at.set(x, this.at.y + resort.heightAt(x, z) - resort.heightAt(sim.x, sim.z), z)
    }
    if (sliding) this.slideIn(sliding, ski - turned, dt)
    if (this.late > 0.004) this.catchUp(dt)
    const fallen = sim.tumble && sprawl(sim.tumble), flinch = this.flinch(sim)
    const gliding = sim.crash <= 0 && !cheering && !waiting && !afoot
    body.stoke(dt, sim, gliding && !sim.finished, this.slope)
    // 停下來以前愈壓愈低，停好才站直
    const braked = sliding ? Math.min(1, sliding.speed / 7) : 0
    const w = body.weigh(dt, sim, null, !gliding, this.knees)
    this.skier.warm = this.warmth(look, this.at.x, this.at.z)
    this.skier.update({
      position: this.at,
      yaw: -ski + turned - steer * (w ? 0.24 : 0.16) + (waiting ? Math.sin(time * 0.6) * 0.1 : 0) + braked * 0.35,
      // 轉過身時，前後左右的坡度也跟著換邊
      pitch: pitch * Math.cos(turned) - roll * Math.sin(turned) + (w ? clamp(-body.sinking * 0.13, -0.16, 0.2) : 0), roll: roll * Math.cos(turned) + pitch * Math.sin(turned),
      lean: w ? w.lean : sliding ? braked * 0.3 : -steer * (sim.airborne ? 0.12 : 0.36) * (sim.crash > 0 ? 0 : 1) + (sim.braking ? Math.sin(time * 40) * 0.02 : 0),
      crouch: sliding ? braked * 0.55 : cheering || waiting ? 0 : w ? w.crouch : clamp(0.42 + this.knees + sim.charge * 0.6 + (sim.boosting ? 0.65 : 0) + Math.abs(sim.steer) * 0.25 - (sim.airborne ? 0.3 : 0), 0, 1),
      air: cheering ? 1 : sim.airborne ? 1 : 0,
      spin: sim.spin, flip: sim.flip,
      tumble: sim.crash > 0 && !sim.tumble && !flinch ? 1 - sim.crash / sim.down : 0, ...fallen, ...flinch,
      speed: sliding ? 3 + sliding.speed : waiting ? 3 : Math.abs(sim.speed),
      visible: !(sim.invulnerable > 0 && !sim.struck && Math.floor(time * 12) % 2 === 0),
      walk: afoot ? { stride: afoot.stride, pace: afoot.gait === 'walk' ? 1 : 0, carry: true } : undefined,
      wave: this.hosted && waiting && !sliding && time % WAVES < WAVING ? 1 : undefined,
      style: gliding ? body.gesture(sim) : undefined, firm: !!w && !sim.airborne,
      race: sim.tumble ? undefined : w?.race, board: this.stand(ski - sim.heading, this.turnAround),
    }, time, dt, nightOf(look))

    this.accompany(time, dt, nightOf(look))

    if (loose > 0.15 && !afoot) this.wade(dt, loose)
    else this.trench.lift()
    if (afoot) this.trail.lift()
    else this.scatter(dt)
    // 鬆雪裡看到的是深溝，不是細細的雪痕；雪也把聲音悶住
    if (loose > 0.5) this.trail.lift()
    if (afoot) body.underfoot = null
    else body.press(sim, loose)
    this.carving *= 1 - loose * 0.6
    this.skidding *= 1 - loose * 0.8
    this.loose.step(dt, (x, z) => resort.heightAt(x, z))
    this.plough(sim, sim.tumble, dt)
    for (const p of sim.crowd?.near ?? []) this.plough(p, p.thrown, dt)
    // 動物跑過時踢起的雪
    for (const p of sim.wildlife?.puffs ?? []) spray.burst(p.x, p.y, p.z, 6, 1.8, 0)
    if (filming) this.film(filming)
    else {
      this.moveCamera(this.snap ? SNAP : dt, time)
      this.snap = false
    }
    this.rack?.update(dt, nightOf(look))
    this.standing?.update(dt, nightOf(look))
    if (this.lantern) {
      // 只有看得到衣架的首頁才有，和衣架一起收
      this.lantern.out = !!this.rack?.out && lanternsOf(look) > 0
      this.lantern.update(dt)
    }
  }

  /** 人被黃昏的橘燈照得多亮。 */
  private warmth(look: Look, x: number, z: number) {
    const level = lanternsOf(look)
    return level ? Math.max(level * this.resort.lanternLight(x, z), (this.lantern?.level ?? 0) * HOME_WARMTH) : 0
  }
  /** 雪板朝 ski 時，身體要轉幾個 π 才面對鏡頭。 */
  private towardsLens(ski: number) {
    const { sim: { x, z }, camera: { position } } = this, turn = ski - Math.atan2(position.x - x, z - position.z) - CANDID
    return (((turn / Math.PI) % 2) + 2) % 2
  }
  /** 從鏡頭後面滑到自己該在的地方。 */
  private catchUp(dt: number) {
    const { sim, resort, at } = this, sin = Math.sin(sim.heading), cos = Math.cos(sim.heading)
    this.late = damp(this.late, 0, CATCH_UP, dt)
    const back = this.behind * this.late, aside = BESIDE_LENS * this.late, x = sim.x - sin * back + cos * aside, z = sim.z + cos * back + sin * aside
    at.set(x, at.y + resort.heightAt(x, z) - resort.heightAt(sim.x, sim.z), z)
  }
  /** 開場壓彎的那一段：鏡頭貼著雪面，跟在旁邊拍。 */
  private film(stunt: Stunt) {
    const { sim } = stunt, { resort, camera, eye } = this, { x, z } = besideOf(resort, stunt)
    // 橫的畫面左邊是標題和按鈕，人往右讓；直的上面是標題，鏡頭退遠一點
    const wide = camera.aspect >= 1, back = wide ? 1 : 1.18, shift = wide ? 1.3 : 0, dx = sim.x - x, dz = sim.z - z, long = Math.hypot(dx, dz), sx = (dz / long) * shift, sz = (-dx / long) * shift
    eye.set(sim.x - dx * back + sx, 0, sim.z - dz * back + sz)
    eye.y = Math.max(sim.y + BESIDE.rise, resort.heightAt(eye.x, eye.z) + 0.5)
    camera.position.copy(eye)
    camera.lookAt(this.look.set(sim.x + sx, sim.y + (wide ? BESIDE.aim : BESIDE.tall), sim.z + sz))
    this.setFov(wide ? BESIDE.wide : BESIDE.fov)
  }
  /** 開場的最後：順著雪板從旁邊滑到起點，雪往前噴。way 是雪板的方向。 */
  private slideIn({ far, speed }: { far: number; speed: number }, way: number, dt: number) {
    const { sim, resort, at, stage: { spray } } = this, sin = Math.sin(way), cos = Math.cos(way), x = sim.x - sin * far, z = sim.z + cos * far
    at.set(x, at.y + resort.heightAt(x, z) - resort.heightAt(sim.x, sim.z), z)
    for (let n = Math.floor(speed * 14 * dt + Math.random()); n > 0; n--) {
      const along = speed * (0.5 + Math.random() * 0.6), side = (Math.random() - 0.5) * 2.4
      spray.emit(x + sin * 0.6, at.y + 0.1, z - cos * 0.6, sin * along + cos * side, 1 + Math.random() * 2.6, -cos * along + sin * side, 0.05 + Math.random() * 0.12, 0.5 + Math.random() * 0.4)
    }
  }

  /** 樹上的雪被風帶下來：一塊一塊往下掉，旁邊揚起細細的雪霧。 */
  private shed({ x, z, scale, tall, side }: { x: number; z: number; scale: number; tall: number; side: number }) {
    const { sim, stage: { spray }, resort } = this, sin = Math.sin(sim.heading), cos = Math.cos(sim.heading), y = resort.heightAt(x, z)
    // 往玩家這邊掉，也被帶著往前一點，才看得到
    for (let i = 0; i < 60; i++) {
      const high = Math.random(), a = Math.random() * Math.PI * 2, r = lerp(1.5, 0.5, high) * scale, near = -side * Math.random() * 0.9, along = sim.speed * (0.15 + Math.random() * 0.4)
      const at = [x + Math.cos(a) * r, y + lerp(1.7, 3, high) * scale * tall, z + Math.sin(a) * r] as const
      if (i % 4) spray.emit(...at, cos * near + sin * along, 0.4 - Math.random() * 1.5, sin * near - cos * along, 0.03 + Math.random() ** 2 * 0.09, 0.8 + Math.random() * 0.5)
      else spray.mist.emit(...at, (cos * near + sin * along) * 1.6, -0.6 - Math.random() * 1.6, (sin * near - cos * along) * 1.6, 0.7 + Math.random() * 0.8, 0.8 + Math.random() * 0.8)
    }
  }

  /** 在鬆雪裡滑：身後是一道深溝和雪霧，轉彎時雪往外撲。 */
  private wade(dt: number, depth: number) {
    const { sim, stage: { spray } } = this, { speed } = sim, sin = Math.sin(sim.heading), cos = Math.cos(sim.heading)
    if (sim.crash > 0 || speed < 0.5) this.trench.lift()
    else this.trench.mark(sim.x - sin * 0.6, sim.z + cos * 0.6, depth)
    billow(spray, dt, sim, depth, sim.steer, this.slope)
  }

  /** 摔倒的人在雪上滑，兩邊推起雪花。 */
  private plough({ x, y, z }: { x: number; y: number; z: number }, tumble: Tumble | null, dt: number) {
    if (!tumble || tumble.height > 0 || tumble.speed < 1.5) return
    const { spray } = this.stage, sin = Math.sin(tumble.way), cos = Math.cos(tumble.way)
    for (let n = Math.floor(tumble.speed * 7 * dt + Math.random()); n > 0; n--) {
      const push = (Math.random() < 0.5 ? -1 : 1) * (1 + Math.random() * 3), along = tumble.speed * (0.4 + Math.random() * 0.5)
      spray.emit(x + sin * 0.5, y + 0.15, z - cos * 0.5, cos * push + sin * along, 1.5 + Math.random() * 3, sin * push - cos * along, 0.05 + Math.random() * 0.13, 0.5 + Math.random() * 0.4)
    }
  }

  /** 腳下的雪面往哪個方向是山下。 */
  private downhill() {
    const { east, south } = this.resort.slopeAt(this.sim.x, this.sim.z)
    return Math.hypot(east, south) < 0.02 ? this.sim.heading : Math.atan2(-east, south)
  }
  /** 雪痕與雪花。 */
  private scatter(dt: number) {
    const { sim } = this, { spray } = this.stage
    const sin = Math.sin(sim.heading), cos = Math.cos(sim.heading)
    if (sim.airborne || sim.grind || sim.crash > 0 || sim.speed < 0.5) this.trail.lift()
    else if (sim.toe) this.trail.mark(sim.x - sin * 0.4, sim.z + cos * 0.4, this.body.groove, this.body.groove)
    else this.trail.mark(sim.x - sin * 0.4, sim.z + cos * 0.4)
    const amount = (this.carving * sim.speed * 5 + (sim.boosting ? 90 : 0)) * dt
    for (let n = Math.floor(amount + Math.random()); n > 0; n--) {
      const side = Math.abs(sim.steer) > 0.15 ? -Math.sign(sim.steer) : Math.random() < 0.5 ? -1 : 1
      const r = Math.random(), out = side * (0.25 + r * 0.3), push = side * (1.5 + r * 5), back = 0.5 + r
      const along = sim.speed * (0.35 + Math.random() * 0.3)
      spray.emit(
        sim.x + cos * out - sin * back, sim.y + 0.12 + this.slope * back, sim.z + sin * out + cos * back,
        cos * push + sin * along, 1.5 + Math.random() * 3.4, sin * push - cos * along,
        0.04 + Math.random() * 0.11, 0.45 + Math.random() * 0.4,
      )
    }
  }

  /** 坐在纜車上的樣子與鏡頭。從正面看著山谷開始，慢慢繞到背後看山頂；左右鍵可以自己轉。 */
  animateAscent(ascent: Ascent, dt: number, time: number, look: Look) {
    const { car, dock, along, shot, progress } = ascent
    this.body.still()
    const { camera, resort } = this
    const gondola = dock.lift.kind === 'gondola'
    const sin = Math.sin(car.heading), cos = -Math.cos(car.heading)
    // 吊椅要往前坐一點，雪板才會懸在外面；車廂裡要往後站，雪板才不會穿出去
    const forward = gondola ? -0.32 : 0.42
    this.at.set(car.x + sin * forward, car.y - SEAT[dock.lift.kind], car.z + cos * forward)
    this.skier.warm = this.warmth(look, car.x, car.z)
    // 坐著面向前方，單板就橫在腳下
    this.skier.update({
      position: this.at, yaw: -car.heading + this.turnBy(0, 1),
      // 快到站時翹起板頭，才不會插進雪裡
      pitch: gondola ? 0 : clamp((along - dock.to + NEAR) / 5, 0, 1) * clamp((dock.to - along) / 2, 0, 1) * 0.22, lean: Math.sin(time * 1.1 + along * 0.02) * 0.04,
      crouch: 1, air: 0, spin: 0, flip: 0, tumble: 0, speed: 0, visible: true, board: this.stand(0, 1),
    }, time, dt, nightOf(look))
    this.trail.lift()

    const input = this.readInput()
    this.turned += input.steer * 1.7 * dt
    const start = [0.86, 0.6, 0.3][shot] ?? 0.86
    // 鏡頭繞在外側，對面下山的車廂才不會擋住
    const yaw = car.heading - dock.lift.side * Math.PI * lerp(start, 0.14, progress) + this.turned
    const dx = Math.sin(yaw), dz = -Math.cos(yaw), distance = gondola ? 9.2 : 7.6
    const centre = car.y - 2.5
    // 順著纜繩的坡度抬高鏡頭，在前面時才不會鑽進山坡
    const uphill = -(dx * sin + dz * cos) * distance
    this.eye.set(car.x - dx * distance, centre + 1.9 + Math.max(uphill * car.grade * 0.9, -2.2), car.z - dz * distance)
    this.eye.y = Math.max(this.eye.y, resort.heightAt(this.eye.x, this.eye.z) + 2)
    camera.position.copy(this.eye)
    camera.lookAt(this.look.set(car.x + dx * 4, centre - 0.2, car.z + dz * 4))
    this.setFov(camera.aspect < 1 ? 74 : 62)
  }

  /** 樹林裡鏡頭站哪裡才看得到人：往右讓開 aside（負值是往左）、往前靠近 closer 公尺。dx、dz 是鏡頭看的方向，distance 是離人多遠。 */
  private peek(dx: number, dz: number, distance: number) {
    const { sim, resort, view } = this, i = Math.floor((sim.x - (dx * distance) / 2) / TREE_CELL), j = Math.floor((sim.z - (dz * distance) / 2) / TREE_CELL)
    // 鏡頭移動要一點時間，所以也看樹再過一下會到哪裡
    const trees: { back: number; side: number; wide: number }[] = []
    for (let a = i - 2; a <= i + 2; a++) {
      for (let b = j - 2; b <= j + 2; b++) {
        const tree = resort.treeAt(a, b)
        if (!tree) continue
        const x = tree.x - sim.x, z = tree.z - sim.z, back = -(x * dx + z * dz)
        if (back > -2.5 && back < distance + 3) for (const soon of [0, 1.4]) trees.push({ back: back + soon, side: z * dx - x * dz, wide: (tree.frosted ? CLEAR_BARE : CLEAR) * tree.scale })
      }
    }
    let best = view, least = Infinity
    for (const spot of SPOTS) {
      const far = distance - spot.closer, long = Math.hypot(far, spot.aside)
      let cost = Math.abs(spot.aside) * 0.5 + spot.closer * 0.6 + (Math.abs(spot.aside - view.aside) + Math.abs(spot.closer - view.closer)) * 0.35
      for (const { back, side, wide } of trees) {
        // 樹離「鏡頭看到人」的那條線多近
        const along = clamp((back * far + side * spot.aside) / (long * long), 0, 1)
        const gap = Math.hypot(back - far * along, side - spot.aside * along)
        // 就站在樹旁邊的人，樹幹擋不到，只要鏡頭那一頭讓開
        cost += Math.max(0, wide * lerp(0.45, 1, Math.min(1, along * 2)) - gap) * 8
      }
      if (cost < least) [best, least] = [spot, cost]
    }
    return best
  }

  /** 滑過大起伏時，雪面的彎度把人壓下去（正）或讓人變輕（負）幾個重力。 */
  private heave() {
    const { sim, resort } = this
    if (!sim.grove?.grove.relief || sim.airborne || sim.crash > 0) return 0
    const dx = Math.sin(sim.heading) * HEFT_SPAN, dz = -Math.cos(sim.heading) * HEFT_SPAN
    const curve = (resort.slopeHeight(sim.x + dx, sim.z + dz) + resort.slopeHeight(sim.x - dx, sim.z - dz) - resort.slopeHeight(sim.x, sim.z) * 2) / HEFT_SPAN ** 2
    return clamp((curve * sim.speed ** 2) / 9.8, -0.6, 0.8)
  }

  /** 隧道裡鏡頭放低、靠近一點，而且不會跑到牆和屋頂外面。dx、dz 是鏡頭看的方向，rx、rz 是它的右邊。 */
  private duck(dx: number, dz: number, rx: number, rz: number, distance: number, dt: number) {
    const { sim, resort, eye } = this, bridge = sim.below ? resort.bridges.find((b) => b.covers(sim.x, sim.z)) : undefined
    this.stoop = damp(this.stoop, bridge ? 1 : 0, 5, dt)
    this.roofed = 0
    if (this.stoop < 0.01) return
    const back = distance * 0.8, aside = (sim.x - dx * back - eye.x) * rx + (sim.z - dz * back - eye.z) * rz
    eye.x = lerp(eye.x, eye.x + rx * aside + dx * distance * 0.2, this.stoop)
    eye.z = lerp(eye.z, eye.z + rz * aside + dz * distance * 0.2, this.stoop)
    eye.y = Math.max(lerp(eye.y, this.focusY + STOOPED + this.slope * back * 0.5, this.stoop), resort.heightAt(eye.x, eye.z) + 1)
    this.look.y = lerp(this.look.y, this.focusY + 1.1 - this.slope * 8, this.stoop)
    const at = bridge?.spot(eye.x, eye.z)
    this.roofed = at ? clamp(-at.past / 3, 0, 1) : 0
    if (!bridge || !at || at.past > 0.5) return
    const over = Math.sign(at.v) * Math.max(0, Math.abs(at.v) - (BORE - 1.2)), way = resort.pointOn(bridge.under, at.t).heading
    eye.x -= Math.cos(way) * over
    eye.z -= Math.sin(way) * over
    eye.y = Math.min(eye.y, bridge.roofAt(at.t, at.v - over) - 0.5)
  }
  private stoop = 0
  /** 鏡頭在隧道裡多深 0..1 */
  roofed = 0

  private moveCamera(dt: number, time: number) {
    const { sim, camera, resort, body } = this
    this.high = damp(this.high, sim.rhythm ? 1 : 0, 2.5, dt)
    this.orbit = damp(this.orbit, this.held.has('look') ? Math.PI * 0.94 : 0, 10, dt)
    // 摔倒時方向會亂，先停住
    if (sim.crash <= 0) this.aim += wrap(this.facing() - this.aim) * (1 - Math.exp(-3.6 * dt))
    this.slope = damp(this.slope, this.slopeAhead(), 3.2, dt)
    const ground = resort.heightAt(sim.x, sim.z), bump = ground - resort.slopeHeight(sim.x, sim.z)
    this.focusY = damp(this.focusY, lerp(ground, sim.y, 0.6) - bump * (1 - BOB) - this.heft * HEFT_DIP, 16, dt)
    this.shake = damp(this.shake, 0, 5, dt)
    this.chase = damp(this.chase, sim.tumble?.blow === 'blast' ? 1 : 0, 3.5, dt)

    const facing = (1 - Math.cos(this.orbit)) / 2, wide = camera.aspect >= 1, pose = this.posing
    // 首頁的面板在左邊，角色移到右邊
    const { vista } = this, frame = (this.lined ? LINED : vista)?.[wide ? 'wide' : 'tall']
    const fov = frame?.fov ?? (wide ? 52 : 74), lens = Math.tan((fov * Math.PI) / 360) * camera.aspect, center = this.beside && !wide
    // 直的畫面人站正中間，左邊是板子、右邊是衣架（使用者要的）；細長的手機退遠一點才放得下
    const away = Math.max((frame?.away ?? (wide ? 5.8 : 7.6)) * (this.beside && this.small ? 1.28 : 1), center ? STALL.room / lens : 0), usual = (frame?.aside ?? (wide ? 1.5 : 0)) * (wide ? Math.min(1.5, camera.aspect / 1.6) : 1)
    // 橫的畫面旁邊有衣架時往左讓，右邊才放得下
    const shift = pose * (center ? 0 : this.beside ? Math.min(usual, lens * away - STALL.room) : usual)
    const gaze = vista && frame ? wrap(Math.atan2(vista.x - sim.x, sim.z - vista.z) + frame.turn - this.aim) * pose : 0
    const yaw = this.aim + this.orbit + gaze
    const dx = Math.sin(yaw), dz = -Math.cos(yaw), rx = -dz, rz = dx
    const distance = lerp(lerp(7.4, 6.2, facing), away, pose) + this.chase * CHASE
    // 在背後時沿著坡面抬高；繞到正面時人在上坡側，鏡頭要放低
    const rise = lerp(this.slope * distance + lerp(2.9, 1.7, pose) + this.high * OVERLOOK, -this.slope * distance + 1.9, facing)
    this.eye.set(sim.x - dx * distance - rx * shift, this.focusY + rise, sim.z - dz * distance - rz * shift)
    this.eye.y = Math.max(this.eye.y, resort.heightAt(this.eye.x, this.eye.z) + 1.2)
    const reach = lerp(lerp(15, 1, facing), 7, pose)
    // 直拿手機的首頁上面是卡片、下面是按鈕，退遠一點、看低一點，人才在中間不被擋住
    this.look.set(sim.x + dx * reach - rx * shift, this.focusY + lerp(lerp(1.7 - this.high * 0.5, frame?.up ?? (wide ? 1.5 : 0.6), pose) - this.slope * reach, 1.5, facing), sim.z + dz * reach - rz * shift)

    this.wooded = damp(this.wooded, (sim.grove || sim.woods) && this.swoop <= 0 ? 1 - facing : 0, 2, dt)
    this.eye.x += dx * CLOSER * this.wooded
    this.eye.z += dz * CLOSER * this.wooded
    this.eye.y = Math.max(this.eye.y - LOWER * this.wooded, resort.heightAt(this.eye.x, this.eye.z) + 1.2)
    this.look.y += UPWARD * this.wooded
    this.view = (sim.grove || sim.woods) && this.swoop <= 0 ? this.peek(dx, dz, distance - CLOSER) : SPOTS[0]
    this.dodge = damp(this.dodge, this.view.aside, 7, dt)
    this.near = damp(this.near, this.view.closer, 7, dt)
    this.eye.x += rx * this.dodge + dx * this.near
    this.eye.z += rz * this.dodge + dz * this.near
    if (sim.powder) this.eye.y -= (body.sunk - 0.36) * 0.3
    const behind = (1 - facing) * (1 - this.wooded)
    body.follow(dt, sim, this.eye, this.look, { dx, dz }, this.slope, {
      moving: !sim.finished && !this.waiting, close: behind * (1 - pose) * (1 - this.high), high: behind, front: facing,
      floor: (x, z) => resort.heightAt(x, z),
    })
    this.duck(dx, dz, rx, rz, distance, dt)
    if (this.swoop > 0) body.rushing.strength = 0
    const rattle = this.shake * 0.28 + this.skidding * 0.035, t = time * 38
    camera.position.set(this.eye.x + Math.sin(t) * rattle, this.eye.y + Math.sin(t * 1.3 + 1) * rattle, this.eye.z)
    camera.lookAt(this.look)
    camera.rotateZ(-sim.steer * 0.04 * (1 - facing))
    const rush = clamp((Math.abs(sim.speed) - 14) / 24, 0, 1)
    if (this.swoop > 0) {
      const keep = this.swoop * this.swoop * (3 - 2 * this.swoop), { position } = camera
      position.lerp(this.eye.copy(this.post).addScaledVector(this.drift, 1 - this.swoop), keep)
      // 人從鏡頭旁邊滑過去時，不要貼得太近
      const px = position.x - sim.x, pz = position.z - sim.z, near = Math.max(0.01, Math.hypot(px, pz)), away = Math.max(1, BERTH / near)
      position.x = sim.x + px * away
      position.z = sim.z + pz * away
      position.y = Math.max(position.y, resort.heightAt(position.x, position.z) + 1.4)
      camera.lookAt(this.look.lerp(this.at.set(sim.x, sim.y + 1.6, sim.z), Math.min(1, keep * 2.5)))
    }
    if (this.waiting && this.beside) {
      const x = sim.x + rx * STALL.right + dx * STALL.ahead, z = sim.z + rz * STALL.right + dz * STALL.ahead
      this.rack!.place(x, resort.heightAt(x, z), z, Math.atan2(this.eye.x - x, this.eye.z - z) - STALL.turn, ground - STALL.drop)
      const left = center ? clamp(lens * away - PLANTED.edge, PLANTED.left, PLANTED.most) : PLANTED.left, sx = sim.x - rx * left, sz = sim.z - rz * left
      this.standing!.place(sx, resort.heightAt(sx, sz), sz, Math.atan2(this.eye.x - sx, this.eye.z - sz))
      // 照畫面上的位置算，每一種大小的畫面都看得到燈泡
      const over = lens * (away + LANTERN.ahead) * (wide ? LANTERN.wide : LANTERN.tall) - shift
      this.lantern!.place(resort, sim.x + dx * LANTERN.ahead + rx * over, sim.z + dz * LANTERN.ahead + rz * over)
    }
    this.setFov(damp(camera.fov, lerp(wide ? 60 : 74, fov, pose) + Math.max(rush * 10, body.wider) + (sim.boosting ? 7 : 0) + this.chase * 6 + (sim.grove?.grove.relief ? clamp((sim.speed - 8) / 4.5, 0, 1) * HEFT_FOV : 0), 5, dt))
  }
}
