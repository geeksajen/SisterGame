const ROWS: [string[], string][] = [
  [['←', '→'], '轉向，空中轉體'],
  [['↑'], '加速，空中前空翻'],
  [['↓'], '煞車，空中後空翻'],
  [['空白鍵'], '按住蓄力，放開跳躍'],
  [['C'], '回頭看雪崩'],
  [['Esc'], '暫停'],
]

export function Controls() {
  return (
    <dl className="controls">
      {ROWS.map(([keys, label]) => (
        <div key={label}>
          <dt>{keys.map((k) => <kbd key={k}>{k}</kbd>)}</dt>
          <dd>{label}</dd>
        </div>
      ))}
    </dl>
  )
}
