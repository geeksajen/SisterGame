import type { Engine } from '../game/engine'
import type { SaveData } from '../game/save'
import { Controls } from './Controls'
import { number } from './format'

const WAYS = [
  { mode: 'solo', name: '1 人送貨', go: '出發送貨', about: '雪崩來了，包裹還是要準時送到。穿過金色投遞圈送貨，別讓身後的雪牆追上你。' },
  { mode: 'duo', name: '2 人比賽', go: '開始比賽', about: '左右各一個畫面，先滑到 2000 公尺的人贏。送貨和特技會補充加速，被雪崩追上會被埋住一下。' },
] as const

/** 雪崩山路的入口。兩個人比賽要用鍵盤，用手指玩時不列出來。 */
export function Road({ engine, save }: { engine: Engine; save: SaveData }) {
  const way = WAYS.find((w) => w.mode === save.mode) ?? WAYS[0], { touch } = engine
  return (
    <main className="menu">
      <section className="intro">
        <h1>雪崩山路</h1>
        {!touch && (
          <fieldset className="players">
            <legend>玩法</legend>
            {WAYS.map((w) => (
              <label key={w.mode}>
                <input type="radio" name="mode" checked={w === way} onChange={() => engine.setMode(w.mode)} />
                {w.name}
              </label>
            ))}
          </fieldset>
        )}
        <p>{way.about}</p>
        <div className="start">
          <button className="primary" autoFocus onClick={engine.start}>{way.go}</button>
          <button className="secondary" onClick={engine.toMenu}>回主畫面</button>
        </div>
        {way.mode === 'solo' && <p className="best">
          {save.best > 0
            ? <>最高得分 <b>{number(save.best)}</b>，最遠 <b>{number(save.bestDistance)}</b> 公尺</>
            : '還沒有紀錄，滑出你的第一趟吧'}
        </p>}
        <Controls jumpMode={save.jumpMode} mode={way.mode} handling="easy" board={save.board} grip={engine.grip} />
      </section>
    </main>
  )
}
