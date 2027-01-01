import type { Resort } from '../game/resort'
import { GATE_WIDTH, layTrack, type RaceEvent, type Track } from '../game/gates'

/** 賽道的小地圖：起點在上、終點在下，左右的彎畫得比較誇張，才看得出旗門有多密。 */
export interface CourseLine { line: string; red: string; blue: string }

export const WIDE = 60, TALL = 92
const EDGE = 5
/** 每個彎往旁邊畫多寬，旗子的點有多大 */
const SWING = 7
const DOT = 1.5
/** 整條賽道左右彎曲的部分放大幾倍 */
const BEND = 1.5
/** 沒有寫長度的賽道大約多長；寫得更長的，滑道通常也只有這麼長（公尺） */
const USUAL = 740

/** points 是每一門中線的位置（aside 往右，down 往下，單位一樣）和旗門在哪一邊。 */
function draw(points: { aside: number; down: number; side: number }[], length: number): CourseLine {
  const scale = (TALL - EDGE * 2) / length, across = points.map((p) => p.aside * scale * BEND)
  const middle = (Math.min(...across) + Math.max(...across)) / 2, room = WIDE / 2 - SWING - DOT
  const squeeze = Math.min(1, room / Math.max(1, Math.max(...across) - middle))
  const at = points.map(({ down, side }, i) => ({ x: WIDE / 2 + (across[i] - middle) * squeeze + side * SWING, y: EDGE + down * scale }))
  const f = (n: number) => n.toFixed(1), first = at[0], last = at.at(-1)!
  let line = `M${f(first.x - points[0].side * SWING)} ${EDGE - 2}`
  at.forEach((p, i) => {
    const next = at[i + 1]
    line += next ? `Q${f(p.x)} ${f(p.y)} ${f((p.x + next.x) / 2)} ${f((p.y + next.y) / 2)}` : `Q${f(p.x)} ${f(p.y)} ${f(last.x - points[i].side * SWING)} ${TALL - EDGE + 2}`
  })
  const dots = (odd: number) => at.filter((_, i) => i % 2 === odd).map(({ x, y }) => `M${f(x - DOT)} ${f(y)}a${DOT} ${DOT} 0 1 0 ${DOT * 2} 0a${DOT} ${DOT} 0 1 0 ${-DOT * 2} 0`).join('')
  return { line, red: dots(0), blue: dots(1) }
}

/** 照真正的旗門位置畫。 */
export function traceTrack({ gates, start, finish }: Track): CourseLine {
  const dx = finish.x - start.x, dz = finish.z - start.z, far = Math.hypot(dx, dz), ux = dx / far, uz = dz / far
  const points = gates.map(({ x, z, heading, side, offset }) => {
    // 從旗門退回滑道的中線
    const back = side * (offset + GATE_WIDTH / 2), px = x - Math.cos(heading) * back - start.x, pz = z - Math.sin(heading) * back - start.z
    // 往山下看，畫面的右邊是滑的人的左邊，地圖要從上面看，所以不翻面
    return { aside: px * uz - pz * ux, down: px * ux + pz * uz, side: -side }
  })
  return draw(points, far)
}

/** 還沒去過的雪場不知道滑道怎麼彎，先照旗門的間隔畫成直的。 */
export function sketch({ gap, span: wanted = USUAL }: Pick<RaceEvent, 'gap' | 'span'>): CourseLine {
  const span = Math.min(wanted, USUAL), n = Math.max(2, Math.floor((span - 46) / gap) + 1)
  return draw(Array.from({ length: n }, (_, i) => ({ aside: 0, down: 24 + i * ((span - 46) / n), side: i % 2 ? 1 : -1 })), span)
}

/** 去過的賽道畫真正的樣子，換到別條時還留著 */
const TRACED = new Map<string, CourseLine>()
/** 賽道的小地圖；沒有那座雪場的資料時先畫成直的。 */
export function lineOf({ track, place }: { track: Track | null; place: Resort | null }, event: RaceEvent) {
  const here = track?.event.id === event.id ? track : place?.id === event.resort && !TRACED.has(event.id) ? layTrack(place, event) : null
  if (here && !TRACED.has(event.id)) TRACED.set(event.id, traceTrack(here))
  return TRACED.get(event.id) ?? sketch(event)
}
