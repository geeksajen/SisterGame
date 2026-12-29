import type { Engine } from '../game/engine'
import { RESORTS, type ResortId } from '../game/resorts'
import type { SaveData } from '../game/save'
import { number } from './format'
import { portraitOf } from './portraits'

/** 雪場列表：選好要去哪一座，才開始載入。 */
export function ResortList({ engine, save }: { engine: Engine; save: SaveData }) {
  return (
    <main className="resorts">
      <header>
        <h1>選雪場</h1>
        <button className="secondary" onClick={engine.leaveResorts}>{engine.backToMap ? '回地圖' : '回主畫面'}</button>
      </header>
      <ul>
        {RESORTS.map((r) => (
          <li key={r.id}>
            <button autoFocus={r.id === save.resort} onClick={() => engine.chooseResort(r.id)}>
              <img src={portraitOf(r.id)} alt="" width="960" height="540" />
              <b>{r.name}</b>
              <span>{r.region}</span>
              <small>最大落差 {number(r.drop)} 公尺，{r.runs} 條滑道，{r.starts} 個起點</small>
            </button>
          </li>
        ))}
      </ul>
    </main>
  )
}

/** 下載不到雪場的資料時。 */
export const Stranded = () => (
  <p className="stranded" role="alert">下載不到雪場的資料，請檢查網路。<button onClick={() => location.reload()}>重新整理</button></p>
)

/** 準備雪場時蓋住整個視窗。 */
export function Loading({ id, progress, stranded }: { id: ResortId; progress: number; stranded: boolean }) {
  const { name } = RESORTS.find((r) => r.id === id)!
  return (
    <main className="loading">
      <img src={portraitOf(id)} alt="" />
      <section role="status">
        <h1>正在前往{name}</h1>
        {stranded ? <Stranded /> : <div className="bar"><i style={{ '--fill': progress.toFixed(3) } as React.CSSProperties} /></div>}
      </section>
    </main>
  )
}
