import { findBoard, type Board, type BoardId } from '../game/carve'
import type { Engine } from '../game/engine'
import type { Mode } from '../game/save'
import type { JumpMode } from '../game/skater'

type Row = [string[], string]
const RESORT: Row[] = [[['Enter'], '搭纜車、進出飯店'], [['M'], '大地圖'], [['R'], '卡住時回到滑道'], [['C'], '看自己的正面']]

/** 下面兩份的前幾項是滑行的動作：左右、上、下、跳 */
const MOVES = 4

/** 空中的動作兩種滑法都一樣 */
const leap = (jump: JumpMode) => `${jump === 'instant' ? '跳躍，按住跳更高' : '按住蓄力，放開跳躍'}；空中再按抓板`

/** 競速的左右和上下意思不一樣。 */
const raceRows = (jump: JumpMode, { sport }: Board): Row[] => [
  [['←', '→'], '壓刃轉彎，按愈久彎愈小；空中轉體'],
  [['↑'], '蹲低，風阻減半；空中前空翻'],
  [['↓'], `${sport === 'board' ? '橫過板子' : ''}煞車，加左右是甩尾；空中後空翻`],
  [['空白鍵'], leap(jump)],
  [['R'], '重新出發'], [['C'], '看自己的正面'], [['M'], '開關聲音'],
  [['Esc'], '暫停'],
]
const rows = (jump: JumpMode, resort: boolean): Row[] => [
  [['←', '→'], '轉向，空中每按一下轉 45 度'],
  [['↑'], '加速，空中前空翻'],
  [['↓'], '煞車，空中後空翻'],
  [['空白鍵'], leap(jump)],
  ...(resort ? RESORT : [[['C'], '回頭看雪崩']] as Row[]),
  [['Esc'], '暫停'],
]

/** 兩人比賽：兩組按鍵並排，做的事情一樣。 */
const duoRows = (jump: JumpMode): [string[], string[], string][] => [
  [['A', 'D'], ['←', '→'], '轉向，空中每按一下轉 45 度'],
  [['W'], ['↑'], '加速，空中前空翻'],
  [['S'], ['↓'], '煞車，空中後空翻'],
  [['空白鍵'], ['Enter'], leap(jump)],
]
/** 單手滑時，前幾項動作各是什麼手勢 */
const GESTURES = ['左右滑', '往上滑', '往下滑', '點一下']

const Keys = ({ keys }: { keys: string[] }) => <>{keys.map((k) => <kbd key={k}>{k}</kbd>)}</>

function DuoControls({ jumpMode }: { jumpMode: JumpMode }) {
  return (
    <table className="controls duo">
      <thead><tr><th>玩家 1（左）</th><th>玩家 2（右）</th><td /></tr></thead>
      <tbody>
        {duoRows(jumpMode).map(([one, two, label]) => (
          <tr key={label}><td><Keys keys={one} /></td><td><Keys keys={two} /></td><th scope="row">{label}</th></tr>
        ))}
      </tbody>
    </table>
  )
}

/** board 是競速時用的雪板；其他玩法不受影響。用手指玩時只說明滑行的動作。 */
export function Controls({ jumpMode, mode, board, grip }: { jumpMode: JumpMode; mode: Mode; board: BoardId; grip: Engine['grip'] }) {
  if (mode === 'duo') return <DuoControls jumpMode={jumpMode} />
  const all = mode === 'gates' ? raceRows(jumpMode, findBoard(board)) : rows(jumpMode, mode === 'resort')
  const shown = grip === 'keys' ? all : all.slice(0, MOVES).map(([keys, label], i): Row => (grip === 'pads' ? [keys.map((k) => (k === '空白鍵' ? '跳' : k)), label]
    : [[GESTURES[i]], i === MOVES - 1 ? '跳躍；轉彎時，另一隻手指點也可以' : label]))
  return (
    <dl className="controls">
      {shown.map(([keys, label]) => (
        <div key={keys[0]}>
          <dt><Keys keys={keys} /></dt>
          <dd>{label}</dd>
        </div>
      ))}
    </dl>
  )
}
