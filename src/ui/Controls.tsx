import { findBoard, type Board, type BoardId } from '../game/carve'
import type { Engine } from '../game/engine'
import type { Mode } from '../game/save'
import type { JumpMode } from '../game/skater'
import { say } from '../text'

type Row = [string[], string]
const RESORT: Row[] = [[['Enter'], say.controls.lift], [['M'], say.controls.map], [['F'], say.share.together], [['R'], say.controls.unstick], [['C'], say.controls.face]]

/** 下面兩份的前幾項是滑行的動作：左右、上、下、跳 */
const MOVES = 4

/** 空中的動作兩種滑法都一樣 */
const leap = (jump: JumpMode) => (jump === 'instant' ? say.controls.jump : say.controls.chargedJump)

/** 競速的左右和上下意思不一樣。 */
const raceRows = (jump: JumpMode, { sport }: Board): Row[] => [
  [['←', '→'], say.controls.carve],
  [['↑'], say.controls.tuck],
  [['↓'], sport === 'board' ? say.controls.brakeBoard : say.controls.brakeSki],
  [[say.common.space], leap(jump)],
  [['R'], say.controls.restart], [['C'], say.controls.face], [['M'], say.controls.sound],
  [['Esc'], say.controls.pause],
]
const rows = (jump: JumpMode, resort: boolean): Row[] => [
  [['←', '→'], say.controls.turn],
  [['↑'], say.controls.boost],
  [['↓'], say.controls.brake],
  [[say.common.space], leap(jump)],
  ...(resort ? RESORT : [[['C'], say.controls.lookBack]] as Row[]),
  [['Esc'], say.controls.pause],
]

/** 兩人比賽：兩組按鍵並排，做的事情一樣。 */
const duoRows = (jump: JumpMode): [string[], string[], string][] => [
  [['A', 'D'], ['←', '→'], say.controls.turn],
  [['W'], ['↑'], say.controls.boost],
  [['S'], ['↓'], say.controls.brake],
  [[say.common.space], ['Enter'], leap(jump)],
]
/** 單手滑時，前幾項動作各是什麼手勢 */
const GESTURES = say.controls.gestures

const Keys = ({ keys }: { keys: string[] }) => <>{keys.map((k) => <kbd key={k}>{k}</kbd>)}</>

function DuoControls({ jumpMode }: { jumpMode: JumpMode }) {
  return (
    <table className="controls duo">
      <thead><tr><th>{say.controls.playerLeft}</th><th>{say.controls.playerRight}</th><td /></tr></thead>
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
  const shown = grip === 'keys' ? all : all.slice(0, MOVES).map(([keys, label], i): Row => (grip === 'pads' ? [keys.map((k) => (k === say.common.space ? say.common.jumpKey : k)), label]
    : [[GESTURES[i]], i === MOVES - 1 ? say.controls.thumbJump : label]))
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
