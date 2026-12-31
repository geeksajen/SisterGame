import * as THREE from 'three'
import { createRandom } from '../terrain'

/**
 * 霧冰樹：葉子掉光的闊葉樹，深色的樹幹有點歪，樹枝上積著雪、結著霧冰。
 * 樹枝上的霜是一團一團的，和松樹的積雪、人物一樣是大塊面；枝頭再留幾根細枝。
 * 細枝只畫成一片三角形，材質要兩面都看得到。站近、不遠不近、遠處各有一種細緻度；scale 是 1、tall 是 2 時大約 10 公尺高。
 */
export type FrostDetail = 'fine' | 'mid' | 'far'
/** 每種細緻度有幾種長相 */
export const FROST_KINDS: Record<FrostDetail, number> = { fine: 5, mid: 3, far: 2 }

const BARK = ['#4d4541', '#3f3937', '#5a514b'], SNOW = '#f4f4fa', RIME = ['#eeeef8', '#fbfbff', '#d9dbea']
/** segments 是樹幹分幾節，sides 是幾角形；branches 是大樹枝，clumps 是每根上面有幾團霜、rime 是霜多粗，twigs 是幾根細枝、wide 是細枝多寬，遠處粗一點才看得到 */
const PLAN = {
  fine: { segments: 6, sides: 5, branches: 11, clumps: 3, rime: 0.15, twigs: 4, wide: 0.032 },
  mid: { segments: 3, sides: 3, branches: 8, clumps: 2, rime: 0.23, twigs: 2, wide: 0.065 },
  far: { segments: 1, sides: 3, branches: 0, clumps: 4, rime: 0.5, twigs: 0, wide: 0 },
}

export function frostTree(kind: number, detail: FrostDetail) {
  const rnd = createRandom(kind * 77 + 5), plan = PLAN[detail], position: number[] = [], color: number[] = []
  const vec = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
  const face = (hex: string, ...points: THREE.Vector3[]) => {
    const c = new THREE.Color(hex).toArray()
    for (const p of points) {
      position.push(p.x, p.y, p.z)
      color.push(...c)
    }
  }
  const pick = (from: string[]) => from[Math.floor(rnd() * from.length)]
  /** 往 way 看，和它垂直的兩個方向 */
  const across = (way: THREE.Vector3) => {
    const s = (Math.abs(way.y) > 0.9 ? vec(1, 0, 0) : vec(0, 1, 0)).cross(way).normalize()
    return [s, way.clone().cross(s)] as const
  }
  const tube = (a: THREE.Vector3, b: THREE.Vector3, ra: number, rb: number, n: number, hex: string) => {
    const [s, t] = across(b.clone().sub(a).normalize())
    const rim = (c: THREE.Vector3, r: number, i: number) => c.clone().addScaledVector(s, Math.cos((i / n) * Math.PI * 2) * r).addScaledVector(t, Math.sin((i / n) * Math.PI * 2) * r)
    for (let i = 0; i < n; i++) {
      face(hex, rim(a, ra, i), rim(a, ra, i + 1), rim(b, rb, i))
      face(hex, rim(a, ra, i + 1), rim(b, rb, i + 1), rim(b, rb, i))
    }
  }
  const wander = (way: THREE.Vector3, much: number, up: number) => way.clone().add(vec((rnd() - 0.5) * much, (rnd() - 0.5) * much + up, (rnd() - 0.5) * much)).normalize()
  /** 一片細長的三角形：結霜的細枝。 */
  const blade = (from: THREE.Vector3, way: THREE.Vector3, long: number, wide: number, hex: string) => {
    const [s, t] = across(way), turn = rnd() * Math.PI, side = s.multiplyScalar(Math.cos(turn) * wide).addScaledVector(t, Math.sin(turn) * wide)
    face(hex, from.clone().sub(side), from.clone().add(side), from.clone().addScaledVector(way, long))
  }
  /** 一團霜：順著樹枝的長塊，兩頭是鈍的，站近時多一圈才圓。朝下的面比較暗。 */
  const clump = (at: THREE.Vector3, way: THREE.Vector3, long: number, r: number) => {
    const [s, t] = across(way), near = detail === 'fine', n = near ? 4 : 3, turn = rnd() * 6
    const ring = (along: number, size: number) => Array.from({ length: n }, (_, i) => {
      const a = turn + (i / n) * Math.PI * 2 + along, k = r * size * (0.85 + rnd() * 0.3)
      return at.clone().addScaledVector(s, Math.cos(a) * k).addScaledVector(t, Math.sin(a) * k).addScaledVector(way, long * (along + (rnd() - 0.5) * 0.12))
    })
    const tail = at.clone().addScaledVector(way, long * -0.5), tip = at.clone().addScaledVector(way, long * 0.5), low = near ? ring(-0.22, 1) : ring(0, 1.1), high = near ? ring(0.24, 0.85) : low
    for (let i = 0; i < n; i++) {
      const k = (i + 1) % n, hex = low[i].y + low[k].y < at.y * 2 - r * 0.3 ? RIME[2] : rnd() < 0.6 ? RIME[1] : RIME[0]
      face(hex, tail, low[k], low[i])
      if (near) {
        face(hex, low[i], low[k], high[i])
        face(hex, low[k], high[k], high[i])
      }
      face(hex, tip, high[i], high[k])
    }
  }

  // 樹幹：一節一節往上，每節歪一點
  const height = 8.4 + rnd() * 1, thick = 0.2 + rnd() * 0.08, trunk: { at: THREE.Vector3; way: THREE.Vector3; r: number }[] = []
  let at = vec(0, -0.6, 0), way = vec(rnd() * 0.16, 1, 0).normalize()
  if (detail === 'fine') tube(vec(0, -0.6, 0), vec(0, 0.45, 0), thick * 1.7, thick, plan.sides, BARK[1])
  for (let i = 0; i <= plan.segments; i++) {
    const r = thick * (1 - i / (plan.segments + 0.6))
    trunk.push({ at, way, r })
    at = at.clone().addScaledVector(way, (height + 0.6) / plan.segments)
    way = wander(way, 0.32, 0.08)
  }
  for (let i = 0; i < plan.segments; i++) {
    const a = trunk[i], b = trunk[i + 1]
    tube(a.at, b.at, a.r, b.r, plan.sides, pick(BARK))
    // 迎風的一面黏著雪
    if (detail !== 'fine' || rnd() > 0.7) continue
    const p = a.at.clone().add(vec(-0.6, 0, 0.75).multiplyScalar(a.r)), q = b.at.clone().add(vec(-0.6, 0, 0.75).multiplyScalar(b.r)), m = p.clone().lerp(q, 0.3 + rnd() * 0.4), wide = a.r * 0.5
    tube(p, m, 0.01, wide, 4, SNOW)
    tube(m, q, wide, 0.01, 4, SNOW)
  }
  /** 樹幹上 t（0 到 1）的位置 */
  const on = (t: number) => {
    const k = Math.min(plan.segments - 1, Math.floor(t * plan.segments)), a = trunk[k], b = trunk[k + 1], f = t * plan.segments - k
    return { at: a.at.clone().lerp(b.at, f), r: a.r + (b.r - a.r) * f }
  }

  // 遠處沒有大樹枝，霜直接圍著樹幹
  if (!plan.branches) for (let i = 0; i < plan.clumps; i++) {
    const t = 0.5 + 0.45 * (i / (plan.clumps - 1)), a = i * 2.4 + rnd(), out = vec(Math.cos(a), 0.8, Math.sin(a)).normalize()
    clump(on(t).at.clone().addScaledVector(out, 1.4 - t), out, 2.3 - t, plan.rime * (1.3 - t * 0.5))
  }
  for (let i = 0; i < plan.branches; i++) {
    const t = 0.38 + 0.6 * (i / plan.branches), from = on(t), a = i * 2.4 + rnd() * 1.2, long = (2.9 - t * 1.4) * (0.75 + rnd() * 0.5), r = from.r * 0.55
    let p = from.at, dir = vec(Math.cos(a), 0.75 + rnd() * 0.8, Math.sin(a)).normalize()
    const knots = [p]
    for (let k = 0; k < 2; k++) {
      const q = p.clone().addScaledVector(dir, long / 2), ra = k ? r * 0.6 : r, rb = k ? 0.015 : r * 0.6
      if (detail === 'fine') {
        tube(p, q, ra, rb, 3, pick(BARK))
        // 枝上的積雪蓋在上緣
        const lift = (v: THREE.Vector3, n: number) => v.clone().add(vec(0, n * 0.7 + 0.03, 0)), [s] = across(dir), wa = ra + 0.03, wb = rb + 0.03
        const [a1, a2, b1, b2] = [lift(p, ra).addScaledVector(s, -wa), lift(p, ra).addScaledVector(s, wa), lift(q, rb).addScaledVector(s, -wb), lift(q, rb).addScaledVector(s, wb)]
        face(SNOW, a1, a2, b1)
        face(SNOW, a2, b2, b1)
      } else blade(p, dir, long / 2 + 0.2, ra * 1.2, BARK[0])
      p = q
      knots.push(p)
      dir = wander(dir, 0.7, 0.15)
    }
    for (let k = 0; k < plan.clumps && plan.branches; k++) {
      const s = 0.44 + 0.54 * (k / (plan.clumps - 1)), n = s < 0.5 ? 0 : 1, out = wander(knots[n + 1].clone().sub(knots[n]).normalize(), 0.8, 0.2)
      const spot = knots[n].clone().lerp(knots[n + 1], s * 2 - n).addScaledVector(out, 0.1).add(vec(0, 0.05, 0))
      clump(spot, out, (detail === 'fine' ? 0.66 : 0.95) * (0.8 + rnd() * 0.5), plan.rime * (0.75 + rnd() * 0.5))
    }
    for (let k = 0; k < plan.twigs; k++) {
      const s = 0.5 + 0.5 * rnd(), n = s < 0.5 ? 0 : 1, spot = knots[n].clone().lerp(knots[n + 1], s * 2 - n)
      blade(spot, wander(knots[n + 1].clone().sub(knots[n]).normalize(), 1.7, 0.3), 0.5 + rnd() * 1, plan.wide, pick(RIME))
    }
  }

  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3))
  g.computeVertexNormals()
  return g
}
