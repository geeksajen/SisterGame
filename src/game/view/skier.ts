import * as THREE from 'three'
import type { BoardId } from '../carve'
import type { Outfit } from '../outfits'
import { clamp, damp, lerp } from '../terrain'
import { COSTUMES, type Costume } from './costumes'
import { merged, placed, type Place } from './models'
import { deckParts, mountOf, SOLE } from './snowboard'

export type Slot = 'jacket' | 'pants' | 'hat' | 'trim' | 'accent' | 'lens' | 'skin' | 'hair' | 'box' | 'tape' | 'paper' | 'dark' | 'blush' | 'horn' | 'glow' | 'mint' | 'mouth'
export type Vec3 = [number, number, number]

/** 競速的姿勢：立起雪板、把身體倒向彎內來轉彎。角度是弧度，往右為正。 */
export interface RacePose {
  /** 板長是平常的幾倍 */
  length: number
  /** 雪板立起多少 */
  tilt: number
  /** 腿和腰往彎內倒多少；上半身會留得比較直 */
  lean: number
  /** 雪板橫過來時，上半身往回轉多少，才會一直面向前方 */
  twist: number
  /** 蹲低減少風阻 0..1 */
  tuck: number
}

/** 滑單板：兩腳踩在同一塊板上，側著身體。 */
export interface BoardPose {
  id: BoardId
  /** 腳尖朝哪一邊：1 右（左腳在前）、-1 左 */
  toe: number
  /** 倒著滑：板尾在前 */
  switched: boolean
  /** 頭看哪裡，也就是往哪裡滑：從板頭往左轉多少（弧度），0 是看著板頭 */
  look: number
}

export interface Pose {
  position: THREE.Vector3
  yaw: number
  pitch: number
  lean: number
  /** 雪面左右傾斜的角度，右邊高為正 */
  roll?: number
  crouch: number
  air: number
  spin: number
  flip: number
  /** 摔倒進度 0..1，沒摔為 0 */
  tumble: number
  /** 跌坐在雪地上的程度 0..1 */
  sit?: number
  /** 撞到人往前摔：turn 是在空中往前翻了多少（弧度），flat 0..1 是趴在雪上的程度，bare 是雪板和雪杖都飛掉了 */
  fall?: { turn: number; flat: number; bare: boolean }
  speed: number
  visible: boolean
  /** 脫下雪板走路時才有：stride 是走了幾步，pace 0..1 是走多快，carry 是把雪板扛在肩上、背著包裹 */
  walk?: { stride: number; pace: number; carry?: boolean }
  /** 在室內休息：坐下或躺好的程度 0..1，睡著時閉上眼睛。躺著時整個人的旋轉由 pitch 決定 */
  rest?: { lie: boolean; ease: number; asleep: boolean }
  race?: RacePose
  /** 空中動作：shift 是下半身往右扭多少（弧度），上半身留在原來的方向；glance 是頭往右轉多少（弧度），看著要去的地方；grab 是正在抓板，side 是用哪隻手（1 右） */
  style?: { shift: number; glance: number; grab: boolean; side: number }
  /** 擺成披薩煞車的程度 0..1；只有小甯的樣子看得出來 */
  brace?: number
  /** 舉起一隻手揮：1 是右手、-1 是左手 */
  wave?: -1 | 1
  /** 貼著雪滑：腿不能拉得比平常長 */
  firm?: boolean
  /** 滑單板時才有 */
  board?: BoardPose
}

const FIXED: Partial<Record<Slot, string>> = {
  skin: '#f2b48c', hair: '#a8542f', box: '#cf955c', tape: '#e8402f', paper: '#ffffff', dark: '#26324d', blush: '#f08a78', horn: '#fff1cf', mint: '#6fe0c8', mouth: '#7d2430',
}
/** 雪板照這個長度（公分）畫，其他長度再縮放 */
export const USUAL_LENGTH = 193
/** 大腿、小腿（褲管比較寬）多粗 */
const THIGH = 0.155, SHIN = 0.165
/** 趴在雪上時，身體往前倒多少（弧度） */
const FLAT = 1.42
const UP = new THREE.Vector3(0, 1, 0)
/** 橘燈照在人身上的顏色 */
const LANTERN = new THREE.Color().setRGB(1, 0.62, 0.25), tint = new THREE.Color()
/** 腳踝比靴底高多少 */
const ANKLE = 0.255

/** 身材。造型只改樣子，滑起來一樣快。 */
export interface Build {
  /** 大腿和小腿各多長 */
  bone: number
  /** 站著時髖部多高，蹲到底低多少 */
  tall: number
  low: number
  /** 髖部左右各多寬，兩腳左右各站多開 */
  hips: number
  wide: number
  /** 髖部到腳踝最長多少：平常，以及貼著雪滑時；再長就讓身體跟過去，不讓腿拉長 */
  loose: number
  reach: number
  /** 翻轉的中心多高，跌坐時低多少 */
  pivot: number
  sink: number
  /** 走路時站高多少 */
  stand: number
  /** 轉彎時上半身多倒 */
  sway: number
  /** 雪板是平常的幾倍長 */
  ski: number
  /** 頭在哪裡、幾倍大 */
  head: Vec3
  size: number
  /** 背包在哪裡、幾倍大 */
  pack: Vec3
  load: number
  /** 小女生：張開手保持平衡、不拿雪杖，慢慢滑時雪板擺成披薩 */
  child: boolean
}
const GROWN: Build = { bone: 0.36, tall: 0.92, low: 0.3, hips: 0.14, wide: 0.22, loose: 0.72, reach: 0.56, pivot: 1.05, sink: 0.55, stand: 0.07, sway: 0.75, ski: 1, head: [0, 0.97, -0.3], size: 1, pack: [0, 0.32, 0.3], load: 1, child: false }
/** 小甯：頭大、手腳短、雪板短 */
export const CHILD: Build = { bone: 0.225, tall: 0.68, low: 0.2, hips: 0.13, wide: 0.25, loose: 0.45, reach: 0.44, pivot: 0.78, sink: 0.36, stand: -0.04, sway: 0.4, ski: 0.68, head: [0, 0.83, -0.1], size: 1.24, pack: [0, 0.2, 0.34], load: 0.72, child: true }

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

const box = (w: number, h: number, d: number, at: Vec3, turn?: Vec3) => placed(new THREE.BoxGeometry(w, h, d), { at, turn })
const ball = (r: number, at: Vec3, detail = 1) => placed(new THREE.IcosahedronGeometry(r, detail), { at })
const ringAt = (r: number, tube: number, at: Vec3) => placed(new THREE.TorusGeometry(r, tube, 6, 16), { at, turn: [Math.PI / 2, 0, 0] })
function limb(a: Vec3, b: Vec3, r: number) {
  const from = new THREE.Vector3(...a), dir = new THREE.Vector3(...b).sub(from)
  const length = dir.length()
  const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, dir.clone().normalize()))
  const mid = from.addScaledVector(dir, 0.5)
  const place: Place = { at: [mid.x, mid.y, mid.z], turn: [e.x, e.y, e.z] }
  return placed(new THREE.CapsuleGeometry(r, length, 3, 9), place)
}

/** 快遞員：穿羽絨外套，雪場裡背小背包，在雪崩山路送貨時背大紙箱。零件依「顏色槽」合併，換裝時只需要改材質顏色。 */
export class SkierView {
  readonly root = new THREE.Group()
  private readonly pivot = new THREE.Group()
  private readonly upper = new THREE.Group()
  private readonly pack = new THREE.Group()
  /** 背上的兩種東西：平常的小背包，以及送貨的大紙箱 */
  private readonly rucksack = new THREE.Group()
  private readonly parcel = new THREE.Group()
  private readonly arms: THREE.Group[] = []
  private readonly head = new THREE.Group()
  /** 轉動中心以下的整個身體 */
  private readonly body = new THREE.Group()
  /** 原本的外套下襬、袖子、手套和雪杖；換了身材的造型有自己的 */
  private readonly sleeves: THREE.Object3D[] = []
  private readonly poles: THREE.Object3D[] = []
  private readonly legs: { side: number; thigh: THREE.Mesh; shin: THREE.Mesh; boot: THREE.Mesh; ski: THREE.Mesh }[] = []
  /** 雙板的雪板和雪杖；滑單板和走路時收起來 */
  private readonly gear: THREE.Object3D[] = []
  /** 其中摔倒時會飛出去的：雪杖和雪板 */
  private readonly flying: THREE.Object3D[] = []
  /** 單板；第一次用到哪一塊才做哪一塊 */
  private readonly base = new THREE.Group()
  private readonly decks = new Map<BoardId, THREE.Group>()
  /** 戴著的雪鏡；在室內推到額頭上，露出眼睛 */
  private readonly goggles = new THREE.Group()
  private readonly eyes: THREE.Object3D
  private readonly scarf: THREE.Mesh[] = []
  private readonly collar: THREE.Mesh
  /** 整張臉，不含眼睛和雪鏡 */
  private readonly features: THREE.Mesh[] = []
  private readonly hair: THREE.Mesh
  private readonly jacket: THREE.Mesh
  /** 泡湯時的頭髮、毛巾和浴衣下襬；第一次泡湯才做 */
  private spa: THREE.Object3D[] | null = null
  /** 圍巾掛在這裡，側著身體滑時才會往後飄 */
  private readonly wake = new THREE.Group()
  /** 穿過的整套造型，以及現在身上這套 */
  private readonly gowns = new Map<NonNullable<Outfit['set']>, Costume>()
  private gown: Costume | null = null
  private bathing = false
  private readonly hats: Partial<Record<Outfit['hatShape'], THREE.Group>>
  private readonly materials: Record<Slot, THREE.MeshStandardMaterial>
  private crouch = 0
  private air = 0
  private sit = 0
  private packScale = 1
  /** 自己多亮一點，影子才看得清楚 */
  private glow = 0
  /** 被旁邊的橘燈照得多亮 0..1 */
  warm = 0
  private wasWarm = 0
  /** 影子才有：只記深度的材質 */
  private depth: THREE.Material | null = null
  private cast = false
  /** 滑單板時腳尖朝哪一邊（0 是還沒站上單板）、是不是倒著滑，以及身體從板頭往左轉了多少 */
  private toe = 0
  private switched = false
  private face = 0
  /** 空中伸手抓板的程度 0..1 */
  private grab = 0
  private readonly hip = new THREE.Vector3()
  private readonly knee = new THREE.Vector3()
  private readonly ankle = new THREE.Vector3()
  private readonly dir = new THREE.Vector3()
  private readonly gaze = new THREE.Quaternion()
  private readonly angles = new THREE.Euler(0, 0, 0, 'YXZ')

  constructor() {
    const slots: Slot[] = ['jacket', 'pants', 'hat', 'trim', 'accent', 'lens', 'skin', 'hair', 'box', 'tape', 'paper', 'dark', 'blush', 'horn', 'glow', 'mint', 'mouth']
    this.materials = Object.fromEntries(slots.map((s) => [s, new THREE.MeshStandardMaterial({
      flatShading: true, roughness: s === 'lens' ? 0.15 : 0.9, color: FIXED[s] ?? '#ffffff',
    })])) as Record<Slot, THREE.MeshStandardMaterial>

    this.root.rotation.order = 'YXZ'
    this.root.scale.setScalar(1.25)
    this.root.add(this.pivot)
    const { body } = this
    this.pivot.add(body)
    body.add(this.upper, this.base)
    this.upper.add(this.wake)

    // 上半身；原點在髖部，蹲下時整組移動
    this.jacket = this.add(this.upper, 'jacket', ([[0.02, 0.02, 0.36], [0.17, -0.04, 0.365], [0.32, -0.11, 0.35], [0.46, -0.18, 0.31]] as Vec3[])
      .map(([y, z, r]) => placed(new THREE.SphereGeometry(r, 12, 7), { at: [0, y, z], size: [1, 0.36, 0.9] })))
    this.sleeves.push(this.add(this.upper, 'trim', [placed(new THREE.CylinderGeometry(0.365, 0.345, 0.09, 12, 1, true), { at: [0, -0.045, 0.02], size: [1, 1, 0.92] })]))
    this.collar = this.add(this.upper, 'accent', [placed(new THREE.TorusGeometry(0.21, 0.1, 7, 14), { at: [0, 0.66, -0.25], turn: [Math.PI / 2, 0, 0] })])

    const { head } = this
    this.upper.add(head)
    this.features.push(this.add(head, 'skin', [placed(new THREE.SphereGeometry(0.27, 14, 10)), ball(0.05, [0, -0.1, -0.27], 0)]))
    // 笑臉露在雪鏡和圍巾中間
    this.features.push(this.add(head, 'dark', [placed(new THREE.TorusGeometry(0.05, 0.012, 5, 10, Math.PI * 0.8), { at: [0, -0.125, -0.246], turn: [0.45, 0, Math.PI * 1.1] })]))
    this.features.push(this.add(head, 'blush', [-1, 1].map((s) => placed(new THREE.SphereGeometry(0.05, 8, 6), { at: [s * 0.14, -0.13, -0.2], size: [1, 0.75, 0.5] }))))
    head.add(this.goggles)
    this.add(this.goggles, 'accent', [box(0.42, 0.17, 0.12, [0, -0.01, -0.23]), ringAt(0.275, 0.03, [0, 0, 0])])
    this.add(this.goggles, 'lens', [box(0.35, 0.125, 0.13, [0, -0.01, -0.24])])
    this.eyes = this.add(head, 'dark', [-1, 1].map((s) => placed(new THREE.SphereGeometry(0.036, 8, 6), { at: [s * 0.095, 0, -0.25], size: [1, 1.35, 0.6] })))
    this.hair = this.add(head, 'hair', [-1, 1].flatMap((s) => [ball(0.1, [s * 0.255, -0.15, 0.05]), ball(0.088, [s * 0.285, -0.28, 0.04]), ball(0.07, [s * 0.3, -0.39, 0.03])]))
    this.hats = { beanie: new THREE.Group(), bear: new THREE.Group(), bunny: new THREE.Group(), fox: new THREE.Group() }
    for (const [shape, g] of Object.entries(this.hats) as [Outfit['hatShape'], THREE.Group][]) {
      head.add(g)
      const cap = placed(new THREE.SphereGeometry(0.3, 14, 7, 0, Math.PI * 2, 0, 1.45), { at: [0, 0.05, 0] })
      const band = ringAt(0.285, 0.055, [0, 0.1, 0])
      if (shape === 'beanie') {
        this.add(g, 'hat', [cap])
        this.add(g, 'trim', [band, ball(0.14, [0, 0.42, 0.02])])
      } else if (shape === 'bear') {
        this.add(g, 'hat', [cap, ...[-1, 1].map((s) => placed(new THREE.SphereGeometry(0.115, 10, 8), { at: [s * 0.21, 0.3, 0], size: [1, 1, 0.6] }))])
        this.add(g, 'trim', [band, ...[-1, 1].flatMap((s) => [-0.05, 0.05].map((z) => placed(new THREE.SphereGeometry(0.065, 8, 6), { at: [s * 0.21, 0.3, z], size: [1, 1, 0.5] })))])
      } else if (shape === 'fox') {
        const ear = (s: number, r: number, h: number, at: Vec3, deep: number) => placed(new THREE.ConeGeometry(r, h, 4), { at, turn: [0, Math.PI / 4, -s * 0.28], size: [1, 1, deep] })
        this.add(g, 'hat', [placed(new THREE.SphereGeometry(0.315, 14, 7, 0, Math.PI * 2, 0, 1.6), { at: [0, 0.05, 0.01] }), ...[-1, 1].map((s) => ear(s, 0.15, 0.36, [s * 0.19, 0.42, 0.02], 0.65))])
        this.add(g, 'paper', [-1, 1].map((s) => ear(s, 0.09, 0.24, [s * 0.185, 0.4, -0.045], 0.5)))
        this.add(g, 'dark', [-1, 1].map((s) => ear(s, 0.062, 0.14, [s * 0.222, 0.535, 0.02], 0.7)))
        // 斜掛在頭側的狐狸面具
        const mask = new THREE.Group()
        mask.position.set(0.25, 0.2, -0.19)
        mask.rotation.set(-0.35, -0.75, -0.25)
        g.add(mask)
        this.add(mask, 'paper', [
          placed(new THREE.IcosahedronGeometry(0.17, 1), { size: [1, 1.05, 0.45] }), placed(new THREE.ConeGeometry(0.085, 0.2, 5), { at: [0, -0.06, -0.1], turn: [-Math.PI / 2, 0, 0] }),
          ...[-1, 1].map((s) => placed(new THREE.ConeGeometry(0.07, 0.17, 4), { at: [s * 0.1, 0.19, 0], turn: [0, 0, -s * 0.25], size: [1, 1, 0.5] })),
        ])
        this.add(mask, 'trim', [...[-1, 1].map((s) => box(0.085, 0.026, 0.03, [s * 0.075, 0.03, -0.075], [0, 0, s * 0.45])), ball(0.022, [0, 0.1, -0.085]), ball(0.028, [0, -0.065, -0.2])])
      } else {
        this.add(g, 'hat', [cap, band, ...[-1, 1].map((s) => placed(new THREE.CapsuleGeometry(0.085, 0.34, 3, 8), { at: [s * 0.13, 0.52, 0.05], turn: [0.25, 0, -s * 0.18], size: [1, 1, 0.6] }))])
        this.add(g, 'trim', [-1, 1].flatMap((s) => [-0.045, 0.045].map((z) => placed(new THREE.CapsuleGeometry(0.045, 0.28, 3, 6), { at: [s * 0.13, 0.52, 0.05 + z], turn: [0.25, 0, -s * 0.18], size: [1, 1, 0.5] }))))
      }
    }

    // 手臂與雪杖；原點在肩膀
    for (const s of [-1, 1]) {
      const arm = new THREE.Group()
      arm.position.set(s * 0.27, 0.46, -0.18)
      this.sleeves.push(this.add(arm, 'jacket', [limb([0, 0, 0], [s * 0.25, -0.22, 0.03], 0.135), limb([s * 0.25, -0.22, 0.03], [s * 0.23, -0.28, -0.32], 0.125)]))
      this.sleeves.push(this.add(arm, 'trim', [ball(0.15, [s * 0.23, -0.28, -0.4]), ball(0.06, [s * 0.11, -0.23, -0.41])]))
      const pole = this.add(arm, 'dark', [limb([s * 0.23, -0.2, -0.42], [s * 0.43, -0.84, 0.73], 0.022)])
      const basket = this.add(arm, 'accent', [placed(new THREE.CylinderGeometry(0.09, 0.09, 0.03, 8), { at: [s * 0.405, -0.76, 0.58] })])
      this.flying.push(pole)
      this.gear.push(pole, basket)
      this.poles.push(pole, basket)
      this.upper.add(arm)
      this.arms.push(arm)
      const leg = (r: number) => {
        const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, GROWN.bone * 0.94, 3, 9), this.materials.pants)
        m.castShadow = m.receiveShadow = true
        body.add(m)
        return m
      }
      // 雪板的原點在雪面上，競速時才能繞著板刃立起來
      const ski = this.add(body, 'accent', [box(0.17, 0.05, 1.9, [0, 0.05, -0.1]), box(0.17, 0.05, 0.34, [0, 0.12, -1.18], [0.5, 0, 0])])
      ski.position.x = s * 0.22
      this.gear.push(ski)
      this.flying.push(ski)
      const boot = this.add(body, 'trim', [placed(new THREE.CylinderGeometry(0.155, 0.165, 0.2, 10), { at: [0, -0.07, 0.05] }), placed(new THREE.SphereGeometry(0.17, 10, 8), { at: [0, -0.15, -0.09], size: [0.98, 0.6, 1.2] })])
      boot.rotation.order = 'ZYX'
      this.legs.push({ side: s, thigh: leg(THIGH), shin: leg(SHIN), boot, ski })
    }

    // 背上的東西：小背包上面露出一個小包裹，不會擋住身體怎麼傾斜
    this.pack.rotation.x = -0.36
    this.upper.add(this.pack)
    this.pack.add(this.rucksack, this.parcel)
    this.add(this.rucksack, 'accent', [box(0.38, 0.54, 0.2, [0, 0, 0]), box(0.28, 0.24, 0.08, [0, -0.1, 0.13])])
    this.add(this.rucksack, 'dark', [box(0.39, 0.05, 0.21, [0, 0.13, 0])])
    this.add(this.rucksack, 'box', [box(0.34, 0.17, 0.19, [0, 0.355, 0])])
    this.add(this.rucksack, 'tape', [box(0.05, 0.175, 0.195, [0, 0.355, 0])])
    this.parcel.position.z = 0.09
    this.delivering = false
    this.add(this.parcel, 'box', [box(0.72, 0.62, 0.46, [0, 0, 0])])
    this.add(this.parcel, 'trim', [box(0.13, 0.635, 0.475, [0, 0, 0])])
    this.add(this.parcel, 'tape', [box(0.735, 0.07, 0.485, [0, -0.05, 0])])
    this.add(this.parcel, 'paper', [box(0.2, 0.15, 0.02, [0.2, 0.18, 0.235])])

    for (let i = 0; i < 7; i++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.05, 0.24), this.materials[i % 2 ? 'trim' : 'accent'])
      m.castShadow = true
      this.wake.add(m)
      this.scarf.push(m)
    }
    this.grow()
  }

  private get build() { return (!this.bathing && this.gown?.build) || GROWN }
  /** 照現在的身材擺好頭、手、腿和背包；泡湯時大家都一樣。 */
  private grow() {
    const { build: b, head, hats: { beanie } } = this, leg = b.child ? 0.66 : 1
    this.body.position.y = -b.pivot
    head.position.set(...b.head)
    head.scale.setScalar(b.size)
    this.pack.position.set(...b.pack)
    this.arms.forEach((arm, i) => arm.position.set((i ? 1 : -1) * (b.child ? 0.23 : 0.27), b.child ? 0.4 : 0.46, b.child ? -0.06 : -0.18))
    for (const { thigh, shin } of this.legs) {
      thigh.scale.set(1, leg, 1)
      shin.scale.set(1, leg, 1)
    }
    // 雪鏡的帶子在頭髮外面
    this.goggles.scale.set(b.child ? 1.08 : 1, 1, b.child ? 1.08 : 1)
    // 毛帽往後一點，露出瀏海
    beanie!.position.set(0, b.child ? 0.055 : 0, b.child ? 0.02 : 0)
    beanie!.rotation.x = b.child ? 0.2 : 0
    beanie!.scale.setScalar(b.child ? 1.04 : 1)
  }

  /** 正在送貨：背上換成大紙箱。 */
  set delivering(yes: boolean) {
    this.parcel.visible = yes
    this.rucksack.visible = !yes && !this.gown
    this.spread()
  }

  /** 換上這一套身上多的東西；第一次穿到才做。 */
  private dressUp(set: NonNullable<Outfit['set']>) {
    let gown = this.gowns.get(set)
    if (!gown) this.gowns.set(set, gown = COSTUMES[set]({ upper: this.upper, head: this.head, arms: this.arms, legs: this.legs, add: this.add.bind(this) }))
    return gown
  }
  /** 尾巴張多開；背著大紙箱時往下、往兩邊讓開。 */
  private spread() {
    if (!this.gown?.tail) return
    const { back, tail } = this.gown, loaded = this.parcel.visible
    back.position.set(0, loaded ? -0.14 : -0.02, loaded ? 0.24 : 0.3)
    tail.forEach((g, i) => {
      const s = i - 1
      g.scale.setScalar(loaded ? 0.72 : 0.8)
      g.rotation.set(loaded ? 1.15 : 0.62, s * 0.3, -s * (loaded ? 1.15 : 0.8))
    })
  }

  private add(parent: THREE.Object3D, slot: Slot, parts: THREE.BufferGeometry[]) {
    const mesh = new THREE.Mesh(merged(parts), this.materials[slot])
    mesh.castShadow = mesh.receiveShadow = true
    parent.add(mesh)
    if (this.depth) this.shade(mesh, this.depth)
    return mesh
  }

  /** 踩著哪一塊單板；沒有的話全部收起來。 */
  private mount(board: BoardPose | undefined) {
    this.base.visible = !!board
    if (!board) {
      this.toe = 0
      return
    }
    let deck = this.decks.get(board.id)
    if (!deck) {
      deck = new THREE.Group()
      for (const { slot, geometry } of deckParts(board.id)) this.add(deck, slot, [geometry])
      this.base.add(deck)
      this.decks.set(board.id, deck)
    }
    for (const d of this.decks.values()) d.visible = d === deck
    // 倒著滑時板尾在前，前刃還是在腳尖那邊
    deck.rotation.y = board.switched ? Math.PI : 0
    deck.scale.x = board.switched ? -board.toe : board.toe
  }

  wear(o: Outfit) {
    for (const slot of ['jacket', 'pants', 'hat', 'trim', 'accent', 'lens'] as const) this.materials[slot].color.set(o[slot])
    this.materials.hair.color.set(o.hair ?? FIXED.hair!)
    for (const m of Object.values(this.materials)) m.emissive.copy(m.color)
    for (const [shape, g] of Object.entries(this.hats)) g.visible = shape === o.hatShape
    this.materials.glow.color.set(o.glow ?? o.accent)
    this.materials.glow.emissive.copy(this.materials.glow.color)
    this.gown = o.set ? this.dressUp(o.set) : null
    this.delivering = this.parcel.visible
    this.undress(false)
  }

  /** 泡湯的打扮：浴衣、頭上放一條毛巾，不戴帽子、雪鏡和圍巾。換回來時再呼叫一次 wear。 */
  bathe() {
    this.spa ??= [
      this.add(this.head, 'hair', [placed(new THREE.SphereGeometry(0.295, 14, 8, 0, Math.PI * 2, 0, 1.75), { at: [0, 0.03, 0.035] }), ball(0.13, [0, 0.13, 0.31])]),
      this.add(this.head, 'paper', [box(0.36, 0.07, 0.27, [0, 0.335, 0], [0.05, 0.1, 0]), box(0.3, 0.06, 0.25, [0.01, 0.39, 0.01], [0.05, 0.2, 0])]),
      this.add(this.upper, 'jacket', [limb([0, 0.05, 0], [0, 0.42, -0.2], 0.27), placed(new THREE.CylinderGeometry(0.29, 0.37, 0.46, 12), { at: [0, -0.26, 0.02] })]),
      this.add(this.upper, 'accent', [placed(new THREE.CylinderGeometry(0.31, 0.32, 0.13, 12), { at: [0, -0.03, 0.02] })]),
    ]
    for (const [slot, color] of [['jacket', '#4f7fc4'], ['pants', FIXED.skin!], ['trim', FIXED.skin!], ['accent', '#ffc531']] as const) {
      this.materials[slot].color.set(color)
      this.materials[slot].emissive.set(color)
    }
    for (const g of Object.values(this.hats)) g.visible = false
    this.undress(true)
  }
  private undress(bathing: boolean) {
    for (const o of this.spa ?? []) o.visible = bathing
    this.bathing = bathing
    const hides = bathing ? [] : this.gown?.hides ?? [], face = !hides.includes('face'), figure = !hides.includes('figure')
    for (const o of this.features) o.visible = face && figure
    for (const o of this.sleeves) o.visible = figure
    this.hair.visible = !hides.includes('hair')
    this.jacket.visible = !bathing && figure
    this.goggles.visible = !bathing && face
    this.collar.visible = !bathing && !hides.includes('collar')
    this.wake.visible = !bathing && !this.gown
    for (const gown of this.gowns.values()) for (const o of [...gown.parts, gown.back]) o.visible = !bathing && gown === this.gown
    this.grow()
  }

  /** 變成半透明的影子。先畫一遍只記深度，身體裡面的零件才不會透出來。 */
  haunt() {
    const depth = this.depth = new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true })
    const parts: THREE.Mesh[] = []
    this.root.traverse((o) => { if (o instanceof THREE.Mesh) parts.push(o) })
    for (const part of parts) this.shade(part, depth)
    for (const m of Object.values(this.materials)) m.transparent = true
    this.glow = 0.3
  }
  /** 影子畫得像真的人一樣：不發亮，雪地上也有影子。要先 haunt。 */
  set solid(v: boolean) {
    this.cast = v
    this.glow = v ? 0 : 0.3
    this.root.traverse((o) => { if (o instanceof THREE.Mesh && o.material !== this.depth) o.castShadow = v })
  }
  private shade(part: THREE.Mesh, depth: THREE.Material) {
    const under = new THREE.Mesh(part.geometry, depth)
    under.renderOrder = 20
    part.renderOrder = 21
    part.castShadow = this.cast
    part.receiveShadow = false
    part.add(under)
  }
  set opacity(v: number) { for (const m of Object.values(this.materials)) m.opacity = v }

  /** 送出包裹後，背上的箱子會重新彈出來。 */
  popPack() { this.packScale = 0 }

  /** 雪板和雪杖脫落：照現在的位置各複製一份，中心就是東西的中間，交給 Loose 甩出去。 */
  shed(): THREE.Object3D[] {
    this.root.updateWorldMatrix(true, true)
    const parts = this.base.visible ? [...this.decks.values()].filter((d) => d.visible) : this.flying.filter((o) => o.visible)
    return parts.map((part) => {
      const holder = new THREE.Object3D(), copy = part.clone()
      new THREE.Box3().setFromObject(part).getCenter(holder.position)
      part.matrixWorld.decompose(copy.position, copy.quaternion, copy.scale)
      holder.updateMatrixWorld()
      holder.attach(copy)
      return holder
    })
  }

  /** 背包目前的世界座標，作為飛出包裹的起點。 */
  packPosition(target: THREE.Vector3) { return this.pack.getWorldPosition(target) }

  update(p: Pose, time: number, dt: number, night: number) {
    if (this.warm || this.wasWarm) for (const m of Object.values(this.materials)) m.emissive.copy(m.color).multiply(tint.setRGB(1, 1, 1).lerp(LANTERN, this.warm))
    this.wasWarm = this.warm
    for (const m of Object.values(this.materials)) m.emissiveIntensity = 0.06 + this.glow + night * 0.26 + this.warm * 0.4
    this.materials.glow.emissiveIntensity += 0.4
    this.root.visible = p.visible
    this.root.position.copy(p.position)
    // 身體傾斜多、雪板傾斜少，板子才不會插進雪裡
    this.root.rotation.set(p.pitch, p.yaw, p.lean * 0.4 + (p.roll ?? 0))

    const { walk } = p, board = walk ? undefined : p.board, carry = walk?.carry ? p.board ?? 'skis' : null
    const { build } = this
    for (const o of this.gear) o.visible = !walk && !board
    if (build.child) for (const o of this.poles) o.visible = false
    this.pack.visible = !walk || !!carry
    this.mount(carry === 'skis' ? undefined : carry ?? board)
    this.shoulder(carry)
    this.eyes.visible = !!walk && this.features[0].visible
    this.eyes.scale.y = p.rest?.asleep ? 0.16 : 1
    if (build.child) this.goggles.position.set(0, 0.02, 0)
    else this.goggles.position.set(0, walk ? 0.2 : 0.045, walk ? -0.03 : 0)

    this.shift = damp(this.shift, p.style?.shift ?? 0, 11, dt)
    this.glance = damp(this.glance, p.style?.glance ?? 0, 14, dt)
    this.reach = damp(this.reach, p.style?.grab ? 1 : 0, 15, dt)
    if (p.style?.grab) this.hand = p.style.side
    const t = p.tumble
    const tumble = t > 0 ? (1 - (1 - t) ** 2) * Math.PI * 4 : 0
    // 跌坐時整個人往後倒、腰放低，雪板前端翹起來；滑單板是往背後倒，腳尖那邊翹起來
    this.sit = damp(this.sit, p.sit ?? 0, 11, dt)
    const back = this.sit * 0.95, { turn = 0, flat = 0, bare = false } = p.fall ?? {}
    if (bare) {
      for (const o of this.gear) o.visible = false
      this.base.visible = false
    }
    this.pivot.rotation.set(p.flip - tumble - turn - flat * FLAT + (board ? 0 : back), -p.spin - this.shift, board ? board.toe * back : 0)
    this.pivot.position.y = build.pivot - this.sit * build.sink - flat * (build.pivot - 0.33)

    this.crouch = damp(this.crouch, Math.max(p.crouch, this.sit), 14, dt)
    this.air = damp(this.air, Math.max(p.air, flat, t > 0 && t < 0.9 ? 1 : 0), 9, dt)
    this.firm = damp(this.firm, p.firm ? 1 : 0, 12, dt)
    if (board) this.sideways(p, board, time, dt)
    else this.forwards(p, time)
    if (build.child) this.balance(p, board, time)
    if (p.wave) this.arms[p.wave > 0 ? 1 : 0].rotation.set(0, 0, p.wave * ((build.child ? 0.95 : 2) + Math.sin(time * 7) * 0.22))

    this.packScale = damp(this.packScale, 1, 7, dt)
    this.pack.scale.setScalar(Math.max(0.001, this.packScale) * build.load)

    const wind = clamp(p.speed / 22, 0.12, 1.2)
    if (this.gown) {
      const { back, tail, flames, sway } = this.gown
      sway?.(time, wind, p.lean + (p.race?.lean ?? 0) * -0.5, this.parcel.visible)
      back.visible = !p.rest && !this.bathing && (!!tail || !this.parcel.visible)
      // 尾巴輕輕搖，滑得愈快搖得愈快
      tail?.forEach((g, i) => { g.rotation.y = (i - 1) * 0.3 + Math.sin(time * (2 + wind * 5) - i * 1.1) * 0.13 })
      if (flames) {
        flames.visible = !walk
        flames.scale.y = 0.3 + wind * 0.8 + Math.sin(time * 31) * 0.07
      }
    }
    this.scarf.forEach((m, i) => {
      const wave = Math.sin(time * (4 + wind * 6) - i * 0.9) * 0.022 * i
      // 靜止時垂下，加速後往後飄
      m.position.set(0.24 + i * 0.045 * wind, 0.68 - i * 0.19 * (1 - Math.min(1, wind)) + wave, -0.05 + i * 0.2 * Math.min(1.05, 0.2 + wind))
      m.rotation.x = 1.2 * (1 - Math.min(1, wind)) + Math.cos(time * (4 + wind * 6) - i * 0.9) * 0.13
    })
  }

  /** 把雪板扛在右肩上，或是放回腳下。 */
  private shoulder(carry: BoardPose | 'skis' | null) {
    this.base.position.set(carry ? 0.5 : 0, carry ? 0.95 : this.base.position.y, 0)
    this.base.rotation.set(0, 0, carry ? Math.PI / 2 - 0.12 : this.base.rotation.z)
    this.legs.forEach(({ side, ski }) => {
      if (carry) ski.visible = carry === 'skis'
      ski.position.set(carry ? 0.36 + side * 0.05 : side * this.build.wide, carry ? 0.7 + this.build.tall : 0, carry ? 0.1 : 0)
      ski.rotation.y = 0
      ski.rotation.x = carry ? 0.42 : 0
      if (carry) ski.rotation.z = (side * Math.PI) / 2
    })
  }

  /** 空中扭多少、手伸向雪板多少 0..1、用哪隻手 */
  private shift = 0
  private glance = 0
  private reach = 0
  private hand = 1

  /** 面向前方：滑雙板，或是走路。 */
  private forwards(p: Pose, time: number) {
    const { walk } = p, c = this.crouch
    const b = this.build, { length = 1, tilt = 0, lean = 0, twist = 0, tuck = 0 }: Partial<RacePose> = p.race ?? {}
    // 慢慢滑的時候雪板擺成披薩；快了、轉彎或競速就平行
    const wedge = !b.child || walk || p.rest || p.race ? 0 : Math.max(p.brace ?? 0, clamp(1.6 - p.speed / 10, 0, 1) * (1 - 0.5 * Math.min(1, Math.abs(p.lean) * 2.8)) * (1 - this.air)), wide = b.wide + wedge * 0.07
    this.upper.rotation.order = 'XYZ'
    this.wake.rotation.y = 0
    const tall = b.tall - b.low * c, sideways = Math.sin(lean), upright = Math.cos(lean)
    this.upper.position.set(-p.lean * 0.12 + tall * sideways, tall * upright, 0.1 + 0.06 * c)
    this.upper.rotation.z = p.lean * b.sway - lean * 0.5
    this.upper.rotation.y = twist + this.shift * 1.15
    this.upper.rotation.x = -0.42 * c - 0.35 * this.sit + 0.12 * this.air + Math.sin(time * 9) * 0.012 * clamp(p.speed / 20, 0, 1) - tuck * 0.62 - this.reach * 0.5
    this.head.rotation.set(tuck * 0.75 + (b.child ? 0.24 * c : 0), -this.glance + (b.child ? clamp(p.lean * 1.3, -0.6, 0.6) : 0), 0)
    // 走路時站直，手腳交替擺動；停下來會輕輕呼吸
    const swing = walk ? Math.sin(walk.stride * Math.PI) * walk.pace : 0, stand = walk ? b.stand : 0
    if (walk) this.upper.position.y += stand + Math.abs(Math.cos(walk.stride * Math.PI)) * 0.035 * walk.pace + Math.sin(time * 2.2) * 0.006
    this.arms.forEach((arm, i) => {
      const s = i ? 1 : -1
      arm.rotation.z = s * (this.air * 1.05 + Math.sin(time * 11 + i) * 0.1 * this.air) - (walk ? s * 0.22 : 0)
      arm.rotation.x = 0.35 * c - (walk ? 0.5 - s * swing * 0.7 : 0) + tuck * 0.45
      arm.rotation.y = s * tuck * 0.3
      // 一手往下抓雪板，另一手舉高保持平衡
      const down = s === this.hand ? this.reach : 0, up = s === this.hand ? 0 : this.reach
      arm.rotation.x = lerp(arm.rotation.x, 0.15, down)
      arm.rotation.z = lerp(lerp(arm.rotation.z, s * 0.22, down), s * 1.9, up)
    })

    const joints = ({ side: s }: { side: number }) => {
      const hip = b.tall - 0.02 - b.low * c + stand
      this.hip.set(s * b.hips - p.lean * 0.12 + hip * sideways, hip * upright, 0.12 + 0.06 * c)
      this.ankle.set(s * wide + Math.sin(tilt) * 0.32, Math.cos(tilt) * 0.32 + this.reach * (b.child ? 0.2 : 0.36), 0.02)
    }
    this.hold(this.firm > 0.01 && !walk, joints)
    for (const leg of this.legs) {
      const s = leg.side
      joints(leg)
      this.hip.add(this.tug)
      leg.ski.scale.z = length * b.ski
      if (!walk?.carry) {
        leg.ski.rotation.z = -tilt
        leg.ski.rotation.y = s * wedge * 0.24
        leg.ski.position.x = s * wide
        leg.ski.position.y += this.reach * (b.child ? 0.2 : 0.36)
        // 抓板時兩片雪板錯開
        leg.ski.rotation.x += this.reach * s * 0.16
      }
      leg.boot.rotation.set(0, s * wedge * 0.24, -tilt)
      if (walk) {
        // 往前跨的那隻腳離地
        this.ankle.x = s * 0.15
        this.ankle.y -= 0.06 - Math.max(0, -s * Math.cos(walk.stride * Math.PI)) * 0.13 * walk.pace
        this.ankle.z = 0.08 + s * swing * (b.child ? 0.18 : 0.3)
      }
      leg.boot.position.copy(this.ankle)
      const half = this.hip.distanceTo(this.ankle) / 2
      const bend = Math.sqrt(Math.max(0.004, this.build.bone ** 2 - half * half))
      this.knee.addVectors(this.hip, this.ankle).multiplyScalar(0.5)
      this.knee.z -= bend
      this.knee.x += s * 0.05
      this.stretch(leg.thigh, this.hip, this.knee)
      this.stretch(leg.shin, this.knee, this.ankle)
    }
    if (p.rest && !p.rest.lie) this.seated(p.rest.ease, time)
  }

  /** 小女生的手：平常像小企鵝一樣張開，轉彎時一手高一手低。手臂本來就往旁邊伸，所以和大人的轉法不一樣。 */
  private balance(p: Pose, board: BoardPose | undefined, time: number) {
    const { air, reach, hand, grab } = this, { tuck = 0, lean = 0 }: Partial<RacePose> = p.race ?? {}, { walk, rest } = p, toe = board?.toe ?? 0
    const swing = walk ? Math.sin(walk.stride * Math.PI) * walk.pace : 0, tip = board ? 0 : clamp(p.lean * 1.2 - lean * 0.45, -0.5, 0.5)
    this.arms.forEach((arm, i) => {
      const s = i ? 1 : -1, wobble = Math.sin(time * 4.3 + i * 2) * 0.07
      if (rest && !rest.lie) arm.rotation.set(0, s * lerp(0.14, 1.1, rest.ease), -s * lerp(1, 0.7, rest.ease))
      else if (walk?.carry && s > 0) arm.rotation.set(0, 0.7, 0.3)
      else if (walk) arm.rotation.set(s * swing * 0.7, 0, -s * 1.05)
      else {
        // 抓板的手往下伸，另一手舉高；競速蹲低時兩手往前收
        const down = Math.max(s === hand ? reach : 0, s * toe > 0 ? grab : 0), up = s === hand ? 0 : reach
        arm.rotation.set(0, s * (0.2 + tuck * 1.05), lerp(lerp(s * (0.06 + 0.5 * air - 0.45 * tuck) + tip * (1 - tuck) + wobble, -s * 1.15, down), s * 0.95, up))
      }
    })
  }

  /** 坐在椅子上：腰放低、大腿往前、小腿垂下來，手放在腿上。這時角色的原點在坐墊上。 */
  private seated(k: number, time: number) {
    const { upper, build: b } = this, short = b.bone / GROWN.bone
    upper.position.y = lerp(upper.position.y, 0.23 + Math.sin(time * 2.2) * 0.006, k)
    upper.position.z = lerp(upper.position.z, 0.14, k)
    upper.rotation.x = 0.14 * k
    this.arms.forEach((arm, i) => {
      const s = i ? 1 : -1
      arm.rotation.x = lerp(arm.rotation.x, -0.12, k)
      arm.rotation.z = lerp(arm.rotation.z, -s * 0.34, k)
    })
    for (const leg of this.legs) {
      this.hip.set(leg.side * b.hips, lerp(b.tall + 0.05, 0.15, k), 0.1)
      this.ankle.lerpVectors(leg.boot.position, this.dir.set(leg.side * 0.17, 0.15 - 0.39 * short + Math.sin(time * 1.6 + leg.side) * 0.015, 0.1 - 0.46 * short), k)
      leg.boot.position.copy(this.ankle)
      const reach = this.dir.subVectors(this.ankle, this.hip), half = reach.length() / 2, bend = Math.sqrt(Math.max(0.004, this.build.bone ** 2 - half * half))
      // 膝蓋往前、往上彎
      this.knee.set(0, -reach.z, reach.y).normalize().multiplyScalar(bend).addScaledVector(this.hip, 0.5).addScaledVector(this.ankle, 0.5)
      this.stretch(leg.thigh, this.hip, this.knee)
      this.stretch(leg.shin, this.knee, this.ankle)
    }
  }

  /** 側著身體：滑單板。 */
  private sideways(p: Pose, { id, toe, switched, look }: BoardPose, time: number, dt: number) {
    const mount = mountOf(id), want = -toe * mount.facing
    // 放鬆只有整個人的傾斜，板子也要跟著立刃
    const { tilt = -p.lean * 1.25, lean = -p.lean * 0.5, tuck = 0 }: Partial<RacePose> = p.race ?? {}
    if (!this.toe) this.face = want
    // 空中轉了半圈落地，人沒有動，只是換另一頭當板頭；身體再慢慢轉到面向前方
    else if (this.switched !== switched) this.face = wrap(this.face + Math.PI)
    this.toe = toe
    this.switched = switched
    this.face += wrap(want - this.face) * (1 - Math.exp(-9 * dt))

    // 前刃的彎站得高、腰往前推；後刃的彎像坐在椅子上
    const { face, sit, air, build: b } = this, inside = lean * toe, heel = clamp(-inside / 0.6, 0, 1), toes = clamp(inside / 0.6, 0, 1)
    const c = clamp(this.crouch + heel * 0.3 - toes * 0.1 + air * 0.35, 0, 1.15)
    const fx = -Math.sin(face), fz = -Math.cos(face), sideways = Math.sin(lean), upright = Math.cos(lean)
    // 立刃時板子抬高一點，才不會插進雪裡；跳起來時收腳
    const lift = Math.abs(Math.sin(tilt)) * mount.waist + air * 0.24 + this.reach * 0.16
    this.base.position.y = lift
    this.base.rotation.z = -tilt

    const seat = 0.1 + 0.1 * c + 0.16 * heel - 0.12 * toes, centre = (mount.front.z + mount.rear.z) / 2
    const place = (target: THREE.Vector3, height: number) => target.set(height * sideways - fx * seat, height * upright + lift * 0.6, centre - fz * seat)
    place(this.upper.position, b.tall - 0.01 - b.low * c)
    this.upper.rotation.order = 'ZYX'
    this.upper.rotation.set(
      -0.34 * c - 0.3 * heel + 0.16 * toes - 0.3 * sit + 0.1 * air + Math.sin(time * 9) * 0.012 * clamp(p.speed / 20, 0, 1) - tuck * 0.5,
      face * 0.88 + look * 0.2 + this.shift * 1.15, p.lean * 0.6 - lean * 0.55,
    )
    // 頭一直看著要去的地方，不跟著身體歪
    const turn = this.upper.rotation.y + clamp(wrap(look - this.upper.rotation.y), -1.45, 1.45)
    this.head.quaternion.copy(this.gaze.copy(this.upper.quaternion).invert()).multiply(this.gaze.setFromEuler(this.angles.set(-0.04, turn, p.lean * 0.3 - lean * 0.2)))
    this.wake.rotation.y = look - this.upper.rotation.y

    // 轉體或空翻時，後手往下抓住板子
    this.grab = damp(this.grab, air > 0.4 && Math.abs(p.spin) + Math.abs(p.flip) > 0.7 || p.style?.grab ? 1 : 0, 12, dt)
    this.arms.forEach((arm, i) => {
      const s = i ? 1 : -1, front = s * toe < 0, hold = front ? 0 : this.grab
      arm.rotation.z = s * ((front ? 0.42 : 0.3) + air * 0.55 + Math.sin(time * 11 + i) * 0.1 * air) * (1 - hold) - s * hold * 0.25
      arm.rotation.y = -s * ((front ? 0.35 : 0.6) * (1 - tuck * 0.8)) * (1 - hold)
      arm.rotation.x = 0.2 * c + tuck * 0.4 - hold * 0.9
    })

    const joints = ({ side: s }: { side: number }) => {
      const foot = s * toe < 0 ? mount.front : mount.rear
      // 髖部的左右跟著身體的方向
      place(this.hip, b.tall - 0.04 - b.low * c)
      this.hip.x += s * 0.13 * Math.cos(face)
      this.hip.z -= s * 0.13 * Math.sin(face)
      const up = SOLE + ANKLE
      this.ankle.set(Math.sin(tilt) * up, lift + Math.cos(tilt) * up, foot.z)
    }
    this.hold(this.firm > 0.01, joints)
    for (const leg of this.legs) {
      const s = leg.side, foot = s * toe < 0 ? mount.front : mount.rear
      joints(leg)
      this.hip.add(this.tug)
      leg.boot.position.copy(this.ankle)
      const turned = toe * (foot.turn - Math.PI / 2)
      leg.boot.rotation.set(0, turned, -tilt)
      const half = this.hip.distanceTo(this.ankle) / 2, bend = Math.sqrt(Math.max(0.004, this.build.bone ** 2 - half * half))
      // 膝蓋往腳尖的方向彎
      const knee = (turned + face) / 2
      this.knee.addVectors(this.hip, this.ankle).multiplyScalar(0.5)
      this.knee.x -= Math.sin(knee) * bend
      this.knee.z -= Math.cos(knee) * bend
      this.stretch(leg.thigh, this.hip, this.knee)
      this.stretch(leg.shin, this.knee, this.ankle)
    }
  }

  /** 腿不夠長時，整個身體往腳那邊移一點。hipOf、ankleOf 算出每隻腳的位置。 */
  private readonly tug = new THREE.Vector3()
  /** 剛落地時慢慢收緊，才不會跳一下 */
  private firm = 0
  private hold(on: boolean, joints: (leg: { side: number }) => void) {
    this.tug.set(0, 0, 0)
    if (!on) return
    const { build } = this, reach = lerp(build.loose, build.reach, this.firm)
    // 兩隻腳都要顧到，來回修幾次
    for (let i = 0; i < 4; i++) for (const leg of this.legs) {
      joints(leg)
      const far = this.dir.subVectors(this.ankle, this.hip.add(this.tug)), long = far.length()
      if (long > reach) this.tug.addScaledVector(far, 1 - reach / long)
    }
    this.upper.position.add(this.tug)
  }

  private stretch(m: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3) {
    m.position.addVectors(a, b).multiplyScalar(0.5)
    m.quaternion.setFromUnitVectors(UP, this.dir.subVectors(b, a).normalize())
  }
}
