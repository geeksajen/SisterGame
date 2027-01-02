import type { Ref } from 'react'
import type { Engine } from '../game/engine'
import { Icon } from './icons'
import { tapped } from './taps'
import { say } from '../text'

/** 左上角的首頁、右上角的設定。滑行、坐纜車、滑完和暫停都在同一個位置，不會跳來跳去。 */

const Home = () => <><Icon name="house" size={26} />{say.panels.home}</>
const Gear = () => <><Icon name="gear" size={26} />{say.common.settings}</>

/** 單手滑的時候只畫出來，不自己收手指：從這裡開始滑也要能轉彎，點一下才算。 */
export const DrawnEdges = ({ home, gear }: { home: Ref<HTMLDivElement>; gear: Ref<HTMLDivElement> }) => <>
  <div className="edge out" ref={home}><Home /></div>
  <div className="edge" ref={gear}><Gear /></div>
</>

// 不讓按鈕拿到焦點，空白鍵和 Enter 才不會又按到它
const quiet = { tabIndex: -1, onMouseDown: (e: { preventDefault: () => void }) => e.preventDefault() }

export const Edges = ({ engine }: { engine: Engine }) => <>
  <button className="edge out" {...quiet} {...tapped(engine.toMenu)}><Home /></button>
  <button className="edge" {...quiet} {...tapped(engine.adjust)}><Gear /></button>
</>
