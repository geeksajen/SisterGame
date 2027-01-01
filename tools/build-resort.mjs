// 把真實滑雪場的公開資料轉成遊戲用的檔案。
// 用法：npm run resort -- naeba
//   --refresh      重新下載原始圖資，換掉專案裡存的那份
//   --keep-map     滑道、纜車、建築沿用現在的雪場檔，只套用設定檔的 trace、width、slopes、名稱和難度，加上新描的聯絡道，並重算地形；連不上 OpenStreetMap 時用
//   --drop-starts  真的要拿掉某個起點時才加；玩家在那裡的紀錄和挑戰會失效
import { readFile, writeFile } from 'node:fs/promises'
import { openSource, TREE_COVER } from './resort-sources.mjs'

const CELL = 8
const TILE = 320
const FAR_CELL = 160
const WIDTH = 13
const SMOOTH = 35
/** 終點線往山上退多少，才有空間減速 */
const RUNOUT = 45
/** 終點線兩端再延長多少，從邊緣滑下來也碰得到 */
const FINISH_ENDS = 60

const id = process.argv[2]
if (!/^[a-z0-9-]+$/.test(id ?? '')) throw new Error('請指定滑雪場，例如：npm run resort -- naeba')
const flags = process.argv.slice(3), unknown = flags.find((f) => !['--refresh', '--keep-map', '--drop-starts'].includes(f))
if (unknown) throw new Error(`不認得的選項：${unknown}`)
const { default: config } = await import(`./resorts/${id}.mjs`)
const keepMap = flags.includes('--keep-map')
const out = new URL(`../src/game/resorts/${config.id}.json`, import.meta.url)
/** 現在的雪場檔 */
const before = await readFile(out, 'utf8').then(JSON.parse, (e) => {
  if (e.code === 'ENOENT' && !keepMap) return { starts: [] }
  throw e
})
const { loadHeights, loadLandCover, loadOsm, keep } = openSource(id, flags.includes('--refresh'))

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
  keepMap ? [] : loadOsm(near, config.osmDate, config.overture),
  loadHeights(near, [{ id: 'dem5a', zoom: 15 }, { id: 'dem', zoom: 14 }]),
  loadHeights(far, [{ id: 'dem', zoom: 12 }]),
  loadLandCover(far),
])
if (!keepMap) await keep()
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

/** 用設定檔的 trace 換掉路線的一段，分成上面、重描的一段、下面；ends 代表重描到底，下面原本的路線不要了。 */
function retrace(path, trace, ends) {
  const line = trace.map(([lat, lon]) => toLocal({ lat, lon }))
  const nearest = (to) => path.reduce((best, p, i) => (Math.hypot(p[0] - to[0], p[1] - to[1]) < Math.hypot(path[best][0] - to[0], path[best][1] - to[1]) ? i : best), 0)
  const from = nearest(line[0]), to = nearest(line.at(-1))
  if (from >= to) throw new Error('trace 要從山上往山下描')
  return { above: path.slice(0, from), line, below: ends ? [] : path.slice(to + 1) }
}
/** 點 p 離線段 a–b 多遠。 */
function toSegment(p, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1], size = dx * dx + dz * dz
  const t = size ? Math.min(1, Math.max(0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / size)) : 0
  return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dz * t)
}
/** 路線先拉順，再換上重描的一段；只處理那一段和它的接縫，其他地方不動。 */
function retraced(path, own) {
  if (!own.trace) return path
  const { above, line, below } = retrace(path, own.trace, own.ends)
  return [...above.slice(0, -4), ...resample(smooth([...above.slice(-4), ...line, ...below.slice(0, 4)], own.smooth ?? SMOOTH), own.step ?? 10), ...below.slice(4)]
}
/** trace 指定了半寬的地方改用那個寬度，離開那一段以後在 TAPER 公尺內收回原本的寬度。沒有指定就是 undefined。 */
const TAPER = 60
function widthsOf(path, trace, width) {
  const wide = (trace ?? []).filter((p) => p[2]).map(([lat, lon, half]) => [...toLocal({ lat, lon }), half])
  if (!wide.length) return undefined
  return path.map(([x, z]) => {
    let best = { gap: Infinity }
    wide.slice(1).forEach((b, i) => {
      const a = wide[i], dx = b[0] - a[0], dz = b[1] - a[1]
      const t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)))
      const gap = Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t)
      if (gap < best.gap) best = { gap, half: a[2] + (b[2] - a[2]) * t }
    })
    return +(width + (best.half - width) * Math.max(0, 1 - best.gap / TAPER)).toFixed(1)
  })
}

const missing = new Set()
const lookup = (table, name) => {
  if (name && !table[name]) missing.add(name)
  return table[name] ?? {}
}
/** 地圖上的難度分得比較細，遊戲只有三級 */
const LEVELS = { novice: 'easy', easy: 'easy', intermediate: 'intermediate', advanced: 'advanced', expert: 'advanced', freeride: 'advanced' }
/** 同名的滑道在地圖上常常切成好幾段，頭尾相接的接成一條；後面有好幾段可以接時不接。 */
function join(parts) {
  const list = [...parts]
  for (let i = 0; i < list.length;) {
    const a = list[i], end = a.path.at(-1)
    const next = list.filter((b) => b !== a && a.name && b.name === a.name && b.level === a.level && Math.hypot(b.path[0][0] - end[0], b.path[0][1] - end[1]) < 3)
    if (next.length !== 1) i++
    else {
      a.path = [...a.path, ...next[0].path.slice(1)]
      list.splice(list.indexOf(next[0]), 1)
      i = 0
    }
  }
  return list
}
/** 設定檔描了整條路線的聯絡道。 */
const drawnLink = (link) => {
  const path = resample(smooth(link.trace.map(([lat, lon]) => toLocal({ lat, lon })), link.smooth ?? 15), 10)
  return { name: link.name, ja: link.ja ?? '', tag: '', level: link.level, width: 10, widths: widthsOf(path, link.trace, 10), path }
}
const pistes = osm.filter((w) => w.tags['piste:type'] && w.geometry.length > 1)
/** 雪場檔裡的滑道在設定檔的哪一筆：用日文名稱找，改過名的看 was。 */
const settingOf = (r) => (r.ja && Object.values(config.runs).find((own) => own.ja === r.ja || own.was === r.ja)) || {}
/** 沿用路線時，名稱和難度照設定檔的。 */
const relabeled = (r) => {
  const { name = r.name, ja = r.ja, was, level = r.level, stages } = settingOf(r)
  return { ...r, name, ja, was, level, stages }
}
const kept = keepMap ? before.runs.map((r) => {
  const link = config.links?.find((l) => l.trace && l.name === r.name && (l.ja ?? '') === r.ja)
  if (link) return drawnLink(link)
  const own = config.runs[r.ja] ?? {}, width = own.width ?? r.width
  const path = retraced(r.path, own)
  // 之前就重描過、這次沒改的，不要再拉順一次
  const off = Math.max(...path.map((p) => Math.min(...r.path.map((q, i) => toSegment(p, r.path[Math.max(0, i - 1)], q)))))
  if (off < 1.5) return { ...relabeled(r), tag: r.ja }
  return { ...relabeled(r), tag: r.ja, width, widths: widthsOf(path, own.trace, width), path }
}) : []
// 雪場檔裡還沒有的，接在最後面，起點記的編號才不會跑掉
const added = keepMap ? (config.links ?? []).filter((l) => l.trace && !before.runs.some((r) => r.name === l.name && r.ja === (l.ja ?? ''))).map(drawnLink) : []
const drawn = keepMap ? [...kept, ...added] : join(pistes.map((w) => {
  const tag = w.tags.name ?? ''
  // 同名但不同條的滑道，可以用 OSM 的編號分開設定
  const own = config.runs[`w${w.id}`] ?? lookup(config.runs, tag), ja = own.ja ?? tag
  const path = w.geometry.map(toLocal)
  if (heightAt(...path[0]) < heightAt(...path.at(-1))) path.reverse()
  return { own, tag, name: own.name ?? '', ja, was: own.was, stages: own.stages, level: own.level ?? LEVELS[w.tags['piste:difficulty']] ?? 'easy', width: own.width ?? (ja ? WIDTH : 9), path }
}).filter((r) => !r.own.skip)).map(({ own, ...r }) => ({ ...r, own, path: retraced(resample(smooth([...r.path, ...(own.tail ?? []).map(([lat, lon]) => toLocal({ lat, lon }))], own.trace ? SMOOTH : own.smooth ?? SMOOTH), 10), own) }))
  .map(({ own, ...r }) => ({ ...r, widths: widthsOf(r.path, own.trace, r.width) }))
  .filter((r) => r.path.every(inside) && length(r.path) > (r.name ? 60 : 100))

// ---- 纜車 ----
const lifts = keepMap ? before.lifts.filter((l) => !Object.values(config.lifts).some((own) => own.skip && own.name === l.name)).map((l) => ({ ...l, own: { both: l.both, share: l.share, side: l.side, ...Object.values(config.lifts).filter((own) => own.name === l.name).map(({ seats, hood, pass }) => ({ seats, hood, pass }))[0] } })) : osm.filter((w) => /^(gondola|chair_lift)$/.test(w.tags.aerialway) && !config.lifts[w.tags.name]?.skip).map((w) => {
  const own = lookup(config.lifts, w.tags.name)
  let path = w.geometry.map(toLocal)
  // 起點在山下、終點在山上；開到範圍外的只留下範圍內的一段
  const whole = path.every(inside)
  if (whole && heightAt(...path[0]) > heightAt(...path.at(-1))) path.reverse()
  path = resample(path, 20).filter(inside)
  return { name: own.name ?? w.tags.name ?? '', ja: own.ja ?? w.tags.name ?? '', tag: w.tags.name, own, kind: w.tags.aerialway === 'gondola' ? 'gondola' : 'chair', whole, path: resample(path, 1e6) }
}).filter((l) => l.path.length > 1 && length(l.path) > 100)

/** 滑到底的地方：一座雪場可以有好幾個，各在山的不同側，用經緯度分開。 */
const baseOf = (p) => {
  const [lat, lon] = toLatLon(...p)
  return config.bases.find((b) => heightAt(...p) < b.foot && lat > (b.south ?? -90) && lat < (b.north ?? 90) && lon > (b.west ?? -180) && lon < (b.east ?? 180))
}

/** 滑到盡頭後，附近還有別條滑道可以接，或已經到山腳。 */
const goesOn = (run, all) => {
  const end = run.path.at(-1)
  return !!baseOf(end)
    || all.some((r) => r !== run && r.path.slice(0, -4).some((p) => Math.hypot(p[0] - end[0], p[1] - end[1]) < 45))
}
// 沒有名稱又通不到山下的，多半是回纜車站的小路
const runs = keepMap ? drawn : drawn.filter((r) => r.name || goesOn(r, drawn))
// 有名稱的滑道如果盡頭是死路，從半路補一條連接道到最近、而且不用爬坡的滑道
for (const run of keepMap ? [] : [...runs]) {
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

// 地圖上沒有滑道接到的纜車站，從最近的滑道補一條聯絡道
for (const link of keepMap ? [] : config.links ?? []) {
  if (link.trace) {
    runs.push(drawnLink(link))
    continue
  }
  const lift = lifts.find((l) => l.tag === link.lift)
  // to 是從山上的車站滑到某條滑道的起點或另一座車站；沒有名稱的是出站必經的接駁路，有名稱的只是多一個選擇
  const next = link.to && (runs.find((r) => r.tag === link.to) ?? lifts.find((l) => l.tag === link.to))
  if (lift && next) {
    runs.push({ name: link.name ?? '', ja: '', level: link.level, width: 10, path: resample([lift.path.at(-1), next.path[0]], 10), top: !link.name })
    continue
  }
  const from = runs.find((r) => r.tag === link.from)
  if (!lift || !from) throw new Error(`找不到聯絡道的兩端：${link.name ?? link.lift}`)
  const to = lift.path[0]
  const closest = from.path.slice(1, -1).reduce((a, b) => (Math.hypot(a[0] - to[0], a[1] - to[1]) < Math.hypot(b[0] - to[0], b[1] - to[1]) ? a : b))
  /** 沿著原本的滑道往前（負數是往回）走這麼多公尺；滑道上每 10 公尺一個點。 */
  const along = (metres) => from.path[Math.min(from.path.length - 2, Math.max(1, from.path.indexOf(closest) + Math.round(metres / 10)))]
  // early 是比最近的地方提早幾公尺岔出去，起點高一點才滑得到；rejoin 是經過車站後，在多遠的地方接回原本的滑道
  const start = along(-(link.early ?? 0))
  runs.push({ name: link.name, ja: '', level: link.level, width: 10, path: link.rejoin ? resample(smooth([start, to, along(link.rejoin)], 25), 10) : resample([start, to], 10) })
}

// ---- 大雪坡：整片壓過的雪坡，trees 是中間留著的樹叢，lone 是單獨的樹，flow 是太平的地方放開方向鍵時順著滑的線；地形保留原本的起伏，不另外整平 ----
/** 單獨的樹離纜繩至少這麼遠；空拍圖上長在纜繩正下方的往旁邊挪，椅子才不會從樹裡穿過去。 */
const CABLE_ROOM = 6.5
const besideCables = ([x, z]) => {
  for (const { path } of lifts) for (let i = 1; i < path.length; i++) {
    const [a, b] = [path[i - 1], path[i]]
    if (toSegment([x, z], a, b) >= CABLE_ROOM) continue
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / long, nz = (b[0] - a[0]) / long
    const off = (x - a[0]) * nx + (z - a[1]) * nz, move = (off < 0 ? -CABLE_ROOM : CABLE_ROOM) - off
    x += nx * move
    z += nz * move
  }
  return [Math.round(x), Math.round(z)]
}
const slopes = (config.slopes ?? []).map(({ outline, trees = [], lone = [], flow = [] }) => {
  const ring = (points) => points.map(([lat, lon]) => toLocal({ lat, lon }).map(Math.round))
  return { path: ring(outline), ...(trees.length && { trees: trees.map(ring) }), ...(lone.length && { lone: lone.map(([lat, lon]) => besideCables(toLocal({ lat, lon }))) }), ...(flow.length && { flow: flow.map(ring) }) }
})
// ---- 高度：滑道範圍內抹平小起伏，像壓雪車整理過 ----
const cols = (halfX * 2) / CELL + 1, rows = (halfZ * 2) / CELL + 1
const raw = new Float64Array(cols * rows)
for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) raw[j * cols + i] = heightAt(i * CELL - halfX, j * CELL - halfZ)
if (raw.some((v) => !Number.isFinite(v))) throw new Error('範圍內有缺少的高度資料')
const groomed = new Float64Array(raw.length)
/** 每條滑道整地碰得到的範圍；外面的格子不用量距離 */
const spans = runs.map((r) => {
  const reach = Math.max(r.width, ...(r.widths ?? [])) + 16, [xs, zs] = [0, 1].map((k) => r.path.map((p) => p[k]))
  return { r, x0: Math.min(...xs) - reach, x1: Math.max(...xs) + reach, z0: Math.min(...zs) - reach, z1: Math.max(...zs) + reach }
})
for (let j = 0; j < rows; j++) {
  for (let i = 0; i < cols; i++) {
    const x = i * CELL - halfX, z = j * CELL - halfZ
    let gap = Infinity
    for (const { r, x0, x1, z0, z1 } of spans) if (x >= x0 && x <= x1 && z >= z0 && z <= z1) r.path.forEach((p, n) => { gap = Math.min(gap, Math.hypot(p[0] - x, p[1] - z) - (r.widths?.[n] ?? r.width)) })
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

// ---- 沿著山腰挖平的小路（聯絡道的 bench）：路面左右一樣高，橫著滑才不會被帶下坡。圖資的格子太粗，看不出這種路 ----
/** 離路中間這麼近是平的，再過這麼遠慢慢接回原本的山坡（公尺） */
const BENCH = 9
const BENCH_EASE = 9
for (const { bench, name } of config.links ?? []) {
  if (!bench) continue
  const run = runs.find((r) => r.name === name && !r.tag), line = resample(run.path, 4)
  // 路面的高度拉順，而且一路往下
  const raws = line.map((p) => heightAt(...p)), level = raws.map((_, i) => {
    const r = Math.min(5, i, raws.length - 1 - i), near = raws.slice(i - r, i + r + 1)
    return near.reduce((a, b) => a + b, 0) / near.length
  })
  for (let i = 1; i < level.length; i++) level[i] = Math.min(level[i], level[i - 1] - 0.1)
  for (let n = 0; n < groomed.length; n++) {
    const x = (n % cols) * CELL - halfX, z = Math.floor(n / cols) * CELL - halfZ
    let sum = 0, total = 0, gap = Infinity
    line.forEach((p, i) => {
      const d = Math.hypot(p[0] - x, p[1] - z)
      if (d > BENCH + BENCH_EASE) return
      gap = Math.min(gap, d)
      const w = 1 / (d * d + 4)
      sum += level[i] * w
      total += w
    })
    if (!total) continue
    // 別的滑道維持原樣，舊紀錄才比得下去
    const free = Math.min(...runs.filter((r) => r !== run).flatMap((r) => r.path.map((p, i) => Math.hypot(p[0] - x, p[1] - z) - (r.widths?.[i] ?? r.width))))
    const weight = Math.min(1, Math.max(0, 1 - (gap - BENCH) / BENCH_EASE)) * Math.min(1, Math.max(0, (free - 4) / 10))
    groomed[n] += (sum / total - groomed[n]) * weight
  }
}

// 沿用現在的滑道時，雪場檔裡的路線已經取過整數，重算會差一兩公寸；離重描的地方夠遠的，一律維持原樣
if (keepMap) {
  const old = Buffer.from(before.heights, 'base64')
  const only = (a, b) => a.filter((p) => !b.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 1))
  const moved = runs.flatMap((r, i) => (config.runs[r.tag]?.trace || (!r.tag && r.name) ? [...only(r.path, before.runs[i]?.path ?? []), ...only(before.runs[i]?.path ?? [], r.path)] : []))
  for (let n = 0; n < groomed.length; n++) {
    const x = (n % cols) * CELL - halfX, z = Math.floor(n / cols) * CELL - halfZ
    if (!moved.some((p) => Math.hypot(p[0] - x, p[1] - z) < 60)) groomed[n] = before.base + old.readUInt16LE(n * 2) / 10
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
const nearest = (x, z, only) => {
  let best = { gap: Infinity, run: 0, index: 0 }
  runs.forEach((r, run) => (!only || r.tag === only) && r.path.forEach((p, index) => {
    const gap = Math.hypot(p[0] - x, p[1] - z)
    if (gap < best.gap && index < r.path.length - 6) best = { gap, run, index }
  }))
  return best
}
const starts = []
/** 雙向都能搭的纜椅，兩端都是起點。 */
const tops = keepMap ? [] : lifts.filter((l) => l.whole).flatMap((l) => [
  { ...l, at: l.path.at(-1), key: l.own.key, run: l.own.run },
  ...(l.own.both ? [{ ...l, at: l.path[0], key: l.own.key && `${l.own.key}-down`, name: l.own.down, run: l.own.downRun }] : []),
])
for (const lift of tops) {
  const [x, z] = lift.at
  const { gap, run, index } = nearest(x, z, lift.run)
  // apart 是離旁邊的起點很近，還是要自己一個；share 是和旁邊的共用
  if (gap > 60 || lift.own.share || !lift.own.apart && starts.some((s) => Math.hypot(s.x - x, s.z - z) < 60)) continue
  if (!lift.key) throw new Error(`起點「${lift.name}」的纜車還沒有 key，請在 tools/resorts/${id}.mjs 加上，以後不要再改`)
  const [px, pz] = runs[run].path[index]
  // 從沒有名稱的接駁路出發時，看的是接駁路盡頭有哪些滑道
  const [cx, cz] = runs[run].top ? runs[run].path.at(-1) : [px, pz]
  const choices = runs.flatMap((r, i) => (r.name && r.path.slice(0, 5).some((p) => Math.hypot(p[0] - cx, p[1] - cz) < 45) ? [i] : []))
  if (!choices.includes(run) && !(runs[run].top && choices.length)) choices.unshift(run)
  starts.push({ id: `${config.id}-${lift.key}`, name: lift.name, ja: lift.ja, x, z, run, index, choices, height: Math.round(heightAt(px, pz)) })
}
// 沿用現在的滑道時，起點也沿用；只有路線重描過的，要重新找最近的點
if (keepMap) for (const s of before.starts) {
  if (!config.runs[runs[s.run].tag]?.trace) {
    starts.push(s)
    continue
  }
  const { path } = runs[s.run], gap = ([x, z]) => Math.hypot(x - s.x, z - s.z)
  const index = path.reduce((best, p, i) => (i < path.length - 6 && gap(p) < gap(path[best]) ? i : best), 0)
  starts.push({ ...s, index, height: Math.round(heightAt(...path[index])) })
}
starts.sort((a, b) => b.height - a.height)
const twice = starts.find((s, i) => starts.findIndex((o) => o.id === s.id) !== i)
if (twice) throw new Error(`兩個起點用了同一個 key：${twice.id}`)
// 玩家的紀錄、影子和挑戰碼都用起點 id 對應，所以原本有的不能不見
const lost = before.starts.filter((s) => !starts.some((n) => n.id === s.id)).map((s) => s.id)
if (lost.length && !flags.includes('--drop-starts')) throw new Error(`這些起點不見了，雪場檔沒有更新：${lost.join('、')}`)

// ---- 終點線：把山腳的滑道終點往山上退一點連起來；每個山腳各一條 ----
const finishes = config.bases.map((base) => {
  // 山腳朝東西的由北到南連，朝南北的由西到東連
  const axis = base.across === 'x' ? 0 : 1
  if (base.line) return base.line.map(([lat, lon]) => toLocal({ lat, lon }))
  const line = runs.filter((r) => baseOf(r.path.at(-1)) === base).map((r) => r.path.at(-1 - Math.round(RUNOUT / 10))).sort((a, b) => a[axis] - b[axis]).reduce((line, p) => {
    // 太靠近的合併，取比較靠山上（較高）的那個
    const last = line.at(-1)
    if (!last || p[axis] - last[axis] > 25) return [...line, p]
    return heightAt(...p) > heightAt(...last) ? [...line.slice(0, -1), p] : line
  }, [])
  const beyond = (p, by) => p.map((v, i) => (i === axis ? v + by : v))
  return [beyond(line[0], -FINISH_ENDS), ...line, beyond(line.at(-1), FINISH_ENDS)]
})

// ---- 轉乘：到站後接著坐另一條；back 是第一條反過來坐 ----
const transfers = keepMap ? before.transfers ?? [] : (config.transfers ?? []).map(({ from, back, to }) => {
  const [first, second] = [from, to].map((tag) => lifts.findIndex((l) => l.tag === tag))
  if (first < 0 || second < 0) throw new Error(`找不到轉乘的纜車：${from} → ${to}`)
  return { first, ...(back && { back }), second }
})

const area = (path) => Math.abs(path.reduce((s, p, i) => {
  const q = path[(i + 1) % path.length]
  return s + p[0] * q[1] - q[0] * p[1]
}, 0)) / 2
let blocking = 0
const clear = (path) => !runs.some((r) => r.path.some((p, n) => path.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < (r.widths?.[n] ?? r.width))))
const buildings = keepMap ? before.buildings.filter((b) => clear(b.path)) : osm.filter((w) => w.tags.building).flatMap((w) => {
  const path = w.geometry.slice(0, -1).map(toLocal)
  if (path.length < 3 || !path.every(inside) || area(path) < 30) return []
  // 蓋在滑道正中間的（多半是纜車站）會擋路，遊戲裡另外有站房
  if (!clear(path)) {
    blocking++
    return []
  }
  const levels = config.levels[w.tags.name] ?? (Number(w.tags['building:levels']) || (area(path) > 600 ? 3 : 2))
  return [{ height: Math.round(levels * 3.2), path: path.map((p) => p.map((v) => +v.toFixed(1))) }]
})

/** 飯店的大門：貼在離 near 最近的一面牆上，heading 朝外。 */
function doorOf({ name, near }) {
  const [px, pz] = toLocal({ lat: near[0], lon: near[1] })
  let best = { gap: Infinity }
  for (const { path } of buildings) {
    path.forEach(([ax, az], i) => {
      const [bx, bz] = path[(i + 1) % path.length], dx = bx - ax, dz = bz - az, size = dx * dx + dz * dz
      const t = Math.min(1, Math.max(0, ((px - ax) * dx + (pz - az) * dz) / size))
      const x = ax + dx * t, z = az + dz * t, gap = Math.hypot(px - x, pz - z)
      if (gap < best.gap) best = { gap, x, z, path, normal: [dz / Math.sqrt(size), -dx / Math.sqrt(size)] }
    })
  }
  // 多邊形的繞向決定哪一邊是外面
  const turn = best.path.reduce((s, p, i) => {
    const q = best.path[(i + 1) % best.path.length]
    return s + p[0] * q[1] - q[0] * p[1]
  }, 0)
  const [nx, nz] = best.normal.map((v) => v * Math.sign(turn))
  return { name, x: +best.x.toFixed(1), z: +best.z.toFixed(1), heading: +Math.atan2(nx, -nz).toFixed(3) }
}

const whole = (path) => path.map((p) => p.map(Math.round))
/** 樹林區照設定檔描的路線拉順；沒有整地，所以不影響地形。 */
const groves = (config.groves ?? []).map(({ name, ja, level, path: points, find, relief }) => {
  const path = resample(smooth(points.map(([lat, lon]) => toLocal({ lat, lon })), 20), 8)
  const [x, z] = find ? toLocal({ lat: find.at[0], lon: find.at[1] }) : []
  return { name, ja, level, width: points[0][2], widths: widthsOf(path, points, points[0][2]), path: path.map((p) => p.map((v) => +v.toFixed(1))), ...(find && { find: { name: find.name, x: Math.round(x), z: Math.round(z) } }), ...(relief && { relief }) }
})
/** 鋪雪包的路段：flat 是哪一邊留一條平的，1 是往下看的右邊。 */
const moguls = (config.moguls ?? []).map(({ run, from, to, flat }) => ({ run: runs.findIndex((r) => r.ja === run), from, to, flat: flat === 'right' ? 1 : -1 }))
if (moguls.some((m) => m.run < 0)) throw new Error('設定檔的 moguls 找不到滑道')
/** 沒有壓雪、鋪著鬆雪的路段：flat 是哪一邊留一條壓平的。 */
const powder = (config.powder ?? []).map(({ run, from, to, flat }) => ({ run: runs.findIndex((r) => r.ja === run), from, to, flat: flat === 'right' ? 1 : -1 }))
if (powder.some((p) => p.run < 0)) throw new Error('設定檔的 powder 找不到滑道')
/** PARK：flat 是哪一邊留一條平的；道具寫 [種類, 從幾公尺開始, 在中線右邊幾公尺]，形狀在 src/game/park.ts。 */
const parks = (config.parks ?? []).map(({ run, from, to, flat, props }) => ({ run: runs.findIndex((r) => r.ja === run), from, to, flat: flat === 'right' ? 1 : -1, props }))
if (parks.some((p) => p.run < 0)) throw new Error('設定檔的 parks 找不到滑道')
/** 小橋：over 從上面過，under 從底下的隧道鑽過去；形狀在 src/game/bridge.ts。 */
const bridges = (config.bridges ?? []).map(({ over, under }) => ({ over: runs.findIndex((r) => r.ja === over), under: runs.findIndex((r) => r.ja === under) }))
if (bridges.some((b) => b.over < 0 || b.under < 0)) throw new Error('設定檔的 bridges 找不到滑道')
/** 晚上開燈的雪道，燈桿由 src/game/resort.ts 立。 */
const lights = (config.lights ?? []).map((ja) => runs.findIndex((r) => r.ja === ja))
if (lights.some((i) => i < 0)) throw new Error('設定檔的 lights 找不到滑道')
/** 山腰的小木屋餐廳，大小照空拍圖量。 */
const cafeOf = ({ at: [lat, lon], ...rest }) => {
  const [x, z] = toLocal({ lat, lon }).map(Math.round)
  return { ...rest, x, z }
}
/** 點很密的急彎取到 0.1 公尺，方向才不會跳。 */
const fine = (path) => (length(path) / (path.length - 1) < 9 ? path.map((p) => p.map((v) => +v.toFixed(1))) : whole(path))
const data = {
  id: config.id, name: config.name, base, cell: CELL, cols, rows, heights: packed(groomed, base),
  forest: bits(cols * rows, (i) => isTree((i % cols) * CELL - halfX, Math.floor(i / cols) * CELL - halfZ)),
  far: keepMap ? before.far : { cell: FAR_CELL, cols: farCols, rows: farRows, heights: packed(farValues, base), forest: bits(farValues.length, (i) => isTree(...farAt(i))) },
  runs: runs.map(({ name, ja, was, level, stages, width, widths, path }) => ({ name, ja, ...(was && { was }), level, ...(stages && { stages }), width, ...(widths && { widths }), path: fine(path) })),
  ...(slopes.length && { slopes }),
  ...(groves.length && { groves }),
  ...(moguls.length && { moguls }),
  ...(powder.length && { powder }),
  ...(parks.length && { parks }),
  ...(bridges.length && { bridges }),
  ...(lights.length && { lights }),
  lifts: lifts.map(({ name, kind, own, path }) => ({ name, kind, ...(own.seats && { seats: own.seats }), ...(own.hood && { hood: true }), ...(own.both && { both: true }), ...(own.share && { share: true }), ...(own.side && { side: own.side }), ...(own.pass && { pass: true }), path: whole(path) })),
  ...(transfers.length && { transfers }),
  starts: starts.map((s) => ({ ...s, x: Math.round(s.x), z: Math.round(s.z) })),
  finishes: finishes.map(whole), buildings, ...(config.hotel && { hotel: doorOf(config.hotel) }), ...(config.cafe && { cafe: cafeOf(config.cafe) }),
}
const text = JSON.stringify(data)
await writeFile(out, text + '\n')

console.log(`${config.name}：${Math.round(text.length / 1024)} KB，範圍 ${halfX * 2} × ${halfZ * 2} 公尺，海拔 ${base} 起`)
console.log(`滑道 ${runs.length}、纜車 ${lifts.length}、建築 ${buildings.length}（略過擋在滑道上的 ${blocking} 棟），終點線 ${JSON.stringify(finishes.map(whole))}`)
for (const s of starts) console.log(`起點 ${s.height} m ${s.name}（${s.ja}）→ ${s.choices.map((i) => runs[i].name || '無名').join('、')}`)
if (missing.size) console.log('還沒有中文名稱：', [...missing].join('、'))
