import type { Ref } from 'react'
import type { Run } from '../game/resort'
import { ARC, RAMP, SIGN, type ParkMap } from './park-map'

/** 代表 PARK 的方牌。 */
export const ParkMark = () => (
  <svg className="park-mark" viewBox="0 0 34 40" aria-hidden="true"><path className="sign" d={SIGN} /><path className="ramp" d={RAMP} /><path className="arc" d={ARC} /></svg>
)

/** 地圖上的 PARK：雪道兩側鑲橘色，中間還是原本的難度顏色。位置由 followParks 決定；lit 的那幾條比較深。 */
export const ParkLayer = ({ parks, lit, ref }: { parks: ParkMap[]; lit: (run: Run) => boolean; ref: Ref<SVGGElement> }) => (
  <g className="parks" ref={ref}>
    {parks.map(({ run }) => <g key={run.id} className={lit(run) ? 'on' : undefined}><polyline className="rim" /><polyline className="band" /><polyline className={`core ${run.level}`} /></g>)}
  </g>
)
