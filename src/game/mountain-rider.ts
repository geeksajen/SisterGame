import * as THREE from 'three'
import { snowSwell } from './drift'
import { SEAT, type Alight } from './alight'
import { NEAR, type Ascent } from './ascent'
import type { BoardId } from './carve'
import { CarveLook } from './carve-look'
import { CarveRide } from './carve-ride'
import type { FreeRide, Hint } from './freeride'
import type { LessonState } from './lesson'
import type { Lobby } from './lobby'
import type { Dock, Level, Lift, Outlook, Resort } from './resort'
import type { RideResult } from './resort-mode'
import { MOGUL } from './moguls'
import { Rider, type Stage, type Toast } from './rider'
import { AHEAD_STEP, TREE_CELL } from './resort'
import { HOLD, LIE_TIME, type Tumble } from './knock'
import { PowderTrail, RushingSnow, SOFT_GROOVE } from './view/effects'
import { Loose } from './view/loose'
import { discard } from './view/discard'
import type { Door, Ease, RoomId } from './rooms'
import type { SimEvent } from './skater'
import { clamp, damp, lerp } from './terrain'
import { nightOf, type Look } from './themes'
import { SPECIES } from './wildlife'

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
  /** 競速操控用的雪板；輕鬆操控時是 null */
  board: BoardId | null
  /** 加速能量，以及正在加速；競速操控時是蹲多低 */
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
  /** 滑完一趟，接下來可以搭的纜車，第一條是最近的；還沒滑完、正在歡呼或在飯店門口時是 null */
  onward: Onward[] | null
  /** 玩家把「接下來去哪裡」收起來了，想在山腳自己滑 */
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
/** 滑完一趟可以搭的纜車；why 是為什麼列出來：再滑同一個起點、更高，或只是換個地方 */
export type Onward = Boarding & { why: 'again' | 'higher' | 'other' }

export const boardingOf = ({ lift, then, start }: Dock): Boarding => ({
  name: then ? `${lift.name}，轉${then.lift.name}` : lift.name, kind: lift.kind, rise: Math.round((then ?? { lift }).lift.supports.at(-1)!.y - lift.supports[0].y),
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
/** 競速操控時，鏡頭有多少跟著滑道的方向；左右刻滑時，前方的人和路口才不會一直甩出畫面 */
const STEADY = 0.45
/** 在饅頭道上，鏡頭有多少看著坡下；以及雪包的起伏，鏡頭只跟著幾成 */
const CALM = 0.8
const BOB = 0.2
/** 大起伏上看前後幾公尺的彎度，以及鏡頭跟著沉下去和浮起來多少（公尺）、視角張開多少（度） */
const HEFT_SPAN = 5
/** 重量感：身體用彈簧跟上雪板。pull 愈大跟得愈緊，drag 愈大愈不會晃 */
const BODY = { easy: { pull: 55, drag: 11 }, race: { pull: 260, drag: 27 } }
/** 速度感：衝得最快時鏡頭靠近、放低幾公尺，視野多寬幾度 */
const RUSH = { closer: 2.3, lower: 1.15, wider: 13 }
/** 鬆雪浮沉：swell 跟著雪面、press 壓著轉彎各上下多少（公尺），pop 換邊時往上浮多快（公尺／秒） */
const FLOAT = { swell: 0.3, press: 0.2, pop: 1.7 }
const HEFT_DIP = 0.55
const HEFT_FOV = 7
/** 以及抬高幾公尺 */
const OVERLOOK = 1.5
/** 下車時鏡頭離人至少多遠（公尺） */
const BERTH = 6

/** 在鬆雪裡：慢的時候陷多深、有速度浮起來以後還陷多深（公尺），以及換邊時起伏多少 */
const SUNKEN = 0.5
const AFLOAT = 0.3
const PORPOISE = 0.18
/** 樹林區沒壓過的雪看起來有多鬆 0..1；只是樣子，不影響速度 */
const GROVE_SOFT = 0.95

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
interface Frame { turn: number; aside: number; away: number; fov: number }
/** 首頁站在這些起點時，鏡頭不看坡下，改看山腳的地標；wide 是橫的畫面，tall 是直的。 */
const VISTAS: Record<string, { x: number; z: number; wide: Frame; tall: Frame }> = {
  // 苗場王子的高樓，左邊是一整排客房
  'naeba-第8高速リフト': { x: 1130, z: 297, wide: { turn: 0.03, aside: 2.3, away: 9, fov: 36 }, tall: { turn: -0.13, aside: -1, away: 13.5, fov: 46 } },
}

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
  /** 競速操控看低一點，慢慢換過去 */
  private low = 0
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
  /** 競速操控時的樣子 */
  private readonly style = new CarveLook()
  /** 過終點線後過了多久 */
  private rest = 0
  /** 收起「接下來去哪裡」；下一趟滑到山腳會再打開 */
  folded = false
  /** 站在起點等著出發（首頁），以及出發後要給的速度 */
  private waiting = false
  private pace = 0
  /** 首頁的鏡頭要看哪裡；null 是照平常看坡下 */
  private vista: (typeof VISTAS)[string] | null = null
  /** 鏡頭有多像首頁的構圖 0..1 */
  private posing = 0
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
  /** 鬆雪裡的深溝，以及陷進雪裡多深（公尺） */
  private readonly trench: PowderTrail
  private sunk = 0
  /** 浮沉的速度（公尺／秒，正的是往下） */
  private sinking = 0
  /** 上一次壓在哪一邊，換邊時浮起來 */
  private leaned = 0
  /** 從旁邊飛過的雪粒，以及鏡頭有多像在衝 0..1 */
  private readonly rushing: RushingSnow
  private rush = 0
  private loft = 0
  /** 跳得最遠的紀錄（公尺） */
  farthest = 0
  /** 收進護照的小發現 */
  finds: readonly string[] = []

  constructor(stage: Stage, resort: Resort, sim: FreeRide) {
    super(stage, (x, z) => resort.heightAt(x, z), 0.3, 14000)
    this.resort = resort
    this.sim = sim
    this.trench = new PowderTrail(stage.scene, stage.materials, (x, z) => resort.heightAt(x, z), resort.groves.length ? SOFT_GROOVE : undefined)
    this.rushing = new RushingSnow(stage.scene)
  }

  dispose() {
    super.dispose()
    discard(this.rushing.mesh, this.stage.materials)
    discard(this.trench.mesh, this.stage.materials)
  }

  protected clear() {
    super.clear()
    this.loose.clear()
    this.trench.clear()
    this.rushing.strength = this.rush = 0
  }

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
    this.style.reset()
    this.settle()
  }
  /** 鏡頭直接到位，不從遠處滑過去。 */
  settle() {
    const { sim } = this
    this.trail.lift()
    this.trench.lift()
    this.sunk = this.sinking = this.leaned = 0
    this.aim = this.facing()
    this.focusY = sim.y
    this.slope = this.slopeAhead()
    this.low = this.carver ? 1 : 0
    this.high = this.chase = this.dodge = this.near = 0
    this.wooded = this.sim.grove ? 1 : 0
    this.mist = this.resort.wildAt(sim.x, sim.z)
    this.loose.clear()
  }
  /** 半側身站在起點，山谷在身後。 */
  wait() {
    this.waiting = true
    this.vista = VISTAS[this.sim.start.id] ?? null
    this.posing = this.turnAround = 1
    this.pace = this.sim.speed
    this.sim.speed = 0
  }
  setOff() {
    if (!this.waiting) return
    this.waiting = false
    this.sim.speed = this.pace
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
    if (alight.timely) this.toast('下車時機剛剛好！', 'good')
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

  /** 正在用競速操控滑；過了終點線、在饅頭道和樹林裡是輕鬆的滑法。 */
  private get carver() { return this.sim instanceof CarveRide && !this.sim.finished && !this.sim.rhythm && !this.sim.grove ? this.sim : null }

  /** 鏡頭想看的方向。 */
  private facing() {
    const { sim, resort } = this
    // 在雪包上一直左右換邊，鏡頭看著坡下才不會跟著甩
    if (sim.rhythm) {
      const off = wrap(sim.heading - resort.mogulsAt(sim.x, sim.z, 9)!.field.heading)
      return sim.heading - off * CALM * clamp((1.5 - Math.abs(off)) / 0.6, 0, 1)
    }
    const here = this.carver && sim.run && resort.near(sim.x, sim.z).find((n) => n.run === sim.run)
    if (!here) return sim.heading
    const off = wrap(resort.pointOn(here.run, here.along + 14).heading - sim.heading)
    // 往別的方向滑，或離開滑道時，就完全跟著自己
    return sim.heading + off * STEADY * clamp((1.5 - Math.abs(off)) / 0.6, 0, 1) * clamp(1 - sim.clearance / 10, 0, 1)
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

  /** 滑完一趟可以搭哪幾條纜車；還不用選的時候是空的。 */
  get exits(): Dock[] {
    const { sim, resort } = this
    if (!sim.finished || this.rest < CHEER_TIME || sim.crash > 0 || sim.atHotel) return []
    const here = sim.dock ?? resort.nearestDock(sim.x, sim.z, true).dock, levels = (sim.visited.length ? sim.visited : [sim.start.run]).map((r) => r.level)
    const other = resort.onward(here, sim.start, levels.includes('advanced') ? 'advanced' : levels.includes('intermediate') ? 'intermediate' : 'easy')
    return other ? [here, other] : [here]
  }
  private onward(): Onward[] | null {
    const { exits, sim } = this
    if (!exits.length) return null
    return exits.map((d) => ({ ...boardingOf(d), why: d.start === sim.start ? 'again' : d.start.drop > Math.max(sim.start.drop, exits[0].start.drop) ? 'higher' : 'other' }))
  }

  snapshot(): Omit<RideState, 'ascent' | 'alighting' | 'lobby' | 'result' | 'cut' | 'fork' | 'beginner' | 'lesson'> {
    const { sim, resort, rival } = this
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
      ...(sim instanceof CarveRide ? { board: sim.board.id, boost: sim.tuck, boosting: sim.tuck > 0.6 } : { board: null, boost: sim.boost, boosting: sim.boosting }), hint: sim.hint,
      moguls: sim.rhythm && { streak: sim.rhythm.streak, next: -Math.sign(sim.rhythm.side) as -1 | 0 | 1 }, weave: sim.grove && { streak: sim.weave.streak, neat: sim.weave.neat }, elapsed: sim.time, finished: sim.finished,
      cheering: sim.finished && this.rest < CHEER_TIME, dock: sim.dock && boardingOf(sim.dock), onward: this.onward(), folded: this.folded,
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
        this.toast('擦身而過', 'good')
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
        this.toast(e.streak ? `${e.kind === 'lesson' ? '繞過滑雪教室' : '漂亮繞過'}${e.streak > 1 ? ` ×${e.streak}` : ''}` : '離別人太近了', 'good')
        break
      case 'animal':
        audio.critter()
        // 同一種只在這一趟第一次遇到時說
        if (e.first) this.toast(`遇到${SPECIES[e.kind]}了！`, 'place')
        break
      case 'grove':
        audio.polite()
        this.toast(e.best > 2 ? `穿過${e.name}，連續 ${e.best} 道縫！` : e.clean ? `穿過${e.name}，一棵樹都沒撞到！` : `穿過${e.name}了！`, 'place', undefined, undefined, LEAP_TOAST)
        break
      case 'found': {
        const fresh = !this.finds.includes(e.id)
        if (fresh) {
          this.finds = [...this.finds, e.id]
          audio.stamp()
        }
        audio.win()
        this.toast(`發現${e.name}！`, 'place', undefined, fresh ? '收進護照' : undefined, LEAP_TOAST)
        break
      }
      case 'mogul':
        audio.mogul(e.streak)
        spray.burst(sim.x, sim.y, sim.z, 12, 2.6, sim.speed * 0.5, sim.heading)
        this.toastsChanged = true
        break
      case 'jolt':
        audio.jolt()
        this.shake = Math.max(this.shake, 0.25)
        spray.burst(sim.x, sim.y, sim.z, 26, 4, sim.speed * 0.4, sim.heading)
        this.toastsChanged = true
        break
      case 'moguls':
        audio.polite()
        this.toast(e.best > 2 ? `滑完饅頭道，連續 ${e.best} 顆！` : '滑完饅頭道了！', 'place', undefined, undefined, LEAP_TOAST)
        break
      case 'leap': {
        const far = Math.round(e.leap.distance), record = far > this.farthest
        if (record) this.farthest = far
        // 平常只說做了什麼動作，才不會擋住人；破紀錄才說飛了多遠
        if (record) this.toast(`騰空 ${e.leap.seconds.toFixed(1)} 秒，飛了 ${far} 公尺`, 'trick', undefined, '最遠紀錄', LEAP_TOAST)
        break
      }
      case 'run':
        // 路牌會換成新的名稱
        this.toastsChanged = true
        break
      case 'return':
        this.settle()
        spray.burst(sim.x, sim.y, sim.z, 50, 5, 0)
        this.toast(sim.finished ? '帶你到纜車站' : e.lost ? '滑出雪場了，帶你回滑道' : '回到滑道', e.lost ? 'bad' : 'good')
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
    const { sim, resort, style, carver } = this
    const { spray } = this.stage
    const board = sim instanceof CarveRide ? sim : null, id = board?.board.id ?? this.deck
    // 輕鬆操控沒有側滑，但是單板煞車時還是會橫過來
    const swing = this.swing(dt), ski = (board ? board.pointing : sim.heading) + sim.slant + (carver ? 0 : swing)
    if (board) style.update(dt, time, board)
    this.carving = carver ? style.carving : sim.airborne || sim.crash > 0 ? 0 : Math.abs(sim.steer) * 0.9 + (sim.braking ? 0.7 : 0)
    this.skidding = carver ? style.skidding : 0
    // 斜著落地時雪板橫著刮雪
    if (sim.slant) {
      const scrape = Math.abs(Math.sin(sim.slant))
      this.carving = Math.max(this.carving, scrape * 1.6)
      this.skidding = Math.max(this.skidding, scrape)
    }
    if (sim.finished) this.rest += dt
    const cheering = this.rest > 0 && this.rest < CHEER_TIME, { waiting } = this
    this.posing = damp(this.posing, waiting ? 1 : 0, 3.2, dt)
    this.turnAround = damp(this.turnAround, waiting ? 1 : 0, 7, dt)
    const turned = this.turnBy(Math.PI * 0.82, this.turnAround, id)

    const afoot = this.guide && this.guide.gait !== 'ski' ? this.guide : null
    // 角色貼合雪面的前後與左右坡度
    this.pitch = damp(this.pitch, Math.atan(resort.tiltAt(sim.x, sim.z, ski)), 16, dt)
    this.roll = damp(this.roll, -Math.atan(resort.tiltAt(sim.x, sim.z, ski + Math.PI / 2, 1)), 12, dt)
    const bump = sim.rhythm && !sim.airborne ? (sim.y - resort.slopeHeight(sim.x, sim.z)) / MOGUL : 0
    this.heft = damp(this.heft, this.heave(), 9, dt)
    this.knees = damp(this.knees, sim.rhythm ? lerp(-0.3, 0.6, bump) : clamp(this.heft * 1.5, -0.42, 0.55), 18, dt)
    const grip = sim.airborne ? 0.35 : 1, steer = carver ? 0 : sim.steer
    const flat = afoot ? 0 : grip, pitch = -this.pitch * flat, roll = this.roll * flat
    const loose = sim.airborne ? 0 : sim.powder?.depth ?? (sim.grove ? resort.wildAt(sim.x, sim.z) * GROVE_SOFT : 0)
    this.mist = damp(this.mist, resort.wildAt(sim.x, sim.z), 2, dt)
    // 有速度才浮得起來；轉彎壓下去、換邊時又浮上來
    if (afoot || waiting) {
      this.sunk = damp(this.sunk, loose * (lerp(SUNKEN, AFLOAT, clamp((sim.speed - 5) / 13, 0, 1)) + (Math.abs(board ? board.edge : sim.steer) - 0.5) * PORPOISE), 6, dt)
      this.sinking = 0
    } else this.float(dt, loose, board ? board.edge : sim.steer)
    this.at.set(sim.x, sim.y + 0.06 - this.sunk, sim.z)
    const fallen = sim.tumble && sprawl(sim.tumble), flinch = this.flinch(sim)
    const flying = sim.airborne && sim.crash <= 0 && !cheering && !waiting && !afoot
    // 上半身先轉過去，下半身有重量，慢一點才跟上
    const lap = Math.PI * 2, off = sim.spin - Math.round(sim.spin / lap) * lap
    const w = this.weigh(dt, carver, cheering || waiting || !!afoot)
    this.skier.update({
      position: this.at,
      yaw: -ski + turned - steer * (w ? 0.24 : 0.16) + (carver ? style.buzz : 0) + (waiting ? Math.sin(time * 0.6) * 0.1 : 0),
      // 轉過身時，前後左右的坡度也跟著換邊
      pitch: pitch * Math.cos(turned) - roll * Math.sin(turned) + (w ? clamp(-this.sinking * 0.13, -0.16, 0.2) : 0), roll: roll * Math.cos(turned) + pitch * Math.sin(turned),
      lean: w ? (carver ? w.lean : -w.lean * 0.3) : -steer * (sim.airborne ? 0.12 : 0.36) * (sim.crash > 0 ? 0 : 1) + (sim.braking ? Math.sin(time * 40) * 0.02 : 0),
      crouch: cheering || waiting ? 0 : w ? w.crouch : carver ? style.crouch(carver) : clamp(0.42 + this.knees + sim.charge * 0.6 + (sim.boosting ? 0.65 : 0) + Math.abs(sim.steer) * 0.25 - (sim.airborne ? 0.3 : 0), 0, 1),
      air: cheering ? 1 : sim.airborne ? (carver ? 0.5 : 1) : 0,
      spin: sim.spin, flip: sim.flip,
      tumble: sim.crash > 0 && !sim.tumble && !flinch ? 1 - sim.crash / sim.down : 0, ...fallen, ...flinch,
      speed: waiting ? 3 : Math.abs(sim.speed),
      visible: !(sim.invulnerable > 0 && !sim.struck && Math.floor(time * 12) % 2 === 0),
      walk: afoot ? { stride: afoot.stride, pace: afoot.gait === 'walk' ? 1 : 0, carry: true } : undefined,
      style: flying ? { shift: -clamp(sim.winding * 0.3, -0.4, 0.4), glance: -clamp(off * 0.7, -1.1, 1.1), grab: sim.grabbing, side: Math.sign(sim.steer) || 1 } : sim.slant ? { shift: 0, glance: -clamp(sim.slant * 0.7, -1.1, 1.1), grab: false, side: 1 } : undefined,
      firm: !!w && !sim.airborne,
      race: w && !afoot && !sim.tumble ? w.race : board && !afoot && !sim.tumble ? style.pose(board) : undefined, board: this.stand(ski - sim.heading, this.turnAround, id),
    }, time, dt, nightOf(look))

    if (loose > 0.15 && !afoot) this.wade(dt, loose)
    else this.trench.lift()
    if (afoot) this.trail.lift()
    else if (carver) style.scatter(dt, carver, this.stage, this.trail, this.slope)
    else this.scatter(dt)
    // 鬆雪裡看到的是深溝，不是細細的雪痕；雪也把聲音悶住
    if (loose > 0.5) this.trail.lift()
    // 壓雪和鬆雪各有各的聲音，壓得愈深愈大聲
    if (afoot) this.underfoot = null
    else {
      const press = sim.airborne || sim.crash > 0 ? 0 : carver ? clamp(Math.abs(carver.edge) * 0.55 + carver.load * 0.45, 0, 1) : clamp(Math.abs(sim.steer) / 1.15 + (sim.braking ? 0.6 : 0), 0, 1)
      const side = press > 0.4 ? Math.sign(carver ? carver.edge : sim.steer) : 0
      // 換到另一邊壓下去時，鬆雪「噗」一聲
      if (side && side !== this.sank) {
        if (loose > 0.3 && sim.speed > 5) this.stage.audio.poof(loose * clamp(sim.speed / 16, 0.4, 1))
        this.sank = side
      } else if (press < 0.15) this.sank = 0
      this.underfoot = { edge: press, soft: sim.airborne ? (this.underfoot?.soft ?? 0) : loose, touching: !sim.airborne && sim.crash <= 0 }
    }
    this.carving *= 1 - loose * 0.6
    this.skidding *= 1 - loose * 0.8
    this.loose.step(dt, (x, z) => resort.heightAt(x, z))
    this.plough(sim, sim.tumble, dt)
    for (const p of sim.crowd?.near ?? []) this.plough(p, p.thrown, dt)
    // 動物跑過時踢起的雪
    for (const p of sim.wildlife?.puffs ?? []) spray.burst(p.x, p.y, p.z, 6, 1.8, 0)
    this.moveCamera(dt, time)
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
    const rush = clamp((speed - 3) / 14, 0, 1) * depth, turn = sim instanceof CarveRide && this.carver ? sim.edge : sim.steer
    for (let n = Math.floor((22 + Math.abs(turn) * 90) * rush * dt + Math.random()); n > 0; n--) {
      const out = Math.abs(turn) > 0.2 ? -Math.sign(turn) : Math.random() < 0.5 ? -1 : 1, r = Math.random(), push = out * (0.8 + r * (1.2 + Math.abs(turn) * 3)), back = 0.3 + r * 0.7, keep = speed * (0.25 + r * 0.3)
      spray.mist.emit(
        sim.x + cos * out * 0.4 - sin * back, sim.y + 0.25 + this.slope * back, sim.z + sin * out * 0.4 + cos * back,
        cos * push + sin * keep, 0.9 + Math.random() * (1.2 + Math.abs(turn) * 3), sin * push - cos * keep, 0.7 + Math.random() * 1, 0.7 + Math.random() * 0.8,
      )
    }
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

  /** 輕鬆操控的雪痕與雪花。 */
  private scatter(dt: number) {
    const { sim } = this, { spray } = this.stage
    const sin = Math.sin(sim.heading), cos = Math.cos(sim.heading)
    if (sim.airborne || sim.crash > 0 || sim.speed < 0.5) this.trail.lift()
    else if (sim.toe) this.trail.mark(sim.x - sin * 0.4, sim.z + cos * 0.4, 0.11, 0.11)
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
    this.rushing.strength = this.rush = 0
    const { camera, resort } = this
    const gondola = dock.lift.kind === 'gondola'
    const sin = Math.sin(car.heading), cos = -Math.cos(car.heading)
    // 吊椅要往前坐一點，雪板才會懸在外面；車廂裡要往後站，雪板才不會穿出去
    const forward = gondola ? -0.32 : 0.42
    this.at.set(car.x + sin * forward, car.y - SEAT[dock.lift.kind], car.z + cos * forward)
    // 坐著面向前方，單板就橫在腳下
    const id = this.sim instanceof CarveRide ? this.sim.board.id : this.deck
    this.skier.update({
      position: this.at, yaw: -car.heading + this.turnBy(0, 1, id),
      // 快到站時翹起板頭，才不會插進雪裡
      pitch: gondola ? 0 : clamp((along - dock.to + NEAR) / 5, 0, 1) * clamp((dock.to - along) / 2, 0, 1) * 0.22, lean: Math.sin(time * 1.1 + along * 0.02) * 0.04,
      crouch: 1, air: 0, spin: 0, flip: 0, tumble: 0, speed: 0, visible: true, board: this.stand(0, 1, id),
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

  /** 板子下面的雪：壓得多深、雪多鬆；沒有在滑時是 null */
  underfoot: { edge: number; soft: number; touching: boolean } | null = null
  private sank = 0
  private w = { lean: 0, dLean: 0, dip: 0, dDip: 0, stance: 0.2, tuck: 0, edge: 0, air: 0, wasAir: false }
  /** 鬆雪裡浮沉：跟著雪面的起伏上下，壓下去陷得深，換邊時浮起來。只有樣子，速度不變。 */
  private float(dt: number, loose: number, edge: number) {
    const { sim } = this
    const going = clamp((sim.speed - 4) / 10, 0, 1)
    // 樹林裡的雪面本來就有高低，不再疊一層
    const swell = sim.powder ? (snowSwell(sim.x, sim.z) - 0.5) * 2 * going * FLOAT.swell : 0
    const want = loose * (lerp(SUNKEN, 0.36, going) + (Math.min(1, Math.abs(edge)) - 0.35) * FLOAT.press - swell + Math.max(0, this.w.dip) * 0.8)
    const side = Math.abs(edge) > 0.3 ? Math.sign(edge) : 0
    if (side && side !== this.leaned) {
      if (this.leaned) this.sinking -= FLOAT.pop * loose * going
      this.leaned = side
    } else if (Math.abs(edge) < 0.05) this.leaned = 0
    const before = this.sinking
    for (let i = 0; i < 4; i++) {
      this.sinking += ((want - this.sunk) * 70 - this.sinking * 9) * (dt / 4)
      this.sunk = clamp(this.sunk + this.sinking * (dt / 4), 0, 0.8)
    }
    if (this.sunk <= 0) this.sinking = Math.max(0, this.sinking)
    // 沉到底的那一下，雪往兩邊撲上來
    if (before > 0.35 && this.sinking <= 0.35 && loose > 0.3 && sim.crash <= 0) {
      const { mist } = this.stage.spray, sin = Math.sin(sim.heading), cos = Math.cos(sim.heading)
      for (let i = 0; i < 14; i++) {
        const out = (i % 2 ? 1 : -1) * (0.4 + Math.random() * 1.8), keep = sim.speed * (0.5 + Math.random() * 0.3)
        mist.emit(sim.x + cos * out * 0.4 + sin * 0.6, sim.y + 0.2, sim.z + sin * out * 0.4 - cos * 0.6, cos * out + sin * keep, 1.2 + Math.random() * 2, sin * out - cos * keep, 0.6 + Math.random() * 0.8, 0.5 + Math.random() * 0.5)
      }
    }
  }

  /** 重量感：身體用彈簧慢一拍跟上雪板，愈快蹲愈低，落地時膝蓋壓下去再彈回來。站著不動或摔倒時是 null。 */
  private weigh(dt: number, carver: CarveRide | null, still: boolean) {
    const { sim, w, style } = this
    if (still || sim.crash > 0) {
      // 先對齊現在的樣子，開始滑時才不會突然甩一下
      Object.assign(w, { lean: carver ? style.lean : sim.steer * 0.4, dLean: 0, dip: 0, dDip: 0, stance: 0.42, tuck: 0, edge: sim.steer, air: 0, wasAir: sim.airborne })
      return null
    }
    const fast = clamp((sim.speed - 7) / 15, 0, 1)
    if (sim.airborne) w.air += dt
    else if (w.wasAir) { w.dDip += clamp(w.air * 10, 2, 13); w.air = 0 }
    w.wasAir = sim.airborne
    // 雪板先立刃，身體用彈簧慢半拍跟上
    w.edge = damp(w.edge, sim.airborne ? 0 : sim.steer, 14, dt)
    const want = sim.airborne ? 0 : carver ? style.aim * 1.08 : sim.steer * lerp(0.42, 0.72, fast)
    for (let i = 0; i < 4; i++) {
      const h = dt / 4
      // 競速的身體跟得緊一點：雪板先走，身體只慢一小拍，腿才不會被拉長
      const { pull, drag } = carver ? BODY.race : BODY.easy
      w.dLean += ((want - w.lean) * pull - w.dLean * drag) * h
      w.lean += w.dLean * h
      w.dDip += (-w.dip * 95 - w.dDip * 11) * h
      w.dip += w.dDip * h
    }
    // 換邊時傾斜經過零，人會自然站高一下再壓下去
    w.stance = damp(w.stance, lerp(0.05, 0.55, fast) + (sim.boosting ? 0.3 : 0) + (sim.braking ? -0.1 : 0), 3.5, dt)
    w.tuck = damp(w.tuck, sim.airborne ? 0.1 : fast * (sim.boosting ? 0.62 : 0.35), 3.5, dt)
    const bend = Math.abs(w.lean) * 0.8
    // 轉體和空翻時縮起來，快落地時再伸直
    const curl = sim.airborne ? 0.55 * clamp(Math.sin(sim.spin / 2) ** 2 + 1.5 * Math.abs(Math.sin(sim.flip / 2)), 0, 1) + (sim.grabbing ? 0.6 : 0) : 0
    // 雪把人往上推時膝蓋收起來，往下沉時伸直
    const heave = clamp(-this.sinking * 0.22, -0.2, 0.3)
    if (carver) {
      const pose = style.pose(carver)
      // 換邊時膝蓋收起來，雪板從身體下面換過去
      const split = sim.airborne ? 0 : clamp(Math.abs(pose.tilt * 0.6 - w.lean) - 0.15, 0, 0.5)
      return { lean: style.buzz * 0.5, crouch: clamp(style.crouch(carver) + Math.abs(w.lean) * 0.35 + split * 0.7 + w.dip * 1.7 + heave + curl, 0, 1.25), race: { ...pose, lean: pose.lean - style.lean + w.lean } }
    }
    return {
      lean: w.lean,
      crouch: clamp(w.stance + this.knees + bend + w.dip * 1.7 + heave + sim.charge * 0.5 - (sim.airborne ? 0.25 : 0) + curl, 0, 1.25),
      race: { length: 1, tilt: w.edge * 0.6, lean: w.lean * 0.85, twist: (w.edge - w.lean) * 0.35, tuck: clamp(w.tuck + Math.max(0, w.dip) * 0.6, 0, 1) },
    }
  }

  /** 滑過大起伏時，雪面的彎度把人壓下去（正）或讓人變輕（負）幾個重力。 */
  private heave() {
    const { sim, resort } = this
    if (!sim.grove?.grove.relief || sim.airborne || sim.crash > 0) return 0
    const dx = Math.sin(sim.heading) * HEFT_SPAN, dz = -Math.cos(sim.heading) * HEFT_SPAN
    const curve = (resort.slopeHeight(sim.x + dx, sim.z + dz) + resort.slopeHeight(sim.x - dx, sim.z - dz) - resort.slopeHeight(sim.x, sim.z) * 2) / HEFT_SPAN ** 2
    return clamp((curve * sim.speed ** 2) / 9.8, -0.6, 0.8)
  }

  private moveCamera(dt: number, time: number) {
    const { sim, camera, resort, carver } = this
    this.low = damp(this.low, carver ? 1 : 0, 5, dt)
    this.high = damp(this.high, sim.rhythm ? 1 : 0, 2.5, dt)
    this.orbit = damp(this.orbit, this.held.has('look') ? Math.PI * 0.94 : 0, 10, dt)
    // 摔倒時方向會亂，先停住
    if (sim.crash <= 0) this.aim += wrap(this.facing() - this.aim) * (1 - Math.exp(-(carver ? 4.5 : 3.6) * dt))
    this.slope = damp(this.slope, this.slopeAhead(), 3.2, dt)
    const ground = resort.heightAt(sim.x, sim.z), bump = ground - resort.slopeHeight(sim.x, sim.z)
    this.focusY = damp(this.focusY, lerp(ground, sim.y, 0.6) - bump * (1 - BOB) - this.heft * HEFT_DIP, 16, dt)
    this.shake = damp(this.shake, 0, 5, dt)
    this.chase = damp(this.chase, sim.tumble?.blow === 'blast' ? 1 : 0, 3.5, dt)

    const facing = (1 - Math.cos(this.orbit)) / 2, wide = camera.aspect >= 1, pose = this.posing
    // 首頁的面板在左邊，角色移到右邊
    const { vista } = this, frame = vista?.[wide ? 'wide' : 'tall']
    const shift = pose * (frame?.aside ?? (wide ? 1.5 : 0)) * (wide ? Math.min(1.5, camera.aspect / 1.6) : 1)
    const gaze = vista && frame ? wrap(Math.atan2(vista.x - sim.x, sim.z - vista.z) + frame.turn - this.aim) * pose : 0
    const yaw = this.aim + this.orbit + gaze
    const dx = Math.sin(yaw), dz = -Math.cos(yaw), rx = -dz, rz = dx
    const distance = lerp(lerp(7.4, 6.2, facing), frame?.away ?? (wide ? 5.8 : 7.6), pose) + this.chase * CHASE
    // 在背後時沿著坡面抬高；繞到正面時人在上坡側，鏡頭要放低
    const rise = lerp(this.slope * distance + lerp(2.9, 1.7, pose) + this.high * OVERLOOK, -this.slope * distance + 1.9, facing)
    this.eye.set(sim.x - dx * distance - rx * shift, this.focusY + rise, sim.z - dz * distance - rz * shift)
    this.eye.y = Math.max(this.eye.y, resort.heightAt(this.eye.x, this.eye.z) + 1.2)
    const reach = lerp(lerp(15, 1, facing), 7, pose)
    // 競速操控多了抓地力表，看低一點，雪板才不會被儀表擋住；直拿手機的首頁上面是卡片、下面是按鈕，退遠一點、看低一點，人才在中間不被擋住
    this.look.set(sim.x + dx * reach - rx * shift, this.focusY + lerp(lerp(lerp(1.7, 0.6, this.low) - this.high * 0.5, wide ? 1.5 : 0.6, pose) - this.slope * reach, 1.5, facing), sim.z + dz * reach - rz * shift)

    this.wooded = damp(this.wooded, sim.grove && this.swoop <= 0 ? 1 - facing : 0, 2, dt)
    this.eye.x += dx * CLOSER * this.wooded
    this.eye.z += dz * CLOSER * this.wooded
    this.eye.y = Math.max(this.eye.y - LOWER * this.wooded, resort.heightAt(this.eye.x, this.eye.z) + 1.2)
    this.look.y += UPWARD * this.wooded
    this.view = sim.grove && this.swoop <= 0 ? this.peek(dx, dz, distance - CLOSER) : SPOTS[0]
    this.dodge = damp(this.dodge, this.view.aside, 7, dt)
    this.near = damp(this.near, this.view.closer, 7, dt)
    this.eye.x += rx * this.dodge + dx * this.near
    this.eye.z += rz * this.dodge + dz * this.near
    // 速度感：愈快鏡頭愈低、愈貼近
    this.rush = damp(this.rush, sim.crash <= 0 && !sim.finished && !this.waiting ? clamp((sim.speed - 5) / 17, 0, 1) : 0, 2.2, dt)
    const hurry = this.rush * (1 - facing) * (1 - pose) * (1 - this.wooded) * (1 - this.high)
    this.eye.x += dx * RUSH.closer * hurry
    this.eye.z += dz * RUSH.closer * hurry
    // 往前靠近時順著坡面放低，再壓低一點
    this.eye.y -= (this.slope * RUSH.closer + RUSH.lower) * hurry
    this.look.y += 0.25 * hurry
    if (sim.powder) this.eye.y -= (this.sunk - 0.36) * 0.3
    // 飛久一點時鏡頭退後、往下看，看得到要落在哪裡
    this.loft = damp(this.loft, sim.airborne && sim.airTime > 0.18 && sim.crash <= 0 ? 1 : 0, this.sim.airborne ? 3.2 : 5, dt)
    const lofty = this.loft * (1 - facing) * (1 - this.wooded)
    this.eye.x -= dx * 1.7 * lofty
    this.eye.z -= dz * 1.7 * lofty
    this.eye.y += (this.slope * 1.7 + 0.55) * lofty
    this.look.y -= 0.5 * lofty
    this.rushing.strength = this.swoop > 0 ? 0 : Math.min(1, this.rush * 1.4) * (1 - facing)
    this.rushing.motion.set(Math.sin(sim.heading) * sim.speed, -this.slope * sim.speed, -Math.cos(sim.heading) * sim.speed)
    // 落地時鏡頭跟著沉一下
    const drop = this.w.dip * 1.1
    this.eye.y = Math.max(this.eye.y - drop, resort.heightAt(this.eye.x, this.eye.z) + 0.9)
    this.look.y -= drop * 0.8
    const rattle = this.shake * 0.28 + this.skidding * 0.035, t = time * 38
    camera.position.set(this.eye.x + Math.sin(t) * rattle, this.eye.y + Math.sin(t * 1.3 + 1) * rattle, this.eye.z)
    camera.lookAt(this.look)
    camera.rotateZ((carver ? -this.style.lean * 0.13 : -sim.steer * 0.04) * (1 - facing))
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
    this.setFov(damp(camera.fov, lerp(wide ? 60 : 74, frame?.fov ?? (wide ? 52 : 74), pose) + Math.max(rush * 10, this.rush * RUSH.wider) + (sim.boosting ? 7 : 0) + this.chase * 6 + (carver ? carver.tuck * 4 : 0) + (sim.grove?.grove.relief ? clamp((sim.speed - 8) / 4.5, 0, 1) * HEFT_FOV : 0), 5, dt))
  }
}
