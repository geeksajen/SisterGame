import { sportOf, type Sport } from '../game/carve'
import type { Engine } from '../game/engine'
import type { SaveData } from '../game/save'
import { say } from '../text'

/** 一排單選的小按鈕。named 會在前面寫出名稱，kind 是額外的樣式。 */
export function Pick<T extends string>({ name, legend, options, value, onPick, named = false, kind = 'sky' }: {
  name: string; legend: string; options: [T, string][]; value: T; onPick: (id: T) => void; named?: boolean; kind?: string
}) {
  return (
    <fieldset className={`players ${kind} ${named ? 'named' : ''}`} data-name={legend}>
      <legend>{legend}</legend>
      {options.map(([id, label]) => (
        <label key={id}><input type="radio" name={name} checked={value === id} onChange={() => onPick(id)} />{label}</label>
      ))}
    </fieldset>
  )
}

const SHORT: [Sport, string][] = [['ski', say.names.shortSports.ski], ['board', say.names.shortSports.board]]
/** 滑雙板還是單板，每種玩法都跟著換。 */
export const SportPick = ({ engine, save, kind }: { engine: Engine; save: SaveData; kind?: string }) => (
  <Pick name="sport" legend={say.common.ride} options={SHORT} value={sportOf(save.board)} onPick={engine.setSport} kind={kind} />
)
