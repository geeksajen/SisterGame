import type * as THREE from 'three'
import type { Resort } from './resort'
import { ResortMode } from './resort-mode'
import { fetchResort, type ResortId } from './resorts'
import type { Stage } from './rider'
import { creep } from '../climbing'

/** 最多留著幾座蓋好的雪場；換回去時不用重蓋，再多會占太多顯示卡記憶體 */
const KEEP = 2
/** 下載好資料算這麼多，蓋好整座山算這麼多，剩下的是等顯示卡準備。下載和等顯示卡看不到做到哪裡，照大約要幾秒慢慢往前 */
const FETCHED = 0.12
const BUILT = 0.88
const FETCH_TIME = 2
const WARM_TIME = 2

interface Job {
  id: ResortId
  /** 資料下載好以後才有 */
  steps: Generator<number, ResortMode> | null
  progress: number
  /** 這個階段什麼時候開始的 */
  since: number
  /** 開始蓋以後才有，中途不蓋了要清掉 */
  resort: ResortMode | null
  state: 'fetching' | 'building' | 'warming' | 'ready' | 'failed'
}

/**
 * 準備雪場：先下載資料，再把山蓋起來。一座山要蓋一兩秒，所以拆成小段，每一幀只做一點，畫面才不會停住。
 * 最近去過的留著不丟。
 */
export class ResortShelf {
  private readonly stage: Stage
  private readonly renderer: THREE.WebGLRenderer
  /** 暫時收起山路再做一件事 */
  private readonly withoutRoad: (act: () => void) => void
  /** 最近用過的在前面 */
  private kept: ResortMode[] = []
  private job: Job | null = null

  constructor(stage: Stage, renderer: THREE.WebGLRenderer, withoutRoad: (act: () => void) => void) {
    this.stage = stage
    this.renderer = renderer
    this.withoutRoad = withoutRoad
  }

  /** 要準備的那座雪場下載不到資料。 */
  get failed() { return this.job?.state === 'failed' }

  /** 已經準備好的雪場，還沒好就是 null。 */
  take(id: ResortId) {
    const found = this.kept.find((r) => r.resort.id === id)
    if (!found) return null
    this.kept = [found, ...this.kept.filter((r) => r !== found)]
    return found
  }

  /** 花大約 budget 毫秒準備這座雪場，回傳做到哪裡（0 到 1，1 是好了）。改準備別座時，做到一半的會丟掉。 */
  work(id: ResortId, budget: number) {
    if (this.kept.some((r) => r.resort.id === id)) return 1
    if (this.job?.id !== id) {
      this.job?.resort?.dispose()
      this.job = this.begin(id)
    }
    const { job } = this
    for (const until = performance.now() + budget; job.state === 'building' && performance.now() < until;) {
      const step = job.steps!.next()
      if (step.done) this.warm(job, step.value)
      else job.progress = FETCHED + step.value * (BUILT - FETCHED)
    }
    const waited = (performance.now() - job.since) / 1000
    if (job.state === 'fetching') job.progress = creep(waited, FETCH_TIME) * FETCHED
    else if (job.state === 'warming') job.progress = BUILT + creep(waited, WARM_TIME) * (0.99 - BUILT)
    if (job.state !== 'ready') return job.progress
    this.job = null
    this.kept.unshift(job.resort!)
    this.kept.splice(KEEP).forEach((r) => r.dispose())
    return 1
  }

  private begin(id: ResortId) {
    const job: Job = { id, steps: null, progress: 0, since: performance.now(), resort: null, state: 'fetching' }
    fetchResort(id).then((place) => {
      job.steps = this.build(job, place)
      job.state = 'building'
    }, (error) => {
      console.error(error)
      job.state = 'failed'
    })
    return job
  }

  private *build(job: Job, place: Resort): Generator<number, ResortMode> {
    const resort = job.resort = new ResortMode(this.stage, place)
    yield* resort.grow()
    return resort
  }

  /** 讓顯示卡先在背後編譯好，第一次畫的時候才不用等。 */
  private warm(job: Job, resort: ResortMode) {
    job.state = 'warming'
    job.since = performance.now()
    const ready = () => { job.state = 'ready' }
    // 編譯失敗也照樣進場，畫的時候會再試一次
    // 著色器會依場景裡有幾盞燈而不同；山路小屋的燈還亮著就會編錯，進場時要全部重編
    this.withoutRoad(() => void resort.compile(this.renderer, this.stage.scene).then(ready, ready))
  }
}
