// 把真實滑雪場的公開資料轉成遊戲用的檔案。
// 用法：npm run resort -- naeba
import { writeFile } from 'node:fs/promises'
import { loadHeights, loadLandCover, loadOsm, TREE_COVER } from './resort-sources.mjs'

const CELL = 8
const TILE = 320
const FAR_CELL = 160
const WIDTH = 13
const SMOOTH = 35
/** 終點線往山上退多少，才有空間減速 */
const RUNOUT = 45

const id = process.argv[2]
if (!/^[a-z0-9-]+$/.test(id ?? '')) throw new Error('請指定滑雪場，例如：npm run resort -- naeba')
const { default: config } = await import(`./resorts/${id}.mjs`)

// ---- 座標：x 向東、z 向南，原點在範圍中心，單位公尺 ----
const KY = 111320, KX = KY * Math.cos((config.center.lat * Math.PI) / 180)
const toLatLon = (x, z) => [config.center.lat - z / KY, config.center.lon + x / KX]
const toLocal = (p) => [(p.lon - config.center.lon) * KX, (config.center.lat - p.lat) * KY]
const boundsOf = (hx, hz) => {
  const [north, west] = toLatLon(-hx, -hz), [south, east] = toLatLon(hx, hz)
  return { south, west, north, east }
}
const halfX = (config.tiles.x * TILE) / 2, halfZ = (config.tiles.z * TILE) / 2
const farX = halfX + config.surround, farZ = halfZ + config.surround
const near = boundsOf(halfX + 20, halfZ + 20)
const far = boundsOf(farX + 200, farZ + 200)

const [osm, height, farHeight, cover] = await Promise.all([
  loadOsm(id, near),
  loadHeights(near, [{ id: 'dem5a', zoom: 15 }, { id: 'dem', zoom: 14 }]),
  loadHeights(far, [{ id: 'dem', zoom: 12 }]),
  loadLandCover(id, far),
])
const heightAt = (x, z) => height(...toLatLon(x, z))
const inside = ([x, z]) => Math.abs(x) < halfX && Math.abs(z) < halfZ

// ---- 路線 ----
const length = (path) => path.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - path[i][0], p[1] - path[i][1]), 0)
/** 依固定間隔重新取點，頭尾保留。 */
function resample(path, step) {
  const total = length(path), count = Math.max(1, Math.round(total / step))
  const out = [path[0]]
  let i = 1, before = 0
  for (let n = 1; n < count; n++) {
    const want = (total * n) / count
    let seg = Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1])
    while (before + seg < want && i < path.length - 1) {
      before += seg
      i++
      seg = Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1])
    }
    const t = seg ? (want - before) / seg : 0
    out.push([0, 1].map((k) => path[i - 1][k] + (path[i][k] - path[i - 1][k]) * t))
  }
  return [...out, path.at(-1)]
}
/** 移動平均把手繪的折線拉順；越靠近頭尾範圍越小，端點不會移動。 */
function smooth(path, reach) {
  const fine = resample(path, 5), k = Math.round(reach / 5)
  return fine.map((_, i) => {
    const r = Math.min(k, i, fine.length - 1 - i)
    const around = fine.slice(i - r, i + r + 1)
    return [0, 1].map((c) => around.reduce((sum, p) => sum + p[c], 0) / around.length)
  })
}

const missing = new Set()
const lookup = (table, name) => {
  if (name && !table[name]) missing.add(name)
  return table[name] ?? {}
}
const pistes = osm.filter((w) => w.tags['piste:type'] && w.geometry.length > 1)
const drawn = pistes.map((w) => {
  const ja = w.tags.name ?? ''
  const own = lookup(config.runs, ja)
  let path = w.geometry.map(toLocal)
  if (heightAt(...path[0]) < heightAt(...path.at(-1))) path.reverse()
  path = resample(smooth(path, own.smooth ?? SMOOTH), 10)
  return { name: own.name ?? '', ja, level: w.tags['piste:difficulty'] ?? 'easy', width: own.width ?? (ja ? WIDTH : 9), path }
}).filter((r) => r.path.every(inside) && length(r.path) > (r.name ? 60 : 100))

/** 滑到盡頭後，附近還有別條滑道可以接，或已經到山腳。 */
const goesOn = (run, all) => {
  const end = run.path.at(-1)
  return heightAt(...end) < config.foot
    || all.some((r) => r !== run && r.path.slice(0, -4).some((p) => Math.hypot(p[0] - end[0], p[1] - end[1]) < 45))
}
// 沒有名稱又通不到山下的，多半是回纜車站的小路
const runs = drawn.filter((r) => r.name || goesOn(r, drawn))
// 有名稱的滑道如果盡頭是死路，從半路補一條連接道到最近、而且不用爬坡的滑道
for (const run of [...runs]) {
  if (goesOn(run, runs)) continue
  let best = { gap: 130 }
  run.path.slice(Math.floor(run.path.length * 0.3)).forEach((from) => {
    for (const r of runs) {
      if (r === run) continue
      for (const to of r.path.slice(0, -6)) {
        const gap = Math.hypot(from[0] - to[0], from[1] - to[1])
        if (gap < best.gap && heightAt(...to) < heightAt(...from) + 1) best = { gap, from, to, r }
      }
    }
  })
  if (!best.r) throw new Error(`${run.name} 的盡頭是死路，附近也沒有滑道可以接`)
  runs.push({ name: '', ja: '', level: best.r.level, width: 10, path: resample([best.from, best.to], 10) })
  console.log(`補上連接道：${run.name} → ${best.r.name || '無名'}，${Math.round(best.gap)} 公尺`)
}

// ---- 纜車 ----
const lifts = osm.filter((w) => /^(gondola|chair_lift)$/.test(w.tags.aerialway)).map((w) => {
  const own = lookup(config.lifts, w.tags.name)
  let path = w.geometry.map(toLocal)
  // 起點在山下、終點在山上；開到範圍外的只留下範圍內的一段
  const whole = path.every(inside)
  if (whole && heightAt(...path[0]) > heightAt(...path.at(-1))) path.reverse()
  path = resample(path, 20).filter(inside)
  return { name: own.name ?? w.tags.name ?? '', ja: w.tags.name ?? '', kind: w.tags.aerialway === 'gondola' ? 'gondola' : 'chair', whole, path: resample(path, 1e6) }
}).filter((l) => l.path.length > 1 && length(l.path) > 100)

// 地圖上沒有滑道接到的纜車站，從最近的滑道補一條聯絡道
for (const link of config.links ?? []) {
  const lift = lifts.find((l) => l.ja === link.lift), from = runs.find((r) => r.ja === link.from)
  if (!lift || !from) throw new Error(`找不到聯絡道的兩端：${link.name}`)
  const to = lift.path[0]
  const start = from.path.slice(1, -1).reduce((a, b) => (Math.hypot(a[0] - to[0], a[1] - to[1]) < Math.hypot(b[0] - to[0], b[1] - to[1]) ? a : b))
  runs.push({ name: link.name, ja: '', level: link.level, width: 10, path: resample([start, to], 10) })
}

// ---- 高度：滑道範圍內抹平小起伏，像壓雪車整理過 ----
const cols = (halfX * 2) / CELL + 1, rows = (halfZ * 2) / CELL + 1
const raw = new Float64Array(cols * rows)
for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) raw[j * cols + i] = heightAt(i * CELL - halfX, j * CELL - halfZ)
if (raw.some((v) => !Number.isFinite(v))) throw new Error('範圍內有缺少的高度資料')
const groomed = new Float64Array(raw.length)
for (let j = 0; j < rows; j++) {
  for (let i = 0; i < cols; i++) {
    const x = i * CELL - halfX, z = j * CELL - halfZ
    let gap = Infinity
    for (const r of runs) for (const p of r.path) gap = Math.min(gap, Math.hypot(p[0] - x, p[1] - z) - r.width)
    const weight = 0.85 * Math.min(1, Math.max(0, 1 - gap / 16))
    let sum = 0, total = 0
    if (weight > 0) {
      for (let b = -3; b <= 3; b++) {
        for (let a = -3; a <= 3; a++) {
          const ii = i + a, jj = j + b
          if (ii < 0 || jj < 0 || ii >= cols || jj >= rows) continue
          const g = Math.exp(-(a * a + b * b) / 4.5)
          sum += raw[jj * cols + ii] * g
          total += g
        }
      }
    }
    groomed[j * cols + i] = weight > 0 ? raw[j * cols + i] * (1 - weight) + (sum / total) * weight : raw[j * cols + i]
  }
}

const isTree = (x, z) => cover(...toLatLon(x, z)) === TREE_COVER
const bits = (count, test) => {
  const out = Buffer.alloc(Math.ceil(count / 8))
  for (let i = 0; i < count; i++) if (test(i)) out[i >> 3] |= 1 << (i & 7)
  return out.toString('base64')
}
/** 以公寸為單位的 16 位元整數。 */
const packed = (values, base) => {
  const out = Buffer.alloc(values.length * 2)
  values.forEach((v, i) => out.writeUInt16LE(Math.round((v - base) * 10), i * 2))
  return out.toString('base64')
}

const farCols = (farX * 2) / FAR_CELL + 1, farRows = (farZ * 2) / FAR_CELL + 1
const farValues = new Float64Array(farCols * farRows)
const farAt = (i) => [(i % farCols) * FAR_CELL - farX, Math.floor(i / farCols) * FAR_CELL - farZ]
farValues.forEach((_, i) => {
  const [x, z] = farAt(i)
  // 交界處和近處用同一份高度，接縫才會密合
  const c = Math.round((x + halfX) / CELL), r = Math.round((z + halfZ) / CELL)
  farValues[i] = c >= 0 && r >= 0 && c < cols && r < rows ? groomed[r * cols + c] : farHeight(...toLatLon(x, z))
})
if (farValues.some((v) => !Number.isFinite(v))) throw new Error('遠景有缺少的高度資料')
const lowest = (values) => values.reduce((a, b) => Math.min(a, b), Infinity)
const base = Math.floor(Math.min(lowest(groomed), lowest(farValues)))

// ---- 起點 ----
const nearest = (x, z) => {
  let best = { gap: Infinity, run: 0, index: 0 }
  runs.forEach((r, run) => r.path.forEach((p, index) => {
    const gap = Math.hypot(p[0] - x, p[1] - z)
    if (gap < best.gap && index < r.path.length - 6) best = { gap, run, index }
  }))
  return best
}
const starts = []
for (const lift of lifts) {
  if (!lift.whole) continue
  const [x, z] = lift.path.at(-1)
  const { gap, run, index } = nearest(x, z)
  if (gap > 60 || starts.some((s) => Math.hypot(s.x - x, s.z - z) < 60)) continue
  const [px, pz] = runs[run].path[index]
  const choices = runs.flatMap((r, i) => (r.name && r.path.slice(0, 5).some((p) => Math.hypot(p[0] - px, p[1] - pz) < 45) ? [i] : []))
  if (!choices.includes(run)) choices.unshift(run)
  starts.push({ id: `${config.id}-${lift.ja}`, name: lift.name, ja: lift.ja, x, z, run, index, choices, height: Math.round(heightAt(px, pz)) })
}
starts.sort((a, b) => b.height - a.height)

// ---- 終點線：把山腳的滑道終點往山上退一點，由北到南連起來 ----
const finish = runs.filter((r) => heightAt(...r.path.at(-1)) < config.foot).map((r) => r.path.at(-1 - Math.round(RUNOUT / 10)))
  .sort((a, b) => a[1] - b[1])
  .reduce((line, p) => {
    // 太靠近的合併，取比較靠山上（較高）的那個
    const last = line.at(-1)
    if (!last || p[1] - last[1] > 25) return [...line, p]
    return heightAt(...p) > heightAt(...last) ? [...line.slice(0, -1), p] : line
  }, [])

const area = (path) => Math.abs(path.reduce((s, p, i) => {
  const q = path[(i + 1) % path.length]
  return s + p[0] * q[1] - q[0] * p[1]
}, 0)) / 2
let blocking = 0
const buildings = osm.filter((w) => w.tags.building).flatMap((w) => {
  const path = w.geometry.slice(0, -1).map(toLocal)
  if (path.length < 3 || !path.every(inside) || area(path) < 30) return []
  // 蓋在滑道正中間的（多半是纜車站）會擋路，遊戲裡另外有站房
  if (runs.some((r) => r.path.some((p) => path.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < r.width)))) {
    blocking++
    return []
  }
  const levels = config.levels[w.tags.name] ?? (Number(w.tags['building:levels']) || (area(path) > 600 ? 3 : 2))
  return [{ height: Math.round(levels * 3.2), path: path.map((p) => p.map((v) => +v.toFixed(1))) }]
})

const whole = (path) => path.map((p) => p.map(Math.round))
const data = {
  id: config.id, name: config.name, base, cell: CELL, cols, rows, heights: packed(groomed, base),
  forest: bits(cols * rows, (i) => isTree((i % cols) * CELL - halfX, Math.floor(i / cols) * CELL - halfZ)),
  far: { cell: FAR_CELL, cols: farCols, rows: farRows, heights: packed(farValues, base), forest: bits(farValues.length, (i) => isTree(...farAt(i))) },
  runs: runs.map((r) => ({ ...r, path: whole(r.path) })),
  lifts: lifts.map(({ name, kind, path }) => ({ name, kind, path: whole(path) })),
  starts: starts.map((s) => ({ ...s, x: Math.round(s.x), z: Math.round(s.z) })),
  finish: whole(finish), buildings,
}
const out = new URL(`../src/game/resorts/${config.id}.json`, import.meta.url)
const text = JSON.stringify(data)
await writeFile(out, text + '\n')

console.log(`${config.name}：${Math.round(text.length / 1024)} KB，範圍 ${halfX * 2} × ${halfZ * 2} 公尺，海拔 ${base} 起`)
console.log(`滑道 ${runs.length}、纜車 ${lifts.length}、建築 ${buildings.length}（略過擋在滑道上的 ${blocking} 棟），終點線 ${JSON.stringify(whole(finish))}`)
for (const s of starts) console.log(`起點 ${s.height} m ${s.name}（${s.ja}）→ ${s.choices.map((i) => runs[i].name || '無名').join('、')}`)
if (missing.size) console.log('還沒有中文名稱：', [...missing].join('、'))
