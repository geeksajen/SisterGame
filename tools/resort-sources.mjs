// 下載並讀取公開的地理資料。下載過的壓縮後放在 tools/resorts/source/<雪場>/，和程式一起進 git：
// 公開的地圖一直有人修改，留著當時的那份，之後在哪一台電腦重新產生，雪場都不會跟著變。
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { gunzipSync, gzipSync, inflateSync } from 'node:zlib'
import { loadOverture } from './overture.mjs'

const HEADERS = { 'User-Agent': 'resort-data-builder/1.0' }

async function download(url, options = {}) {
  const res = await fetch(url, { ...options, headers: { ...HEADERS, ...options.headers }, signal: AbortSignal.timeout(60000) })
  if (!res.ok) throw Object.assign(new Error(`${res.status} ${url}`), { status: res.status })
  return res.arrayBuffer()
}

/** 同時最多跑幾個，免得對公開服務太粗魯。 */
async function pooled(items, limit, work) {
  const queue = [...items]
  await Promise.all(Array.from({ length: limit }, async () => {
    while (queue.length) await work(queue.shift())
  }))
}

/**
 * 一座雪場的原始圖資。專案裡已經有的直接用，沒有的才下載；refresh 是全部重新下載。
 * 全部讀完以後呼叫 keep，新下載的才會存進專案，不會新舊混在一起。
 */
export function openSource(resort, refresh = false) {
  const folder = new URL(`./resorts/source/${resort}/`, import.meta.url)
  const used = new Set(), fresh = new Map()
  async function cached(name, load) {
    const file = `${name}.gz`
    used.add(file)
    if (!refresh) {
      const kept = await readFile(new URL(file, folder)).catch((e) => {
        if (e.code !== 'ENOENT') throw e
      })
      if (kept) return gunzipSync(kept)
    }
    const data = Buffer.from(await load())
    fresh.set(file, gzipSync(data, { level: 9 }))
    return data
  }
  /** 存下新下載的，並清掉改了範圍以後用不到的。 */
  async function keep() {
    await mkdir(folder, { recursive: true })
    for (const [file, data] of fresh) await writeFile(new URL(file, folder), data)
    for (const file of await readdir(folder)) if (file.endsWith('.gz') && !used.has(file)) await rm(new URL(file, folder))
    if (fresh.size) console.log(`下載了 ${fresh.size} 個原始檔，存在 tools/resorts/source/${resort}/，請一起 commit`)
  }
  return {
    keep,
    loadOsm: (bounds, date, overture) => loadOsm(cached, bounds, date, overture),
    loadHeights: (bounds, layers) => loadHeights(cached, bounds, layers),
    loadLandCover: (bounds) => loadLandCover(cached, bounds),
  }
}

// ---- OpenStreetMap：滑道、纜車、建築（ODbL） ----
/**
 * date 是要哪個時間點的地圖，例如 2026-12-26T12:00:00Z；沒寫就是最新的。
 * overture 有寫時改從 Overture Maps 的那一版讀，內容同樣來自 OpenStreetMap，連不上 Overpass 時用。
 */
async function loadOsm(cached, bounds, date, overture) {
  const { south, west, north, east } = bounds, name = `osm-${[south, west, north, east].map((v) => v.toFixed(4)).join('-')}.json`
  if (overture) return JSON.parse(await cached(name, async () => JSON.stringify({ elements: await loadOverture(bounds, overture) }))).elements
  const box = `(${south},${west},${north},${east})`
  const query = `[out:json][timeout:50]${date ? `[date:"${date}"]` : ''};(way["piste:type"="downhill"]${box};way["aerialway"~"gondola|chair_lift"]${box};way["building"]${box};);out tags geom;`
  const raw = await cached(name, () => download('https://overpass-api.de/api/interpreter', {
    method: 'POST', body: new URLSearchParams({ data: query }),
  }))
  return JSON.parse(raw).elements
}

// ---- 國土地理院：標高タイル（公共データ利用規約 PDL1.0） ----
const tilePixel = (zoom, lat, lon) => {
  const n = 256 * 2 ** zoom, s = (lat * Math.PI) / 180
  return [((lon + 180) / 360) * n - 0.5, ((1 - Math.log(Math.tan(s) + 1 / Math.cos(s)) / Math.PI) / 2) * n - 0.5]
}

/** 依序嘗試每一種資料，前面缺值時用後面的補。回傳 (lat, lon) => 公尺。 */
async function loadHeights(cached, { south, west, north, east }, layers) {
  const tiles = new Map()
  const wanted = []
  for (const { id, zoom } of layers) {
    const [x0, y0] = tilePixel(zoom, north, west), [x1, y1] = tilePixel(zoom, south, east)
    for (let x = Math.floor(x0 / 256); x <= Math.floor((x1 + 1) / 256); x++) {
      for (let y = Math.floor(y0 / 256); y <= Math.floor((y1 + 1) / 256); y++) wanted.push(`${id}/${zoom}/${x}/${y}`)
    }
  }
  await pooled(wanted, 4, async (key) => {
    const text = await cached(`gsi-${key.replaceAll('/', '-')}.txt`, () =>
      download(`https://cyberjapandata.gsi.go.jp/xyz/${key}.txt`).catch((e) => {
        if (e.status === 404) return Buffer.from('')
        throw e
      }))
    const rows = text.toString().trim().split('\n').map((l) => l.split(',').map((v) => (v === 'e' || v === '' ? NaN : +v)))
    if (rows.length === 256) tiles.set(key, rows)
  })
  const cell = (id, zoom, i, j) => tiles.get(`${id}/${zoom}/${i >> 8}/${j >> 8}`)?.[j & 255][i & 255] ?? NaN
  return (lat, lon) => {
    for (const { id, zoom } of layers) {
      const [px, py] = tilePixel(zoom, lat, lon)
      const i = Math.floor(px), j = Math.floor(py), u = px - i, v = py - j
      const h = (cell(id, zoom, i, j) * (1 - u) + cell(id, zoom, i + 1, j) * u) * (1 - v)
        + (cell(id, zoom, i, j + 1) * (1 - u) + cell(id, zoom, i + 1, j + 1) * u) * v
      if (Number.isFinite(h)) return h
    }
    return NaN
  }
}

// ---- ESA WorldCover 2021，10 公尺土地覆蓋（CC BY 4.0） ----
export const TREE_COVER = 10
/** 只讀取需要的那幾塊，不下載整個檔案。回傳 (lat, lon) => 類別代碼。 */
async function loadLandCover(cached, bounds) {
  // 一張圖是經緯度各 3 度；範圍跨過東西的接縫時，兩張各讀一半
  const seam = Math.floor(bounds.west / 3) * 3 + 3
  if (bounds.east <= seam) return loadCoverSheet(cached, bounds)
  const [left, right] = await Promise.all([
    loadCoverSheet(cached, { ...bounds, east: seam - 1e-6 }),
    loadCoverSheet((name, load) => cached(name.replace('cover-', `cover-e${seam}-`), load), { ...bounds, west: seam }),
  ])
  return (lat, lon) => (lon < seam ? left : right)(lat, lon)
}
async function loadCoverSheet(cached, { south, west, north, east }) {
  const corner = (v, pos, neg, width) => `${v < 0 ? neg : pos}${String(Math.abs(v)).padStart(width, '0')}`
  const lat0 = Math.floor(south / 3) * 3, lon0 = Math.floor(west / 3) * 3
  if (north > lat0 + 3 || east > lon0 + 3) throw new Error('範圍跨過土地覆蓋圖南北的接縫，目前不支援')
  const url = 'https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/'
    + `ESA_WorldCover_10m_2021_v200_${corner(lat0, 'N', 'S', 2)}${corner(lon0, 'E', 'W', 3)}_Map.tif`
  const range = (from, length) => cached(`cover-${from}-${length}.bin`, () =>
    download(url, { headers: { Range: `bytes=${from}-${from + length - 1}` } }))

  const head = await range(0, 1 << 16)
  if (head.toString('latin1', 0, 2) !== 'II' || head.readUInt16LE(2) !== 42) throw new Error('不認得的 TIFF 格式')
  const SIZES = { 1: 1, 2: 1, 3: 2, 4: 4, 12: 8 }
  const tags = new Map()
  const ifd = head.readUInt32LE(4)
  for (let n = 0; n < head.readUInt16LE(ifd); n++) {
    const at = ifd + 2 + n * 12
    const type = head.readUInt16LE(at + 2), count = head.readUInt32LE(at + 4)
    const bytes = (SIZES[type] ?? 1) * count
    tags.set(head.readUInt16LE(at), { type, count, at: bytes <= 4 ? at + 8 : head.readUInt32LE(at + 8), bytes })
  }
  const values = async (id) => {
    const { type, count, at, bytes } = tags.get(id)
    const data = at + bytes <= head.length ? head.subarray(at, at + bytes) : await range(at, bytes)
    return Array.from({ length: count }, (_, i) =>
      type === 3 ? data.readUInt16LE(i * 2) : type === 4 ? data.readUInt32LE(i * 4) : data.readDoubleLE(i * 8))
  }
  const [[width], [tile], [compression], offsets, lengths, scale] =
    await Promise.all([256, 322, 259, 324, 325, 33550].map(values))
  if (compression !== 8) throw new Error(`不支援的壓縮方式 ${compression}`)
  const pixel = (lat, lon) => [Math.floor((lon - lon0) / scale[0]), Math.floor((lat0 + 3 - lat) / scale[1])]
  const across = Math.ceil(width / tile)
  const [x0, y0] = pixel(north, west), [x1, y1] = pixel(south, east)
  const tiles = new Map(), wanted = []
  for (let tx = Math.floor(x0 / tile); tx <= Math.floor(x1 / tile); tx++) {
    for (let ty = Math.floor(y0 / tile); ty <= Math.floor(y1 / tile); ty++) wanted.push(ty * across + tx)
  }
  await pooled(wanted, 3, async (i) => tiles.set(i, inflateSync(await range(offsets[i], lengths[i]))))
  return (lat, lon) => {
    const [x, y] = pixel(lat, lon)
    return tiles.get(Math.floor(y / tile) * across + Math.floor(x / tile))[(y % tile) * tile + (x % tile)]
  }
}
