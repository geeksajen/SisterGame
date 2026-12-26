import type { Mode } from '../game/save'
import type { JumpMode } from '../game/skater'

/** 競速的左右和上下意思不一樣，空中也不做特技。 */
const gateRows = (jump: JumpMode): [string[], string][] => [
  [['←', '→'], '壓刃轉彎，按愈久彎愈小'],
  [['↑'], '蹲低，風阻減半'],
  [['↓'], '煞車，加左右是甩尾'],
  [['空白鍵'], jump === 'instant' ? '跳躍，按住跳更高' : '按住蓄力，放開跳躍'],
  [['R'], '重新出發'],
  [['C'], '看自己的正面'],
  [['M'], '開關聲音'],
  [['Esc'], '暫停'],
]
const rows = (jump: JumpMode, resort: boolean): [string[], string][] => [
  [['←', '→'], jump === 'instant' ? '轉向，空中按住轉體' : '轉向，空中轉體'],
  [['↑'], '加速，空中前空翻'],
  [['↓'], '煞車，空中後空翻'],
  [['空白鍵'], jump === 'instant' ? '跳躍，按住跳更高' : '按住蓄力，放開跳躍'],
  ...(resort ? [[['Enter'], '搭纜車、進出飯店'], [['M'], '大地圖'], [['R'], '卡住時回到滑道'], [['C'], '看自己的正面']] : [[['C'], '回頭看雪崩']]) as [string[], string][],
  [['Esc'], '暫停'],
]

/** 兩人比賽：兩組按鍵並排，做的事情一樣。 */
const duoRows = (jump: JumpMode): [string[], string[], string][] => [
  [['A', 'D'], ['←', '→'], '轉向'],
  [['W'], ['↑'], '加速'],
  [['S'], ['↓'], '煞車'],
  [['空白鍵'], ['Enter'], jump === 'instant' ? '跳躍，按住跳更高' : '按住蓄力，放開跳躍'],
]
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

export function Controls({ jumpMode, mode }: { jumpMode: JumpMode; mode: Mode }) {
  if (mode === 'duo') return <DuoControls jumpMode={jumpMode} />
  return (
    <dl className="controls">
      {(mode === 'gates' ? gateRows(jumpMode) : rows(jumpMode, mode === 'resort')).map(([keys, label]) => (
        <div key={keys[0]}>
          <dt><Keys keys={keys} /></dt>
          <dd>{label}</dd>
        </div>
      ))}
    </dl>
  )
}
