import { clamp, lerp } from './terrain'
import { say } from '../text'

/**
 * 競速的滑行物理，和自由滑的放鬆手感分開。只有兩條規則：
 * 1. 雪板有抓地極限。左右按愈久，刃壓得愈深、彎愈小；壓過頭就往外滑，又慢又轉不動。
 * 2. 速度要自己留住。只有坡度會加速，摩擦、風阻和側滑都會減速，不會自動回到某個速度。
 * 雙板和單板用同一套。單板不同的地方：後刃抓得比前刃少一點、沒有雪杖可以撐、煞車是把整塊板橫過來。
 */

/** ski 是雙板；board 是單板，兩腳踩在同一塊板上，側著身體滑。 */
export type Sport = 'ski' | 'board'
export type BoardId = 'sl' | 'gs' | 'dh' | 'psl' | 'pgs' | 'hh' | 'all' | 'park' | 'pow'
export interface Board {
  id: BoardId
  sport: Sport
  name: string
  /** 長度（公分） */
  length: number
  /** 側切半徑（公尺）：小的能刻小彎，大的在高速時抓得住 */
  radius: number
  /** 每秒能把刃壓深多少，1 是壓到底 */
  quick: number
  /** 抓地力的倍率 */
  hold: number
  /** 雪面摩擦 */
  friction: number
  /** 甩尾時雪板每秒轉多少（弧度） */
  pivot: number
  /** 在滑道外的鬆雪上浮起來的能力，0 到 1 */
  float: number
  /** 競速練習裡，高速時連續打滑幾秒會摔倒；愈長愈救得回來 */
  forgive: number
  /** 後刃的抓地力是前刃的幾成；雙板沒有前後刃，是 1 */
  heel: number
  /** 跳多高的倍率 */
  pop: number
}

const SKI = { sport: 'ski', heel: 1, pop: 1 } as const
const SNOWBOARD = { sport: 'board' } as const
export const BOARDS: Board[] = [
  { ...SKI, id: 'sl', get name() { return say.names.boards.sl }, length: 165, radius: 13, quick: 3.3, hold: 1.06, friction: 0.041, pivot: 3.6, float: 0, forgive: 1 },
  { ...SKI, id: 'gs', get name() { return say.names.boards.gs }, length: 193, radius: 30, quick: 2.6, hold: 1.08, friction: 0.037, pivot: 1.7, float: 0.1, forgive: 1 },
  { ...SKI, id: 'dh', get name() { return say.names.boards.dh }, length: 218, radius: 50, quick: 1.8, hold: 1.08, friction: 0.033, pivot: 1.1, float: 0.2, forgive: 0.8 },
  { ...SNOWBOARD, id: 'psl', get name() { return say.names.boards.psl }, length: 160, radius: 13, quick: 3.5, hold: 1.1, friction: 0.042, pivot: 2.6, float: 0, forgive: 0.95, heel: 0.97, pop: 0.9 },
  { ...SNOWBOARD, id: 'pgs', get name() { return say.names.boards.pgs }, length: 185, radius: 26, quick: 2.1, hold: 1.09, friction: 0.036, pivot: 1.6, float: 0.05, forgive: 0.85, heel: 0.97, pop: 0.85 },
  { ...SNOWBOARD, id: 'hh', get name() { return say.names.boards.hh }, length: 162, radius: 14, quick: 2, hold: 1.04, friction: 0.042, pivot: 2, float: 0.15, forgive: 1, heel: 0.9, pop: 0.95 },
  { ...SNOWBOARD, id: 'all', get name() { return say.names.boards.all }, length: 157, radius: 8.5, quick: 2.6, hold: 0.94, friction: 0.042, pivot: 3.4, float: 0.5, forgive: 1.3, heel: 0.92, pop: 1.05 },
  { ...SNOWBOARD, id: 'park', get name() { return say.names.boards.park }, length: 151, radius: 7.5, quick: 3, hold: 0.88, friction: 0.044, pivot: 4.2, float: 0.2, forgive: 1.15, heel: 0.92, pop: 1.2 },
  { ...SNOWBOARD, id: 'pow', get name() { return say.names.boards.pow }, length: 158, radius: 9.5, quick: 2, hold: 0.9, friction: 0.042, pivot: 2.8, float: 1, forgive: 1.2, heel: 0.92, pop: 1 },
]
export const findBoard = (id: BoardId) => BOARDS.find((b) => b.id === id)!
export const boardsOf = (sport: Sport) => BOARDS.filter((b) => b.sport === sport)
export const sportOf = (id: BoardId) => findBoard(id).sport

/** 抓地力的基準，和遊戲的重力一致；順著坡加速則用比較接近真實的值 */
const GRIP = 22
const PULL = 11
/** 雪板立到最斜時，彎的半徑是側切半徑的幾成 */
const TIGHT = 0.44
/** 一直按住會超過抓地極限多少 */
const OVER = 1.15
/** 放開或換邊時，刃收得比壓得快 */
const RELEASE = 2.2
/** 站直時的風阻 */
const STAND_DRAG = 0.004
/** 蹲低時的風阻；慢下來時怎麼往前推：每秒加多少速度、快到多少就推不動了 */
const SPORTS: Record<Sport, { tuck: number; push: number; until: number }> = {
  ski: { tuck: 0.0019, push: 1.7, until: 10 },
  // 沒有雪杖，只能擺動身體，所以平路上比較吃虧
  board: { tuck: 0.0023, push: 1.4, until: 8.8 },
}
/** 蹲低時最多只能壓多深，以及壓得慢多少 */
const TUCK_EDGE = 0.45
const TUCK_QUICK = 0.65
/** 在最深的鬆雪裡，抓地力少幾成。單板的板面寬，浮不起來會陷得更深，浮得起來就完全不受影響 */
const SOFT = 0.25
const SUNK = 0.4
/** 側滑到這個角度時抓地力最大，再滑開就往下掉，最後剩這個比例 */
const KNEE = (2 * Math.PI) / 180
const SPREAD = (14 * Math.PI) / 180
const SLIDING = 0.62
/** 雪板最多橫到什麼角度：一般轉彎，以及按著煞車甩尾 */
const WIDE = (34 * Math.PI) / 180
const WHIP = (75 * Math.PI) / 180
/** 不轉彎、只按煞車時，內八字每秒減多少速度 */
const PLOW = 10
/** 單板沒有內八字，煞車是整塊板橫過來刮雪（往哪邊看 braceTo），放開就轉回去：橫多少（弧度）、每秒轉過去幾成、完全橫過來時每秒減多少速度 */
export const BROADSIDE = 1.15
const SWEEP = 6
const SCRAPE = 12

/** 煞車時刃壓到、側滑到或轉彎轉到這麼多，就往那一邊橫；板頭最多離山下的方向多遠（弧度） */
const LEANING = 0.15
const ACROSS = 1.6
/** 單板煞車往哪一邊橫：1 右、-1 左。正往哪邊轉就往哪邊；沒在轉就維持 was，一開始就直直滑（was 是 0）則用後刃。 */
export const braceTo = (turning: number, was: number, toe: number) => (Math.abs(turning) > LEANING ? Math.sign(turning) : was || -toe)
/** 放鬆的單板往 side 橫過來時，板頭比前進方向往右偏多少。off 是前進方向比山下往右偏多少；已經斜著走時少橫一點，板頭最多橫過山坡。 */
export const broadside = (side: number, off: number) => side * clamp(ACROSS - side * Math.atan2(Math.sin(off), Math.cos(off)), 0, BROADSIDE)

/** 滑行的狀態。heading 是前進方向，雪板朝向 heading + slip。 */
export interface Glide {
  x: number
  z: number
  speed: number
  heading: number
  /** 雪板比前進方向多轉了多少；接近 0 就是乾淨的刻滑 */
  slip: number
  /** 刃壓多深，-1 往左 .. 1 往右 */
  edge: number
  /** 蹲多低 0..1 */
  tuck: number
  /** 這個彎用掉多少抓地力，超過 1 就會打滑 */
  load: number
  /** 雪面把人往彎內推的加速度，往右為正 */
  bite: number
  /** 因為側滑或單板橫著刮雪，每秒損失多少速度 */
  scrub: number
  /** 單板煞車時，板橫過來幾成；不影響刻滑，所以和 slip 分開算 */
  sweep: number
  /** 單板煞車時往哪一邊橫：1 右、-1 左 */
  facing: number
  /** 單板的前刃（腳尖那邊）在哪一邊：1 右、-1 左；雙板是 0 */
  toe: number
}
/** 腳下的雪面：往東、往南每公尺升高多少，以及鬆雪有多深（0 到 1，滑道上是 0）。 */
export interface Footing { east: number; south: number; deep: number }

/** 刻得住的最高速度，超過以後抓地力愈來愈小。就是真實刻滑的 √(g·R)。 */
export const carveLimit = (b: Board) => Math.sqrt(GRIP * b.hold * b.radius)
/** 在這個速度，雪面最多能把人往彎內推多大的加速度。 */
export const gripAt = (b: Board, speed: number) => GRIP * b.hold * Math.min(1, carveLimit(b) / speed)
/** 雪板的形狀最多能刻出多急的彎，寫成曲率（半徑的倒數）。 */
export const tightest = (b: Board) => 1 / (b.radius * TIGHT)
/** 刃壓到底時，在這個速度會是多急的彎。side 是這一側的刃抓地力有幾成。 */
export const sharpest = (b: Board, speed: number, side = 1) => Math.min(tightest(b), (OVER * gripAt(b, speed) * side) / speed ** 2)

/** 前進一步。assist 是沒按左右時想要的刃，讓遊戲可以輕輕帶方向。 */
export function glide(s: Glide, b: Board, dt: number, { steer, up, down }: { steer: number; up: boolean; down: boolean }, assist: number, { east, south, deep }: Footing) {
  const v = Math.max(1, s.speed), way = SPORTS[b.sport], solo = s.toe !== 0, brake = down && !steer
  s.tuck = clamp(s.tuck + (up && !down ? dt : -dt) * 4, 0, 1)
  const cap = lerp(1, TUCK_EDGE, s.tuck), goal = steer ? steer * cap : clamp(assist, -cap, cap)
  const rate = b.quick * lerp(1, TUCK_QUICK, s.tuck) * (goal === 0 || goal * s.edge < 0 ? RELEASE : 1) * dt
  s.edge += clamp(goal - s.edge, -rate, rate)

  // 重力順著、垂直於前進方向的分量
  const flat = 1 / (1 + east * east + south * south), cos = Math.sqrt(flat)
  const dx = Math.sin(s.heading), dz = -Math.cos(s.heading)
  const along = -PULL * flat * (east * dx + south * dz), across = -PULL * flat * (south * dx - east * dz)

  // 雪板橫過來一點點就會咬住雪，把人推往彎內；橫太多反而抓不住
  const side = (lean: number) => (lean * s.toe < 0 ? b.heel : 1)
  const quality = cos * (1 - (solo ? SUNK * (1 - b.float) : SOFT) * deep)
  const curve = sharpest(b, v, side(s.edge)) * quality, grip = gripAt(b, v) * side(s.slip) * quality
  const angle = Math.abs(s.slip)
  const hold = angle < KNEE ? angle / KNEE : 1 - (1 - SLIDING) * Math.min(1, (angle - KNEE) / SPREAD)
  s.bite = Math.min(grip * hold * (down ? 0.85 : 1), (angle * Math.max(3, v)) / dt) * Math.sign(s.slip)
  s.load = (Math.abs(s.edge) * curve * v * v) / grip

  // 雪板轉多快：刻滑的弧線；快停下來時可以踏步；按著煞車則是甩尾
  let turn = v * s.edge * curve + s.edge * b.pivot * 0.7 * clamp(1 - v / 7, 0, 1)
  if (down && steer) {
    const whip = b.pivot * steer * Math.min(1, Math.abs(s.edge) * 2.2)
    if (Math.abs(whip) > Math.abs(turn)) turn = whip
  }
  if (turn * s.slip > 0) turn *= Math.max(0, 1 - angle / (down ? WHIP : WIDE))
  // 刃放平或換邊時，雪板會自己回正到前進方向
  const settle = Math.abs(s.edge) < 0.1 || s.slip * s.edge < 0 ? s.slip * Math.min(1, 7 * dt) : 0
  const swing = ((s.bite * Math.cos(s.slip) + across) / Math.max(3, v)) * dt

  // 剛刻完一個彎就順著那一邊橫過來，直直滑時用後刃
  if (solo && brake && s.sweep < 0.05) s.facing = braceTo(angle > LEANING ? s.slip : s.edge, 0, s.toe)
  s.sweep = solo ? clamp(s.sweep + (brake ? dt : -dt) * SWEEP, 0, 1) : 0
  s.scrub = Math.abs(s.bite) * Math.sin(angle) + SCRAPE * cos * s.sweep
  const drag = lerp(STAND_DRAG, way.tuck, s.tuck) * v * v
  const powder = deep * lerp(3.4, 0.6, b.float) * (0.35 + v / 22)
  const plow = brake && !solo ? PLOW * cos : 0
  // 慢下來時會撐杖，不會卡在平地
  const pole = way.push * clamp((way.until - v) / 2, 0, 1)
  s.speed = Math.max(1, v + (along - b.friction * Math.hypot(PULL * cos, s.bite) - drag - powder - plow - s.scrub + pole) * dt)
  s.slip += turn * dt - settle - swing
  s.heading += swing
  s.x += Math.sin(s.heading) * s.speed * dt
  s.z -= Math.cos(s.heading) * s.speed * dt
}

/** 在空中只剩風阻；雪板慢慢轉回前進方向，刃可以先擺好。 */
export function soar(s: Glide, b: Board, dt: number, steer: number) {
  const rate = b.quick * dt
  s.edge += clamp(steer - s.edge, -rate, rate)
  s.tuck = Math.max(0, s.tuck - dt * 2)
  s.sweep = Math.max(0, s.sweep - dt * SWEEP)
  s.slip *= Math.exp(-3 * dt)
  s.load = s.bite = s.scrub = 0
  s.speed = Math.max(1, s.speed - STAND_DRAG * s.speed ** 2 * dt)
  s.x += Math.sin(s.heading) * s.speed * dt
  s.z -= Math.cos(s.heading) * s.speed * dt
}
