import type { Face } from '../game/banter'

/** 戴著雪鏡和毛帽的表情，畫在 32×32 的格子裡。 */
const MOUTHS: Record<Face, string> = {
  laugh: 'M10 21.5h12a6 6 0 0 1-12 0Z',
  tongue: 'M10 22q6 4 12 0',
  shock: 'M16 21a3 3.4 0 1 0 .01 0Z',
  mad: 'M10.5 26q5.5-5 11 0',
}
export const FaceArt = ({ face }: { face: Face }) => (
  <svg className={`face ${face}`} aria-hidden="true" width="34" height="34" viewBox="0 0 32 32">
    <circle className="skin" cx="16" cy="18" r="12.5" />
    <path className="hat" d="M3.5 14a12.5 11.5 0 0 1 25 0Z" />
    <circle className="hat" cx="16" cy="3" r="2.8" />
    <rect className="goggles" x="5" y="11.5" width="22" height="7" rx="3.5" />
    {face === 'mad' && <path className="line" d="M9 13l4.5 2M23 13l-4.5 2" />}
    {face === 'laugh' && <path className="line" d="M9 16l2-2l2 2M19 16l2-2l2 2" />}
    <path className={face === 'laugh' || face === 'shock' ? 'mouth full' : 'mouth'} d={MOUTHS[face]} />
    {face === 'tongue' && <path className="tongue" d="M15 24h5v2.5a2.5 2.5 0 0 1-5 0Z" />}
  </svg>
)
