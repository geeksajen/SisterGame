import type * as THREE from 'three'
import type { CarveLook } from './carve-look'
import type { CarveRide } from './carve-ride'
import type { Stage } from './rider'
import { tier } from './flow'
import type { Sparks } from './outfits'
import type { SimEvent, Skater } from './skater'
import { clamp, damp, lerp } from './terrain'
import { discard } from './view/discard'
import { RushingSnow } from './view/effects'
import type { Pose, RacePose } from './view/skier'

/** 重量感：身體用彈簧跟上雪板。pull 愈大跟得愈緊，drag 愈大愈不會晃。easy 是放鬆、race 是競速 */
const BODY = { easy: { pull: 55, drag: 11 }, race: { pull: 260, drag: 27 } }
/** 速度感：衝得最快時鏡頭靠近、放低幾公尺，視野多寬幾度 */
const RUSH = { closer: 2.3, lower: 1.15, wider: 13 }
/** 鬆雪浮沉：press 壓著轉彎多陷多少（公尺），pop 換邊時往上浮多快（公尺／秒） */
const FLOAT = { press: 0.2, pop: 1.7 }
/** 在鬆雪裡慢的時候陷多深、有速度浮起來以後還陷多深（公尺） */
export const SUNKEN = 0.5
const AFLOAT = 0.36
/** 飛久一點時鏡頭往後退、抬高多少（公尺） */
const LOFT = { back: 1.7, up: 0.55 }

/** 連續做得好時的樣子：第幾次到最強；身體多倒幾成、蹲低多少，視野多寬幾度，鏡頭放低幾公尺 */
const HOT = { full: 7, lean: 0.18, crouch: 0.22, wider: 4, lower: 0.3 }
/** 剛往前彈出去：鏡頭被甩在後面幾公尺，視野多寬幾度 */
const DASH = { back: 0.75, wider: 6 }
/** 煞停：雪板橫過來多少（弧度），比多快（公尺／秒）才噴雪牆，噴幾秒 */
const STOP = { across: 1.15, from: 7, wall: 0.55 }

/** 多快算快：from 開始有速度感，再快 span 就到最滿（公尺／秒）；雪崩山路本來就快很多，所以分開 */
export interface Brisk { from: number; span: number }
const MOUNTAIN: Brisk = { from: 5, span: 17 }
export const ROAD: Brisk = { from: 12, span: 30 }

/** 正在刻滑時的雪板；放鬆的滑法是 null */
type Carving = { ride: CarveRide; style: CarveLook } | null

/** 身體現在的樣子，直接交給 SkierView */
export interface Weighed { lean: number; crouch: number; race: RacePose }

/**
 * 身體的重量、速度感和腳下的雪，雪場、雪崩山路和競速練習共用，每種玩法的手感才會一致。
 * 只有樣子和聲音，不影響規則。放鬆和競速只差在身體跟得多緊（BODY）。
 */
export class Body {
  private readonly stage: Stage
  private readonly brisk: Brisk
  /** 從旁邊飛過的雪粒 */
  readonly rushing: RushingSnow
  /** 往彎內倒多少（弧度）、落地時膝蓋壓下去多少 */
  lean = 0
  dip = 0
  /** 陷進雪裡多深（公尺），以及往下沉的速度（公尺／秒） */
  sunk = 0
  sinking = 0
  /** 衝得多快 0..1，和飛在空中多像 0..1 */
  rush = 0
  private loft = 0
  /** 連續做得多好 0..1：雪尾、風聲、姿勢和雪粒跟著變強；以及現在是第幾級 */
  heat = 0
  private rank = 0
  /** 剛往前彈出去 0..1 */
  private dash = 0
  /** 用力煞停：雪板橫過來幾成、往哪一邊、噴雪還剩幾成、剛煞的時候多快，以及鏡頭往前晃多少 */
  private readonly stop = { across: 0, side: 1, wall: 0, power: 0, lunge: 0, was: false }
  /** 板子下面的雪：壓得多深、雪多鬆；沒有在滑時是 null */
  underfoot: { edge: number; soft: number; touching: boolean } | null = null
  private dLean = 0
  private dDip = 0
  private stance = 0.2
  private tuck = 0
  private edge = 0
  private air = 0
  private wasAir = false
  /** 上一次壓在哪一邊：浮沉用的，和聲音用的 */
  private leaned = 0
  private pressed = 0

  constructor(stage: Stage, parent: THREE.Object3D = stage.scene, brisk = MOUNTAIN) {
    this.stage = stage
    this.brisk = brisk
    this.rushing = new RushingSnow(parent)
  }
  dispose() { discard(this.rushing.mesh, this.stage.materials) }

  /** 不滑了，或換到別的地方。 */
  still() {
    this.rushing.strength = this.rush = this.loft = this.heat = this.rank = this.dash = 0
    Object.assign(this.stop, { across: 0, wall: 0, power: 0, lunge: 0, was: false })
    this.underfoot = null
  }
  /** 從雪面上重新開始，不帶著剛才的起伏。 */
  surface() { this.sunk = this.sinking = this.leaned = 0 }

  /** 身體用彈簧慢一拍跟上雪板，愈快蹲愈低，落地時膝蓋壓下去再彈回來。resting 是站著不動；這時和摔倒時是 null。knees 是地形讓膝蓋多彎多少。 */
  weigh(dt: number, sim: Skater, carving: Carving, resting: boolean, knees = 0): Weighed | null {
    if (resting || sim.crash > 0) {
      // 先對齊現在的樣子，開始滑時才不會突然甩一下
      this.lean = carving ? carving.style.lean : sim.steer * 0.4
      this.dLean = this.dip = this.dDip = this.tuck = this.air = 0
      this.stance = 0.42
      this.edge = sim.steer
      this.wasAir = sim.airborne
      return null
    }
    const { from, span } = this.brisk, fast = clamp((sim.speed - from - 2) / (span - 2), 0, 1)
    if (sim.airborne) this.air += dt
    else if (this.wasAir) {
      this.dDip += clamp(this.air * 10, 2, 13)
      this.air = 0
    }
    this.wasAir = sim.airborne
    // 雪板先立刃，身體用彈簧慢半拍跟上
    this.edge = damp(this.edge, sim.airborne ? 0 : sim.steer, 14, dt)
    const want = sim.airborne ? 0 : carving ? carving.style.aim * 1.08 : sim.steer * lerp(0.42, 0.72, fast) * (1 + this.heat * HOT.lean)
    // 競速的身體跟得緊一點：雪板先走，身體只慢一小拍，腿才不會被拉長
    const { pull, drag } = carving ? BODY.race : BODY.easy
    for (let i = 0; i < 4; i++) {
      const h = dt / 4
      this.dLean += ((want - this.lean) * pull - this.dLean * drag) * h
      this.lean += this.dLean * h
      this.dDip += (-this.dip * 95 - this.dDip * 11) * h
      this.dip += this.dDip * h
    }
    // 換邊時傾斜經過零，人會自然站高一下再壓下去
    this.stance = damp(this.stance, lerp(0.05, 0.55, fast) + this.heat * HOT.crouch + (sim.boosting ? 0.3 : 0) + (sim.braking ? -0.1 : 0), 3.5, dt)
    this.tuck = damp(this.tuck, sim.airborne ? 0.1 : fast * (sim.boosting ? 0.62 : 0.35), 3.5, dt)
    // 轉體和空翻時縮起來，快落地時再伸直
    const curl = sim.airborne ? 0.55 * clamp(Math.sin(sim.spin / 2) ** 2 + 1.5 * Math.abs(Math.sin(sim.flip / 2)), 0, 1) + (sim.grabbing ? 0.6 : 0) : 0
    // 雪把人往上推時膝蓋收起來，往下沉時伸直
    const heave = clamp(-this.sinking * 0.22, -0.2, 0.3), give = this.dip * 1.7 + heave + curl
    if (carving) {
      const { style, ride } = carving, pose = style.pose(ride)
      // 換邊時膝蓋收起來，雪板從身體下面換過去
      const split = sim.airborne ? 0 : clamp(Math.abs(pose.tilt * 0.6 - this.lean) - 0.15, 0, 0.5)
      return { lean: style.buzz * 0.5, crouch: clamp(style.crouch(ride) + Math.abs(this.lean) * 0.35 + split * 0.7 + give + this.heat * 0.16, 0, 1.25), race: this.halted(sim, { ...pose, lean: pose.lean - style.lean + this.lean }) }
    }
    return {
      lean: -this.lean * 0.3,
      crouch: clamp(this.stance + knees + Math.abs(this.lean) * 0.8 + sim.charge * 0.5 - (sim.airborne ? 0.25 : 0) + give, 0, 1.25),
      race: this.halted(sim, { length: 1, tilt: this.edge * 0.6, lean: this.lean * 0.85, twist: (this.edge - this.lean) * 0.35, tuck: clamp(this.tuck + Math.max(0, this.dip) * 0.6, 0, 1) }),
    }
  }

  /** 煞停時身體往山上倒、板子立起來刮雪，上半身還是看著山下。單板的煞車有自己的站姿。 */
  private halted(sim: Skater, pose: RacePose): RacePose {
    const { across, side, power } = this.stop, k = sim.toe ? 0 : across
    return k < 0.01 ? pose : { ...pose, tilt: lerp(pose.tilt, side * 0.55, k), lean: lerp(pose.lean, side * (0.2 + power * 0.28), k), twist: lerp(pose.twist, side * 0.8, k), tuck: pose.tuck * (1 - k) }
  }
  /** 煞停時雙板的板頭橫過來多少（弧度）。 */
  halt(sim: Skater) { return sim.toe ? 0 : this.stop.side * this.stop.across * STOP.across }
  /** 煞停時板子刮雪刮得多大聲 0..1。 */
  halting(sim: Skater) { return this.stop.across > 0.1 && !sim.airborne ? this.stop.across * clamp(sim.speed / 14, 0, 1) : 0 }

  /** 換邊換得漂亮，或落地落得好不好。 */
  react(e: Extract<SimEvent, { type: 'flow' | 'settled' }>, sim: Skater) {
    const { audio, spray } = this.stage, soft = this.underfoot?.soft ?? 0
    if (e.type === 'flow') {
      audio.spring(e.streak, e.good, soft)
      spray.burst(sim.x, sim.y, sim.z, 14 + e.good * 14, 3, sim.speed * 0.55, sim.heading)
      // 人被彈起來，鏡頭慢一點才追上
      this.dDip -= 1.6 + e.good * 1.6
      this.sinking -= soft * 1.2
      this.dash = Math.min(1, this.dash + 0.35 + e.good * 0.3 + Math.min(e.streak, 6) * 0.04)
    } else if (e.heavy) {
      audio.slam(e.heavy)
      this.dDip += 5 * e.heavy
      spray.burst(sim.x, sim.y, sim.z, 50, 5, sim.speed * 0.8, sim.heading)
    } else {
      audio.glideOut(e.push)
      if (sim.flow.streak > 1 && e.push > 0.4) audio.spring(sim.flow.streak, 0.6, soft)
      this.dash = Math.min(1, this.dash + e.push * 0.3)
    }
  }

  /** 穿的造型滑過會留下什麼 */
  sparks: Sparks | null = null
  /** 連續做得好時的雪尾，和用力煞停的雪牆。riding 是正在滑，slope 是往前的坡度。 */
  stoke(dt: number, sim: Skater, riding: boolean, slope: number) {
    const { stop, stage: { spray, audio } } = this, { streak } = sim.flow, going = riding && sim.crash <= 0
    if (this.sparks && going && !sim.airborne) spray.sparks[this.sparks].follow(dt, sim.x, sim.y, sim.z, sim.heading, sim.speed, slope, spray.ground)
    // 升級的聲音；圖案由介面的 Streak 畫
    const rank = going ? tier(streak) : 0
    if (rank > Math.max(1, this.rank)) audio.levelUp(rank)
    this.rank = rank
    this.heat = damp(this.heat, going ? clamp((streak - 1) / (HOT.full - 1), 0, 1) : 0, 2.2, dt)
    this.dash = damp(this.dash, 0, 3.2, dt)
    const braking = going && sim.braking && !sim.airborne, sin = Math.sin(sim.heading), cos = Math.cos(sim.heading)
    if (braking && !stop.was && sim.speed > STOP.from) {
      stop.side = Math.sign(sim.steer) || (Math.random() < 0.5 ? -1 : 1)
      stop.power = clamp((sim.speed - 5) / 15, 0.25, 1)
      stop.wall = 1
      audio.wall(stop.power)
      this.dDip += 2 + stop.power * 3
    }
    stop.was = braking
    stop.across = damp(stop.across, braking && stop.power > 0 ? 1 : 0, braking ? 11 : 7, dt)
    stop.wall = braking ? Math.max(0, stop.wall - dt / STOP.wall) : 0
    stop.lunge = damp(stop.lunge, braking && sim.speed > 4 ? stop.power : 0, braking ? 9 : 5, dt)
    if (!braking && stop.across < 0.02) stop.power = 0
    if (braking && stop.power && sim.speed > 2.5) this.wall(dt, sim, sin, cos)
    else if (this.heat > 0.15 && !sim.airborne && going) {
      // 雪尾：從板尾拉出去，連愈多拉得愈長、愈高
      const { heat } = this
      for (let n = Math.floor(heat * (20 + sim.speed * 5) * dt + Math.random()); n > 0; n--) {
        const side = Math.random() < 0.5 ? -0.24 : 0.24, back = 0.9 + Math.random() * 0.8, keep = sim.speed * (0.25 + Math.random() * 0.25), out = side * 4 + (Math.random() - 0.5) - sim.steer * 2
        spray.emit(sim.x + cos * side - sin * back, sim.y + 0.1 + slope * back, sim.z + sin * side + cos * back, cos * out + sin * keep, 1.2 + Math.random() * (1.6 + heat * 2.2), sin * out - cos * keep, 0.03 + Math.random() * 0.07, 0.5 + heat * 0.5)
      }
      for (let n = Math.floor(heat * 22 * dt + Math.random()); n > 0; n--) {
        const side = (Math.random() - 0.5) * 0.8, back = 1 + Math.random()
        spray.mist.emit(sim.x + cos * side - sin * back, sim.y + 0.2 + slope * back, sim.z + sin * side + cos * back, cos * side * 2 + sin * sim.speed * 0.35, 0.5 + Math.random() * 1.1, sin * side * 2 - cos * sim.speed * 0.35, 0.4 + Math.random() * 0.5 + heat * 0.3, 0.6 + heat * 0.7)
      }
    }
  }
  /** 雪從橫著的板子底下往前撲，兩邊低、中間高，像一片牆。 */
  private wall(dt: number, sim: Skater, sin: number, cos: number) {
    const { stop, stage: { spray } } = this, fast = clamp(sim.speed / 16, 0, 1)
    for (let n = Math.floor((180 + 1400 * stop.wall * stop.power) * fast * dt + Math.random()); n > 0; n--) {
      const out = (Math.random() - 0.5) * 2, near = 1 - Math.abs(out) * 0.6, ahead = sim.speed * (0.75 + Math.random() * 0.45) + 1.5, wide = out * (2.5 + stop.wall * 4.5)
      spray.emit(sim.x + cos * out * 0.9 + sin * 0.45, sim.y + 0.1, sim.z + sin * out * 0.9 - cos * 0.45, cos * wide + sin * ahead, (1.8 + Math.random() * 8.5 * stop.power) * near, sin * wide - cos * ahead, 0.06 + Math.random() * 0.15, 0.7 + Math.random() * 0.5)
    }
    for (let n = Math.floor((12 + 110 * stop.wall * stop.power) * fast * dt + Math.random()); n > 0; n--) {
      const out = (Math.random() - 0.5) * 2, ahead = sim.speed * (0.6 + Math.random() * 0.4) + 1
      spray.mist.emit(sim.x + cos * out + sin * 0.9, sim.y + 0.3, sim.z + sin * out - cos * 0.9, cos * out * 2.5 + sin * ahead, 1.5 + Math.random() * 5, sin * out * 2.5 - cos * ahead, 0.9 + Math.random() * 1.1, 0.6 + Math.random() * 0.6)
    }
  }

  /** 空中動作時上半身先轉過去，斜著落地時還看著要去的方向。 */
  gesture(sim: Skater): Pose['style'] {
    const lap = Math.PI * 2, off = sim.spin - Math.round(sim.spin / lap) * lap
    if (sim.airborne) return { shift: -clamp(sim.winding * 0.3, -0.4, 0.4), glance: -clamp(off * 0.7, -1.1, 1.1), grab: sim.grabbing, side: Math.sign(sim.steer) || 1 }
    return sim.slant ? { shift: 0, glance: -clamp(sim.slant * 0.7, -1.1, 1.1), grab: false, side: 1 } : undefined
  }

  /** 鬆雪裡浮沉：壓下去陷得深，換邊時浮起來。loose 是雪多鬆，swell 是雪面往上推多少（公尺）。只有樣子，速度不變。 */
  float(dt: number, sim: Skater, loose: number, edge: number, swell = 0) {
    const going = clamp((sim.speed - 4) / 10, 0, 1)
    const want = loose * (lerp(SUNKEN, AFLOAT, going) + (Math.min(1, Math.abs(edge)) - 0.35) * FLOAT.press - swell * going + Math.max(0, this.dip) * 0.8)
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

  /** 腳下的聲音：壓雪和鬆雪各有各的，壓得愈深愈大聲。 */
  press(sim: Skater, loose: number, ride: CarveRide | null = null) {
    const riding = !sim.airborne && sim.crash <= 0
    const deep = ride ? clamp(Math.abs(ride.edge) * 0.55 + ride.load * 0.45, 0, 1) : clamp(Math.abs(sim.steer) / 1.15 + (sim.braking ? 0.6 : 0), 0, 1)
    // 換邊的時機到了，聲音變脆
    const edge = riding ? deep * 0.72 + sim.ripe * 0.28 : 0
    const side = edge > 0.4 ? Math.sign(ride ? ride.edge : sim.steer) : 0
    // 換到另一邊壓下去時，鬆雪「噗」一聲
    if (side && side !== this.pressed) {
      if (loose > 0.3 && sim.speed > 5) this.stage.audio.poof(loose * clamp(sim.speed / 16, 0.4, 1))
      this.pressed = side
    } else if (edge < 0.15) this.pressed = 0
    this.underfoot = { edge, soft: sim.airborne ? (this.underfoot?.soft ?? 0) : loose, touching: riding }
  }

  /** 斜著落地時雪板橫著刮雪：刮得多大聲 0..1。 */
  scrape(sim: Skater) { return Math.abs(Math.sin(sim.slant)) }

  /**
   * 速度感：愈快鏡頭愈低、愈貼近；飛久一點時退後往下看，看得到要落在哪裡；落地時跟著沉一下。
   * toward 是鏡頭往哪邊看（水平），slope 是那個方向的坡度，floor 是鏡頭至少多高。
   */
  follow(dt: number, sim: Skater, eye: THREE.Vector3, look: THREE.Vector3, toward: { dx: number; dz: number }, slope: number, { moving, close, high, front, floor }: {
    /** 正在滑，不是站著或已經滑完 */
    moving: boolean
    /** 貼近和退後各做幾成 0..1 */
    close: number
    high: number
    /** 鏡頭繞到正面幾成 0..1 */
    front: number
    floor: (x: number, z: number) => number
  }) {
    const { dx, dz } = toward, { from, span } = this.brisk
    this.rush = damp(this.rush, moving && sim.crash <= 0 ? clamp((sim.speed - from) / span, 0, 1) : 0, 2.2, dt)
    this.loft = damp(this.loft, sim.airborne && sim.airTime > 0.18 && sim.crash <= 0 ? 1 : 0, sim.airborne ? 3.2 : 5, dt)
    const hurry = this.rush * close, lofty = this.loft * high, ahead = RUSH.closer * hurry - LOFT.back * lofty
    eye.x += dx * ahead
    eye.z += dz * ahead
    // 往前靠近時順著坡面放低，再壓低一點
    eye.y += -slope * ahead - RUSH.lower * hurry + LOFT.up * lofty
    look.y += 0.25 * hurry - 0.5 * lofty
    // 剛彈出去時鏡頭被甩在後面；煞停時人往前衝，鏡頭跟著往前晃、往下看
    const thrown = -DASH.back * this.dash * close, lunge = this.stop.lunge * (1 - front), shift = thrown + 1.3 * lunge
    eye.x += dx * shift
    eye.z += dz * shift
    eye.y += -slope * shift + 0.25 * lunge - HOT.lower * this.heat * close
    look.y -= 0.9 * lunge
    const drop = this.dip * 1.1
    eye.y = Math.max(eye.y - drop, floor(eye.x, eye.z) + 0.9)
    look.y -= drop * 0.8
    this.rushing.strength = Math.min(1, this.rush * 1.4) * (1 + this.heat * 0.8) * (1 - front)
    this.rushing.motion.set(Math.sin(sim.heading) * sim.speed, -slope * sim.speed, -Math.cos(sim.heading) * sim.speed)
  }
  /** 愈快、連續愈多，視野愈寬（度）。 */
  get wider() { return this.rush * RUSH.wider + this.dash * DASH.wider + this.heat * HOT.wider - this.stop.lunge * 5 }
}
