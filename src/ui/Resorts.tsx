import type { Engine } from '../game/engine'
import { RESORTS, type ResortId } from '../game/resorts'
import type { SaveData } from '../game/save'
import { number } from './format'
import { portraitOf } from './portraits'
import { say } from '../text'

/** 雪場列表：選好要去哪一座，才開始載入。 */
export function ResortList({ engine, save }: { engine: Engine; save: SaveData }) {
  return (
    <main className="resorts">
      <header>
        <h1>{say.resorts.pick}</h1>
        <button className="secondary" onClick={engine.leaveResorts}>{engine.backToMap ? say.resorts.toMap : say.common.home}</button>
      </header>
      <ul>
        {RESORTS.map((r) => (
          <li key={r.id}>
            <button autoFocus={r.id === save.resort} onClick={() => engine.chooseResort(r.id)}>
              <img src={portraitOf(r.id)} alt="" width="960" height="540" />
              <b>{r.name}</b>
              <span>{r.region}</span>
              <small>{say.resorts.about(number(r.drop), r.runs, r.starts)}</small>
            </button>
          </li>
        ))}
      </ul>
    </main>
  )
}

/** 下載不到雪場的資料時。 */
export const Stranded = () => (
  <p className="stranded" role="alert">{say.resorts.stranded}<button onClick={() => location.reload()}>{say.resorts.reload}</button></p>
)

/** 要去的雪場下載不到，蓋住整個視窗。 */
export function StrandedAt({ id }: { id: ResortId }) {
  return (
    <main className="loading">
      <img src={portraitOf(id)} alt="" />
      <section>
        <h1>{say.resorts.cannotGo(RESORTS.find((r) => r.id === id)!.name)}</h1>
        <Stranded />
      </section>
    </main>
  )
}
