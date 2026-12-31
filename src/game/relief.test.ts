import { describe, expect, it } from 'vitest'
import { FreeRide } from './freeride'
import { reliefHeight } from './relief'
import { Resort, type ResortData } from './resort'
import data from './resorts/nekoma.json'
import { loadResort } from './resorts/local'

/** 樹林裡滑得到的高低差；目前只有霧冰樹林 B。 */
const nekoma = loadResort('nekoma')
const raw = data as unknown as ResortData
const plain = new Resort({ ...raw, groves: raw.groves!.map((g) => ({ ...g, relief: undefined })) })
const grove = nekoma.groves.find((g) => g.relief)!, gully = grove.relief!.gully!
const flat = plain.groves.find((g) => g.name === grove.name)!
const start = { ...nekoma.starts[0], run: nekoma.runs[0], along: 0 }

/** 放開左右鍵滑完，回傳每一步的速度。 */
function speeds(resort: Resort, boost = false) {
  const f = new FreeRide(resort, start, 'instant'), p = resort.pointOn(grove, 16), all: number[] = []
  Object.assign(f, { x: p.x, z: p.z, y: resort.heightAt(p.x, p.z), heading: p.heading, speed: 9 })
  while ((f.grove || f.time < 1) && f.time < 90) {
    f.update(1 / 60, { steer: 0, up: boost, down: false, jump: false })
    if (f.time > 5 && f.grove) all.push(f.speed)
  }
  return all
}

describe('樹林裡的高低差', () => {
  it('頭尾和兩側是 0，才接得回原本的雪面', () => {
    const at = (s: number, u: number) => reliefHeight(grove.relief!, s, u, 40, grove.length, 0)
    for (const s of [0, grove.length]) expect(Math.abs(at(s, 5))).toBeLessThan(1e-9)
    for (const u of [-40, 40]) expect(Math.abs(at(200, u))).toBeLessThan(1e-9)
  })

  it('中間有一波一波的起伏，高低差超過 1.5 公尺', () => {
    const lift = Array.from({ length: gully.from - 50 }, (_, i) => nekoma.laneAt(grove, 50 + i)).map((p) => nekoma.slopeHeight(p.x, p.z) - plain.slopeHeight(p.x, p.z))
    expect(Math.max(...lift) - Math.min(...lift)).toBeGreaterThan(1.5)
  })

  it('溪溝的兩岸比原本高，溝底比原本低', () => {
    const middle = (gully.from + gully.to) / 2, raised = (side: number) => {
      let sum = 0
      for (let s = middle - 32; s < middle + 32; s++) {
        const p = nekoma.laneAt(grove, s), x = p.x + Math.cos(p.heading) * side, z = p.z + Math.sin(p.heading) * side
        sum += nekoma.slopeHeight(x, z) - plain.slopeHeight(x, z)
      }
      return sum / 64
    }
    expect(raised(16)).toBeGreaterThan(raised(0) + 2)
    expect(raised(-16)).toBeGreaterThan(raised(0))
    expect(raised(0)).toBeLessThan(0)
  })

  it('壓過的滑道和其他樹林一點都沒動', () => {
    for (const run of [...nekoma.runs, ...nekoma.groves.filter((g) => !g.relief)]) for (let s = 0; s < run.length; s += 5) {
      const p = nekoma.pointOn(run, s), wide = nekoma.widthAt(run, s)
      for (const side of [-wide, 0, wide]) {
        const x = p.x + Math.cos(p.heading) * side, z = p.z + Math.sin(p.heading) * side
        expect(nekoma.slopeHeight(x, z), run.name).toBe(plain.slopeHeight(x, z))
      }
    }
  })

  it('下去會衝、上來會慢，但不會快到來不及看，也不會停住', () => {
    const wavy = speeds(nekoma), even = speeds(plain), span = (v: number[]) => Math.max(...v) - Math.min(...v)
    expect(flat.length).toBe(grove.length)
    expect(span(wavy)).toBeGreaterThan(span(even) + 3)
    expect(Math.max(...wavy)).toBeLessThan(12.6)
    expect(Math.min(...wavy)).toBeGreaterThan(5)
    expect(Math.max(...speeds(nekoma, true))).toBeLessThan(14.2)
  })
})
