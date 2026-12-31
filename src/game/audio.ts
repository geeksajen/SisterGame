import type { Blow } from './knock'
import { clamp } from './terrain'

/** 換過去時有聲音的畫面；雪場列表、載入中和選起點只有雪掃過的聲音 */
const PLACES = ['menu', 'road', 'closet', 'profile', 'boards', 'resorts', 'loading', 'map'] as const
export type Place = typeof PLACES[number]
export const isPlace = (screen: string): screen is Place => (PLACES as readonly string[]).includes(screen)

/** 所有聲音都即時合成，不需要音檔。 */
export class GameAudio {
  private ctx: AudioContext | null = null
  private master!: GainNode
  private wind!: { gain: GainNode; filter: BiquadFilterNode }
  private carve!: { gain: GainNode; filter: BiquadFilterNode }
  private rumble!: { gain: GainNode; filter: BiquadFilterNode }
  private scrape!: { gain: GainNode; filter: BiquadFilterNode }
  private noise!: AudioBuffer
  /** 壓雪的脆聲、鬆雪的悶聲 */
  private grain!: AudioBuffer
  private crisp!: { gain: GainNode; filter: BiquadFilterNode }
  private hush!: { gain: GainNode; filter: BiquadFilterNode }
  /** 腳下的雪多鬆；雪崩山路和競速練習不分，是 null */
  private soft: number | null = null
  private muted: boolean
  private coinStreak = 0
  private lastCoin = 0

  constructor(muted: boolean) { this.muted = muted }

  /** 瀏覽器規定要在使用者操作後才能發聲，所以在按下開始時呼叫。 */
  unlock() {
    if (this.ctx) {
      void this.ctx.resume()
      return
    }
    try {
      this.ctx = new AudioContext()
    } catch {
      return
    }
    const ctx = this.ctx
    this.master = ctx.createGain()
    this.master.gain.value = this.muted ? 0 : 0.6
    this.master.connect(ctx.destination)
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
    const data = this.noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    this.wind = this.noiseLoop('bandpass', 500, 0.6)
    this.carve = this.noiseLoop('highpass', 2600, 0.5)
    this.rumble = this.noiseLoop('lowpass', 95, 1.2)
    this.scrape = this.noiseLoop('bandpass', 850, 0.9)
    // 一粒一粒的雜音，聽起來像刃刮過壓實的雪
    this.grain = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate)
    const bits = this.grain.getChannelData(0)
    for (let i = 0, left = 0, loud = 0; i < bits.length; i++) {
      if (left-- <= 0) { left = ctx.sampleRate * (0.002 + Math.random() * 0.012); loud = Math.random() < 0.35 ? 1 : 0.25 + Math.random() * 0.3 }
      bits[i] = (Math.random() * 2 - 1) * loud
    }
    this.crisp = this.noiseLoop('bandpass', 3000, 0.55, this.grain)
    this.hush = this.noiseLoop('lowpass', 480, 0.5)
  }

  private noiseLoop(type: BiquadFilterType, frequency: number, q: number, buffer = this.noise) {
    const ctx = this.ctx!
    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.loop = true
    const filter = ctx.createBiquadFilter()
    filter.type = type
    filter.frequency.value = frequency
    filter.Q.value = q
    const gain = ctx.createGain()
    gain.gain.value = 0
    source.connect(filter).connect(gain).connect(this.master)
    source.start(0, Math.random())
    return { gain, filter }
  }

  setMuted(muted: boolean) {
    this.muted = muted
    if (this.ctx) this.master.gain.setTargetAtTime(muted ? 0 : 0.6, this.ctx.currentTime, 0.03)
  }

  /** 持續音：風聲、刻滑聲、雪崩低鳴，以及競速時雪板打滑刮雪的聲音。snow 是雪場裡腳下的雪：edge 壓得多深 0..1、soft 多鬆 0..1。 */
  ambience(speed: number, carving: number, danger: number, skidding = 0, snow: { edge: number; soft: number; touching: boolean } | null = null) {
    if (!this.ctx) return
    this.underfoot(speed, snow)
    if (snow) {
      carving = 0
      skidding *= 1 - snow.soft
    }
    const t = this.ctx.currentTime
    const s = clamp(speed / 40, 0, 1)
    this.wind.gain.gain.setTargetAtTime(s * s * 0.3 * (1 + this.heat * 1.6), t, 0.12)
    this.wind.filter.frequency.setTargetAtTime(350 + s * 1100 + this.heat * 500, t, 0.12)
    this.carve.gain.gain.setTargetAtTime(clamp(carving, 0, 1) * 0.12, t, 0.05)
    this.rumble.gain.gain.setTargetAtTime(danger * danger * 1.5, t, 0.2)
    this.scrape.gain.gain.setTargetAtTime(clamp(skidding, 0, 1) * 0.5, t, 0.04)
    this.scrape.filter.frequency.setTargetAtTime(600 + s * 700, t, 0.1)
  }

  private underfoot(speed: number, snow: { edge: number; soft: number; touching: boolean } | null) {
    const t = this.ctx!.currentTime, s = clamp(speed / 28, 0, 1), { edge = 0, soft = 0 } = snow ?? {}
    this.soft = snow && soft
    const moving = snow?.touching ? clamp(speed / 7, 0, 1) : 0, deep = clamp(edge, 0, 1) ** 1.4
    // 壓雪：直滑只有細細的沙沙聲，壓得愈深愈響、愈脆
    this.crisp.gain.gain.setTargetAtTime(moving * (1 - soft) * (0.018 + deep * (0.16 + s * 0.2)), t, 0.045)
    this.crisp.filter.frequency.setTargetAtTime(2300 + s * 1100 + deep * 900, t, 0.06)
    // 鬆雪：一直有低低的沙聲，壓下去更厚，開關都比較慢
    this.hush.gain.gain.setTargetAtTime(moving * soft * (0.13 + s * 0.12 + deep * 0.55), t, 0.11)
    this.hush.filter.frequency.setTargetAtTime(330 + s * 170 + deep * 260, t, 0.12)
  }
  /** 連續做得多好 0..1，風聲跟著變大 */
  heat = 0
  /** 用力煞停：雪板橫著刮，一大片雪撲出去。 */
  wall(power: number) {
    this.swish(1400, 3800, 500, 0.75, 0.6 + power * 0.8)
    this.thud(620, 0.45, 0.5 + power * 0.8, 0.03)
  }
  /** 換邊換得漂亮：雪板彈起來的一聲，連愈多愈亮。 */
  spring(streak: number, good: number, soft: number) {
    const up = Math.min(streak - 1, 7)
    this.swish(1500 + up * 160, 4200 + up * 260, 2200, 0.2, (0.45 + good * 0.4) * (1 - soft * 0.6))
    if (soft > 0.3) this.thud(700, 0.2, 0.6)
    if (streak > 1) this.tone(392 * 2 ** ([0, 2, 4, 7, 9, 12, 14, 16][up] / 12), 0, 0.22, 0.05 + good * 0.025, 'sine')
  }
  /** 連續次數升級：愈高級，音愈多、愈響。 */
  levelUp(level: number) {
    const loud = 0.07 + level * 0.012
    for (let i = 0; i < level + 1; i++) this.tone(523 * 2 ** ([0, 4, 7, 12, 16, 19][i] / 12), i * 0.055, i === level ? 0.55 : 0.2, loud, 'triangle')
    this.swish(1200, 5200, 1800, 0.35 + level * 0.06, 0.3 + level * 0.1)
    if (level > 2) this.thud(300, 0.3, 0.25 + level * 0.12)
    if (level > 4) for (const n of [0, 4, 7]) this.tone(1046 * 2 ** (n / 12), 0.36, 0.9, 0.05, 'sine')
  }
  /** 漂亮落地：雪板順順咬住，往前滑開。 */
  glideOut(push: number) { this.swish(900, 3000, 1300, 0.5, 0.3 + push * 0.18) }
  /** 重重落地。 */
  slam(heavy: number) {
    this.thud(420, 0.34, 0.9 + heavy * 0.7)
    this.tone(92, 0, 0.26, 0.22 * heavy, 'sine', 45)
  }
  /** 板子壓進鬆雪的「噗」。 */
  poof(strength: number) { this.thud(820, 0.32, 1.4 * strength) }

  private tone(frequency: number, at: number, length: number, volume: number, type: OscillatorType = 'triangle', slideTo?: number) {
    if (!this.ctx) return
    const t = this.ctx.currentTime + at
    const osc = this.ctx.createOscillator()
    const gain = this.ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(frequency, t)
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + length)
    gain.gain.setValueAtTime(0, t)
    gain.gain.linearRampToValueAtTime(volume, t + 0.008)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length)
    osc.connect(gain).connect(this.master)
    osc.start(t)
    osc.stop(t + length + 0.02)
  }

  private thud(frequency: number, length: number, volume: number, at = 0) {
    if (!this.ctx) return
    const t = this.ctx.currentTime + at
    const source = this.ctx.createBufferSource()
    source.buffer = this.noise
    const filter = this.ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.setValueAtTime(frequency, t)
    filter.frequency.exponentialRampToValueAtTime(80, t + length)
    const gain = this.ctx.createGain()
    gain.gain.setValueAtTime(volume, t)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length)
    source.connect(filter).connect(gain).connect(this.master)
    source.start(t, Math.random())
    source.stop(t + length)
  }

  /** 雪掃過去：音高先往上再往下。一開始就要聽得見，漸強太慢會像按了沒反應 */
  private swish(from: number, peak: number, to: number, length: number, volume: number, at = 0) {
    if (!this.ctx) return
    const t = this.ctx.currentTime + at
    const source = this.ctx.createBufferSource()
    source.buffer = this.noise
    const filter = this.ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.Q.value = 0.8
    filter.frequency.setValueAtTime(from, t)
    filter.frequency.exponentialRampToValueAtTime(peak, t + length * 0.4)
    filter.frequency.exponentialRampToValueAtTime(to, t + length)
    const gain = this.ctx.createGain()
    gain.gain.setValueAtTime(volume * 0.1, t)
    gain.gain.exponentialRampToValueAtTime(volume, t + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length)
    source.connect(filter).connect(gain).connect(this.master)
    source.start(t, Math.random())
    source.stop(t + length)
  }

  /** 換到另一個畫面：雪掃過去，再加上那個地方自己的聲音。 */
  visit(to: Place) {
    if (to === 'menu') this.swish(1900, 1300, 380, 0.5, 1.1)
    else this.swish(800, 2300, 620, 0.5, 1.1)
    this.thud(520, 0.2, 0.35, 0.16)
    if (to === 'closet') {
      // 衣架輕輕碰在一起
      ;[2093, 2637, 2349, 2794].forEach((f, i) => this.tone(f, 0.05 + i * 0.065, 0.16, 0.045))
    } else if (to === 'profile') {
      // 蓋章
      this.stamp()
    } else if (to === 'road') {
      // 遠遠的雪崩
      this.thud(240, 1.3, 1.5, 0.02)
      this.tone(74, 0.04, 1, 0.22, 'sine', 40)
    } else if (to === 'boards') [660, 660].forEach((f, i) => this.tone(f, 0.04 + i * 0.14, 0.12, 0.1))
    else if (to === 'menu') [784, 1047].forEach((f, i) => this.tone(f, 0.04 + i * 0.1, 0.5, 0.075, 'sine'))
  }

  /** 蓋章 */
  stamp() {
    this.thud(1300, 0.12, 0.75, 0.1)
    this.tone(170, 0.1, 0.16, 0.34, 'sine', 70)
  }

  /** 面板滑上來、滑下去 */
  sheet(open: boolean) {
    if (open) this.swish(700, 1700, 1500, 0.24, 0.42)
    else this.swish(1500, 900, 500, 0.2, 0.34)
  }

  /** 出發時用力推兩下 */
  push() {
    ;[0, 0.26].forEach((at, i) => this.swish(1500, 4200, 1800, 0.24, 0.6 + i * 0.25, at))
    this.tone(523, 0, 0.18, 0.08, 'sine', 784)
  }

  coin() {
    if (!this.ctx) return
    const now = this.ctx.currentTime
    this.coinStreak = now - this.lastCoin < 0.5 ? Math.min(this.coinStreak + 1, 9) : 0
    this.lastCoin = now
    const scale = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21]
    this.tone(880 * 2 ** (scale[this.coinStreak] / 12), 0, 0.16, 0.13)
  }
  deliver(combo: number) {
    const root = 523 * 2 ** (Math.min(combo - 1, 8) / 12)
    ;[1, 1.26, 1.5, 2].forEach((r, i) => this.tone(root * r, i * 0.06, 0.4, 0.17))
  }
  miss() { this.tone(300, 0, 0.3, 0.12, 'sine', 180) }
  jump() { this.tone(260, 0, 0.2, 0.12, 'sine', 560) }
  ramp() { this.tone(300, 0, 0.38, 0.16, 'sine', 950) }
  land(impact: number) {
    if (this.soft === null) this.thud(900, 0.25, 0.3 + impact * 0.4)
    // 鬆雪接住人，悶悶的一聲；壓雪是短而脆的一下
    else if (this.soft > 0.3) this.thud(560, 0.45, 1 + impact * 0.9)
    else {
      this.thud(1000, 0.2, 0.35 + impact * 0.45)
      this.swish(1800, 3600, 1500, 0.14, 0.2 + impact * 0.25)
    }
  }
  /** 滑上箱子或鐵桿：鐵桿比較亮、比較長 */
  grind(kind: 'box' | 'rail') {
    this.thud(kind === 'box' ? 700 : 2400, 0.1, 0.5)
    if (kind === 'rail') [1720, 2580].forEach((f, i) => this.tone(f, i * 0.01, 0.5, 0.035, 'sine', f * 0.97))
    else this.tone(210, 0, 0.16, 0.12, 'sine', 140)
  }
  trick() { [784, 988, 1175].forEach((f, i) => this.tone(f, i * 0.07, 0.3, 0.14)) }
  near() { this.tone(1400, 0, 0.09, 0.06, 'sine') }
  crash() { this.thud(1800, 0.5, 1); this.tone(190, 0, 0.35, 0.2, 'square', 60) }
  /** 撞到人：撞得愈快愈重，噴飛時還有一聲往下掉的口哨；後面兩聲像在說對不起 */
  bump(blow: Blow) {
    const n = blow === 'blast' ? 2 : blow === 'spill' ? 1 : 0, sorry = [0.12, 0.3, 1.1][n]
    this.thud([700, 1100, 1900][n], [0.22, 0.35, 0.6][n], [0.35, 0.7, 1.1][n])
    if (n) this.tone([0, 170, 150][n], 0, 0.3, 0.16, 'square', 60)
    if (n === 2) {
      this.tone(1250, 0.1, 0.62, 0.1, 'sine', 330)
      this.tone(120, 0.72, 0.25, 0.2, 'sine', 55)
    }
    ;[440, 349].forEach((f, i) => this.tone(f, sorry + i * 0.16, 0.2, 0.12, 'sine'))
  }
  /** 拿到徽章：別上去的一聲，接著往上亮起來 */
  medal() { this.thud(1700, 0.06, 0.4); [784, 988, 1175, 1568].forEach((f, i) => this.tone(f, 0.06 + i * 0.075, i === 3 ? 0.6 : 0.2, 0.12)) }
  polite() { [988, 1319].forEach((f, i) => this.tone(f, i * 0.07, 0.16, 0.07, 'sine')) }
  /** 饅頭道：跟上節奏時愈連愈高，被彈起來是悶悶的一聲 */
  mogul(streak: number) { this.thud(700, 0.12, 0.2); this.tone(523 * 2 ** ([0, 2, 4, 7, 9][(streak - 1) % 5] / 12 + (streak > 5 ? 1 : 0)), 0, 0.12, 0.05, 'sine') }
  jolt() { this.thud(500, 0.22, 0.5) }
  /** 貼著樹滑過：風從旁邊掃過去。side 是樹在哪一邊，戴耳機聽得出來 */
  whoosh(side: number, strength: number) {
    if (!this.ctx) return
    const { ctx } = this, t = ctx.currentTime, length = 0.42
    const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain()
    source.buffer = this.noise
    filter.type = 'bandpass'
    filter.Q.value = 1.1
    filter.frequency.setValueAtTime(500, t)
    filter.frequency.linearRampToValueAtTime(1500, t + 0.12)
    filter.frequency.exponentialRampToValueAtTime(320, t + length)
    gain.gain.setValueAtTime(0.0001, t)
    gain.gain.exponentialRampToValueAtTime(0.75 * strength, t + 0.11)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length)
    source.connect(filter).connect(gain)
    // 舊的瀏覽器沒有左右聲道的工具，就從中間出來
    if (ctx.createStereoPanner) {
      const pan = ctx.createStereoPanner()
      pan.pan.value = side * 0.75
      gain.connect(pan).connect(this.master)
    } else gain.connect(this.master)
    source.start(t, Math.random())
    source.stop(t + length)
  }
  /** 連續穿過縫：愈連愈高；正好在中間就多一個更高的音 */
  weave(streak: number, neat: boolean) {
    const f = 587 * 2 ** ([0, 2, 4, 7, 9][(streak - 1) % 5] / 12 + (streak > 5 ? 1 : 0))
    this.tone(f, 0, 0.18, 0.06, 'sine')
    if (neat) this.tone(f * 1.5, 0.07, 0.22, 0.05, 'sine')
  }
  /** 遇到動物：輕快的三個高音 */
  critter() { [1319, 1568, 2093].forEach((f, i) => this.tone(f, i * 0.06, 0.1, 0.05, 'sine')) }
  boost() { this.thud(3500, 0.45, 0.35); this.tone(220, 0, 0.4, 0.1, 'sawtooth', 660) }
  caught() { this.thud(500, 2.2, 1.6) }
  /** 過旗門；蹭到旗子會啪一聲 */
  gate() { this.tone(1175, 0, 0.12, 0.09, 'sine') }
  brush() { this.thud(3200, 0.13, 0.5) }
  tick() { this.tone(520, 0, 0.18, 0.2) }
  go() { this.tone(1040, 0, 0.5, 0.22) }
  /** 上車、到站的鈴聲 */
  board() { [659, 523].forEach((f, i) => this.tone(f, i * 0.22, 0.7, 0.16, 'sine')) }
  arrive() { [523, 659, 784].forEach((f, i) => this.tone(f, i * 0.16, 0.6, 0.16, 'sine')) }
  /** 飯店大門的鈴聲、大廳裡的腳步和壁爐 */
  door() { [1047, 1319].forEach((f, i) => this.tone(f, i * 0.14, 0.6, 0.09, 'sine')) }
  step() { this.thud(420, 0.09, 0.14) }
  /** 坐下或躺下時布料的聲音、睡著時的搖籃曲、下水、水滴，以及小鳥叫 */
  /** 撞到樹：悶悶的一聲，接著樹上的雪落下來 */
  trunk(hard: boolean) { this.thud(hard ? 900 : 650, hard ? 0.3 : 0.16, hard ? 0.7 : 0.4); this.thud(2100, 0.35, 0.2, 0.08) }
  rustle() { this.thud(1500, 0.16, 0.16) }
  lullaby() { [659, 587, 523, 587, 523, 440, 392].forEach((f, i) => this.tone(f, i * 0.42, 1.1, 0.07, 'sine')) }
  splash() { this.thud(2600, 0.55, 0.34); this.tone(320, 0.05, 0.3, 0.05, 'sine', 150) }
  drip() { this.tone(900 + Math.random() * 700, 0, 0.07, 0.012 + Math.random() * 0.02, 'sine', 1700 + Math.random() * 500) }
  chirp() { const f = 2900 + Math.random() * 700; for (let i = 0; i < 3; i++) this.tone(f, i * 0.09, 0.06, 0.018, 'sine', f * 1.22) }
  crackle() { this.thud(2400 + Math.random() * 2600, 0.05, 0.03 + Math.random() * 0.07) }
  win() { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => this.tone(f, i * 0.13, i === 5 ? 0.9 : 0.3, 0.2)) }
  /** 對戰時超車：超過別人往上揚，被超過往下掉。 */
  overtake(mine: boolean) { (mine ? [659, 880, 1319] : [659, 523, 392]).forEach((f, i) => this.tone(f, i * 0.09, 0.22, 0.13)) }
  /** 對戰比完：輸的人摔進雪裡，接著拍手 */
  podium() {
    this.thud(420, 0.45, 0.8)
    for (let i = 0; i < 26; i++) this.thud(2100 + Math.random() * 1500, 0.05, 0.05 + Math.random() * 0.09, 0.3 + i * 0.055 + Math.random() * 0.05)
  }
  buy() { [659, 784, 1047].forEach((f, i) => this.tone(f, i * 0.08, 0.35, 0.15)) }
}
