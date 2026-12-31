import type { ReactNode, Ref } from 'react'
import type { Grove } from '../game/resort'
import { CROWN, TRUNK, type Wood } from './wood-map'

/** 代表樹林的一棵樹；children 是寫在樹冠上的代號。 */
export const TreeMark = ({ children }: { children?: ReactNode }) => (
  <svg className="tree-mark" viewBox="0 0 34 40" aria-hidden="true">
    <path className="crown" d={CROWN} /><path className="trunk" d={TRUNK} />
    {children && <text x="17" y="19">{children}</text>}
  </svg>
)

/** 地圖上的樹林：淡綠的一整片，裡面站著小樹。位置由 followWoods 決定；lit 的那幾片比較亮。 */
export const WoodLayer = ({ woods, lit, ref }: { woods: Wood[]; lit: (grove: Grove) => boolean; ref: Ref<SVGGElement> }) => (
  <g className="woods" ref={ref}>
    {woods.map(({ grove, trees }) => (
      <g key={grove.id} className={lit(grove) ? 'on' : undefined}>
        <polygon />
        {trees.map((_, i) => <path key={i} d="M0 0V-13M0-5L-5-10M0-7L5-12M-9-13a5 5 0 0 1 3-7a7 7 0 0 1 13 0a5 5 0 0 1 2 8a5 5 0 0 1-8 1a5 5 0 0 1-10-2Z" />)}
      </g>
    ))}
  </g>
)
