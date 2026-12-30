import { outcome } from '../game/challenge'
import type { Engine } from '../game/engine'
import type { RideResult } from '../game/resort-mode'
import type { Level } from '../game/resort'
import { LEVEL_COLORS } from '../game/view/mountain'
import { SPECIES, type Species } from '../game/wildlife'
import { clock, gear, LEVEL_NAMES, number, stopwatch } from './format'
import { margin, VERDICTS } from './invite'

const W = 560
const PARTS: { id: Level | 'off'; name: string; color: string }[] = [
  ...(['easy', 'intermediate', 'advanced'] as const).map((id) => ({ id, name: LEVEL_NAMES[id], color: LEVEL_COLORS[id] })),
  { id: 'off', name: '滑道外', color: '#7587a8' },
]

interface Pin { at: number; text: string }

/** 一條沿著滑行距離的曲線，加上幾個標出來的地方。 */
function Curve({ points, height, room, pins, area }: { points: [number, number][]; height: number; room: [number, number]; pins: Pin[]; area?: boolean }) {
  const far = Math.max(1, points.at(-1)![0]), values = points.map((p) => p[1])
  const high = Math.max(...values), low = room[0] === 0 ? 0 : Math.min(...values)
  const x = (d: number) => (d / far) * W
  const y = (v: number) => 18 + ((high - v) / Math.max(1, high - low)) * (height - 24)
  const path = 'M' + points.map(([d, v]) => `${x(d).toFixed(1)} ${y(v).toFixed(1)}`).join('L')
  // 標籤靠太近會疊在一起，後面的往下挪
  const placed: (Pin & { px: number; py: number; end: boolean; label: { x: number; y: number } })[] = []
  for (const p of [...pins].sort((a, b) => a.at - b.at)) {
    const near = points.reduce((best, q) => (Math.abs(q[0] - p.at) < Math.abs(best[0] - p.at) ? q : best))
    const px = x(near[0]), py = y(near[1]), end = px > W * 0.62
    const label = { x: px + (end ? -14 : 14), y: Math.max(14, py - 7) }, last = placed.at(-1)?.label
    if (last && Math.abs(label.x - last.x) < 130 && Math.abs(label.y - last.y) < 22) label.y = last.y + 23
    placed.push({ ...p, px, py, end, label })
  }
  return (
    <svg viewBox={`0 0 ${W} ${height}`} aria-hidden="true">
      {area && <path d={`${path}V${height}H0Z`} className="area" />}
      <path d={path} className="curve" />
      {placed.map((p) => (
        <g key={p.text}>
          <circle cx={p.px} cy={p.py} r="7" />
          <text x={p.label.x} y={p.label.y} textAnchor={p.end ? 'end' : 'start'}>{p.text}</text>
        </g>
      ))}
    </svg>
  )
}

/** 坐纜車時看的成績單。 */
export function RideReport({ engine, result }: { engine: Engine; result: RideResult }) {
  const { track, farthest, share, steepest, carve, rival } = result, verdict = rival && outcome(result.time, rival.time)
  const top = Math.round(track[0].altitude), foot = Math.round(track.at(-1)!.altitude)
  const total = Math.max(1, PARTS.reduce((sum, p) => sum + share[p.id], 0))
  const facts: [string, string, string][] = [
    ['落差', number(top - foot), '公尺'], ['最高時速', String(result.topSpeed), '公里'],
    ['平均時速', String(result.average), '公里'], ['最陡坡度', `${steepest.degrees}°`, ''],
  ]
  const animals = (Object.keys(SPECIES) as Species[]).filter((k) => result.animals[k]).map((k) => `${SPECIES[k]} ${result.animals[k]} 隻`)
  const pins = [{ at: steepest.at, text: `最陡 ${steepest.degrees}°` }]
  if (farthest) pins.push({ at: farthest.at, text: `飛了 ${Math.round(farthest.distance)} 公尺` })
  return (
    <section className="panel-dark report" aria-label="剛才這一趟的成績">
      {rival ? (
        <header>
          <div><span>{VERDICTS[verdict!](rival.name)}</span><b>{stopwatch(result.time)}</b></div>
          <p>{rival.name} {stopwatch(rival.time)}<br />{margin(result.time, rival.time, rival.name)}</p>
        </header>
      ) : (
        <header>
          <div><span>{result.isBest ? '最佳時間！' : '剛才這一趟'}</span><b>{clock(result.time)}</b></div>
          <p>{result.start} → 山腳{!result.isBest && !result.midway && <><br />最佳 {clock(result.best)}</>}</p>
        </header>
      )}
      <dl>{facts.map(([name, value, unit]) => <div key={name}><dt>{name}</dt><dd>{value}<small>{unit}</small></dd></div>)}</dl>
      <div className="curves">
        <h3>海拔 <small>{number(top)} → {number(foot)} 公尺，滑了 {number(result.distance)} 公尺</small></h3>
        <Curve points={track.map((p) => [p.at, p.altitude])} height={140} room={[1, 0]} pins={pins} area />
        <h3>時速 <small>公里</small></h3>
        <Curve points={track.map((p) => [p.at, p.speed * 3.6])} height={84} room={[0, 0]} pins={[{ at: result.topSpeedAt, text: `最快 ${result.topSpeed}` }]} />
      </div>
      <div className="mix">
        {PARTS.map((p) => ({ ...p, part: share[p.id] / total })).filter((p) => p.part >= 0.01).map((p) => (
          <span key={p.id} style={{ flex: p.part, background: p.color }}>{p.part > 0.16 && `${p.name} ${Math.round(p.part * 100)}%`}</span>
        ))}
      </div>
      {carve && <p className="route">競速操控，{gear(carve.board)}，乾淨刻滑 {Math.round(carve.clean * 100)}%</p>}
      {result.manners && (
        <p className="route">
          {result.manners.passed > 0 && `有禮貌地繞過 ${result.manners.passed} 人，`}{result.manners.bumps ? `撞到人 ${result.manners.bumps} 次` : '沒有撞到人！'}
        </p>
      )}
      {animals.length > 0 && <p className="route">遇到 {animals.join('、')}</p>}
      {result.found.length > 0 && <p className="route">發現 {result.found.join('、')}</p>}
      {result.runs.length > 0 && <p className="route">滑過 {result.runs.join('、')}{result.tricks > 0 && `，空中特技 ${result.tricks} 圈`}</p>}
      <div className="acts">
        {rival && <button onClick={engine.rematch}><kbd>R</kbd> 再比一次</button>}
        {engine.canShare && <button onClick={engine.share}>{verdict === 'won' ? '傳回我的成績' : '向朋友挑戰'}</button>}
      </div>
    </section>
  )
}
