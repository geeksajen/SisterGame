// 從 Overture Maps 讀滑道、纜車和建築，整理成和 OpenStreetMap（Overpass）一樣的格式。
// 連不上 Overpass 時用。只留下 Overture 裡原本就來自 OpenStreetMap 的資料，所以授權同樣是 ODbL。
import { asyncBufferFromUrl, parquetMetadataAsync, parquetReadObjects } from 'hyparquet'
import { zstdDecompressSync } from 'node:zlib'

const BUCKET = 'https://overturemaps-us-west-2.s3.us-west-2.amazonaws.com/'
const compressors = { ZSTD: (input) => new Uint8Array(zstdDecompressSync(input)) }
const EDGES = ['xmin', 'xmax', 'ymin', 'ymax']

/** 一種資料分成幾百個檔案，列出全部。 */
async function filesOf(release, kind) {
  const files = []
  for (let after = ''; ;) {
    const res = await fetch(`${BUCKET}?list-type=2&prefix=release/${release}/${kind}/${after && `&start-after=${encodeURIComponent(after)}`}`)
    if (!res.ok) throw new Error(`${res.status} ${kind}`)
    const text = await res.text(), found = [...text.matchAll(/<Key>([^<]+)<\/Key><LastModified>[^<]*<\/LastModified>.*?<Size>(\d+)<\/Size>/g)].map((m) => ({ key: m[1], size: +m[2] }))
    files.push(...found)
    if (!text.includes('<IsTruncated>true')) break
    after = found.at(-1).key
  }
  if (!files.length) throw new Error(`Overture 沒有 ${release} 這一版的 ${kind}；舊版本大約兩個月後會下架`)
  return files.filter((f) => f.key.endsWith('.parquet'))
}

/** 範圍內的每一筆。檔案依位置排列，先看每一段的範圍，只下載碰得到的那幾段。 */
async function within({ south, west, north, east }, release, kind, columns) {
  const queue = await filesOf(release, kind), rows = []
  await Promise.all(Array.from({ length: 12 }, async () => {
    while (queue.length) {
      const { key, size } = queue.shift()
      const file = await asyncBufferFromUrl({ url: BUCKET + key, byteLength: size }), metadata = await parquetMetadataAsync(file)
      let start = 0
      for (const group of metadata.row_groups) {
        const end = start + Number(group.num_rows), edge = {}
        for (const { meta_data: m } of group.columns) if (m.path_in_schema[0] === 'bbox') edge[m.path_in_schema[1]] = m.statistics
        const [x0, x1, y0, y1] = EDGES.map((k, i) => (i % 2 ? edge[k].max_value : edge[k].min_value))
        if (x0 <= east && x1 >= west && y0 <= north && y1 >= south) {
          const found = await parquetReadObjects({ file, metadata, compressors, columns: ['bbox', ...columns], rowStart: start, rowEnd: end })
          rows.push(...found.filter(({ bbox: b }) => b.xmin <= east && b.xmax >= west && b.ymin <= north && b.ymax >= south))
        }
        start = end
      }
    }
  }))
  return rows
}

/** source_tags 有時是物件，有時是一對一對的清單。 */
const tagsOf = (tags) => (Array.isArray(tags) ? Object.fromEntries(tags.map((t) => (Array.isArray(t) ? t : [t.key, t.value]))) : tags ?? {})

/** 傳回和 Overpass 的 `out tags geom` 一樣的 way。 */
export async function loadOverture(bounds, release) {
  const columns = ['geometry', 'names', 'sources']
  const [uses, structures, buildings] = await Promise.all([
    within(bounds, release, 'theme=base/type=land_use', [...columns, 'class', 'source_tags']),
    within(bounds, release, 'theme=base/type=infrastructure', [...columns, 'class']),
    within(bounds, release, 'theme=buildings/type=building', [...columns, 'num_floors']),
  ])
  const ways = [
    ...uses.filter((r) => r.class === 'downhill').map((r) => [r, { 'piste:type': 'downhill', ...tagsOf(r.source_tags) }]),
    ...structures.filter((r) => r.class === 'gondola' || r.class === 'chair_lift').map((r) => [r, { aerialway: r.class }]),
    ...buildings.map((r) => [r, { building: 'yes', ...(r.num_floors && { 'building:levels': `${r.num_floors}` }) }]),
  ]
  return ways.flatMap(([{ geometry: g, names, sources }, tags]) => {
    const [source] = sources, id = /^w(\d+)/.exec(source.record_id ?? '')
    const line = g.type === 'LineString' ? g.coordinates : g.type === 'Polygon' ? g.coordinates[0] : null
    if (source.dataset !== 'OpenStreetMap' || !id || !line) return []
    return [{ type: 'way', id: +id[1], tags: { ...tags, ...(names?.primary && { name: names.primary }) }, geometry: line.map(([lon, lat]) => ({ lat: +lat.toFixed(7), lon: +lon.toFixed(7) })) }]
  }).sort((a, b) => a.id - b.id)
}
