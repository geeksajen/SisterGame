import { outcome } from '../game/challenge'
import type { Engine } from '../game/engine'
import type { RideResult } from '../game/resort-mode'
import type { Level } from '../game/resort'
import { LEVEL_COLORS } from '../game/view/mountain'
import { SPECIES, type Species } from '../game/wildlife'
import { clock, LEVEL_NAMES, number, stopwatch } from './format'
import { margin, VERDICTS } from './invite'
import { say } from '../text'

const W = 560
const PARTS: { id: Level | 'off'; name: string; color: string }[] = [
  ...(['easy', 'intermediate', 'advanced'] as const).map((id) => ({ id, name: LEVEL_NAMES[id], color: LEVEL_COLORS[id] })),
  { id: 'off', name: say.report.offRun, color: '#7587a8' },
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
export function RideReport({ engine, result, mate }: { engine: Engine; result: RideResult; /** 和誰一起滑的，不比時間 */ mate: string | null }) {
  const { track, farthest, share, steepest, rival } = result, verdict = rival && outcome(result.time, rival.time)
  const top = Math.round(track[0].altitude), foot = Math.round(track.at(-1)!.altitude)
  const total = Math.max(1, PARTS.reduce((sum, p) => sum + share[p.id], 0))
  const facts: [string, string, string][] = [
    [say.report.drop, number(top - foot), say.common.meters], [say.report.topSpeed, String(result.topSpeed), say.common.kilometers],
    [say.report.averageSpeed, String(result.average), say.common.kilometers], [say.report.steepestSlope, `${steepest.degrees}°`, ''],
  ]
  const animals = (Object.keys(SPECIES) as Species[]).filter((k) => result.animals[k]).map((k) => say.report.animals(SPECIES[k], result.animals[k]))
  const pins = [{ at: steepest.at, text: say.report.steepest(steepest.degrees) }]
  if (farthest) pins.push({ at: farthest.at, text: say.report.flew(Math.round(farthest.distance)) })
  return (
    <section className="panel-dark report" aria-label={say.report.label}>
      {rival ? (
        <header>
          <div><span>{VERDICTS[verdict!](rival.name)}</span><b>{stopwatch(result.time)}</b></div>
          <p>{rival.name} {stopwatch(rival.time)}<br />{margin(result.time, rival.time, rival.name)}</p>
        </header>
      ) : mate ? (
        <header><div><span>{result.start}</span><b className="words">{say.report.together(mate)}</b></div></header>
      ) : (
        <header>
          <div><span>{result.isBest ? say.report.bestTime : say.report.justNow}</span><b>{clock(result.time)}</b></div>
          <p>{say.report.toFoot(result.start)}{!result.isBest && !result.midway && <><br />{say.report.best(clock(result.best))}</>}</p>
        </header>
      )}
      <dl>{facts.map(([name, value, unit]) => <div key={name}><dt>{name}</dt><dd>{value}<small>{unit}</small></dd></div>)}</dl>
      <div className="curves">
        <h3>{say.report.altitude} <small>{say.report.altitudes(number(top), number(foot), number(result.distance))}</small></h3>
        <Curve points={track.map((p) => [p.at, p.altitude])} height={140} room={[1, 0]} pins={pins} area />
        <h3>{say.report.speed} <small>{say.common.kilometers}</small></h3>
        <Curve points={track.map((p) => [p.at, p.speed * 3.6])} height={84} room={[0, 0]} pins={[{ at: result.topSpeedAt, text: say.report.fastest(result.topSpeed) }]} />
      </div>
      <div className="mix">
        {PARTS.map((p) => ({ ...p, part: share[p.id] / total })).filter((p) => p.part >= 0.01).map((p) => (
          <span key={p.id} style={{ flex: p.part, background: p.color }}>{p.part > 0.16 && `${p.name} ${Math.round(p.part * 100)}%`}</span>
        ))}
      </div>
      <p className="route earned"><i className="coin" />{say.common.earned(result.coins)}</p>
      {result.manners && (
        <p className="route">
          {say.report.manners(result.manners.passed, result.manners.bumps)}
        </p>
      )}
      {animals.length > 0 && <p className="route">{say.report.met(animals.join(say.common.and))}</p>}
      {result.found.length > 0 && <p className="route">{say.report.found(result.found.join(say.common.and))}</p>}
      {result.runs.length > 0 && <p className="route">{say.report.skied(result.runs.join(say.common.and), result.tricks)}</p>}
      <div className="acts">
        {rival && <button onClick={engine.rematch}><kbd>R</kbd> {say.report.rematch}</button>}
        {engine.canInvite && <button className="invite" onClick={engine.inviteAlong}>{mate ? say.share.pass : say.share.together}</button>}
        {!mate && engine.canShare && <button onClick={engine.share}>{verdict === 'won' ? say.report.sendBack : say.common.dare}</button>}
      </div>
    </section>
  )
}
