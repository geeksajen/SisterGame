import type { ReactNode } from 'react'
import type { Challenge } from '../game/challenge'
import type { Engine } from '../game/engine'
import type { LessonState, LessonStep } from '../game/lesson'
import type { RideResult } from '../game/resort-mode'
import { RESORTS } from '../game/resorts'
import type { SaveData } from '../game/save'
import type { JumpMode } from '../game/skater'
import { clock } from './format'

/** key 是跳躍要按哪裡：空白鍵，或畫面上的「跳」 */
const TIPS: Record<LessonStep, (jump: JumpMode, key: string) => ReactNode> = {
  turn: () => <>按住 <kbd>←</kbd> 和 <kbd>→</kbd> 轉彎</>,
  brake: () => <>按住 <kbd>↓</kbd> 煞車</>,
  jump: (jump, key) => (jump === 'instant' ? <>按 <kbd>{key}</kbd> 跳起來</> : <>按住 <kbd>{key}</kbd> 再放開，跳起來</>),
  free: () => <>都學會了！想快一點就按 <kbd>↑</kbd></>,
}

/** 單手滑的說法，兩種跳法都是點一下 */
const THUMB_TIPS: Record<LessonStep, string> = {
  turn: '按住畫面，往左右滑就轉彎',
  brake: '按住往下滑，煞車',
  jump: '點一下畫面，跳起來',
  free: '都學會了！想快一點就按住往上滑',
}

/** 第一趟邊滑邊教的提示，下面的點是三招學會了幾招。 */
export function LessonTip({ lesson: { step, at, praised }, jumpMode, grip }: { lesson: LessonState; jumpMode: JumpMode; grip: Engine['grip'] }) {
  const learned = at + (praised ? 1 : 0)
  return (
    <div className={`card lesson ${praised ? 'praised' : ''}`} role="status" key={`${step}${praised}`}>
      <span>{praised ? '學會了！' : grip === 'thumb' ? THUMB_TIPS[step] : TIPS[step](jumpMode, grip === 'pads' ? '跳' : '空白鍵')}</span>
      <i>{[0, 1, 2].map((n) => <em key={n} className={n < learned ? 'done' : ''} />)}</i>
    </div>
  )
}

/** 第一次坐纜車時，介紹接下來可以做什麼。waiting 是先學再比的人還沒比的挑戰；hand 是單手滑時暫停鍵在哪一邊。 */
export function Welcome({ result, hotel, waiting, grip, hand, duels }: { result: RideResult; hotel?: string; waiting: Challenge | null; grip: Engine['grip']; hand: SaveData['hand']; duels: boolean }) {
  const touch = grip !== 'keys', corner = grip === 'pads' ? '左上角' : hand === 'right' ? '右下角' : '左下角'
  return (
    <section className="panel-dark report welcome" aria-label="第一趟完成">
      <header>
        <div><span>第一趟完成！</span><b>{clock(result.time)}</b></div>
        <p>你剛滑完{result.runs[0] ?? result.start}，<br />這是日本真實的滑道</p>
      </header>
      <ul>
        <li><b>到山上會自動接著滑</b>路口看路牌和標竿，綠色初級、紅色中級、黑色高級</li>
        {touch ? <li><b>點小地圖看整座山</b>滑到哪個纜車站，都可以搭上去</li>
          : <li><b>按 <kbd>M</kbd> 看整座山</b>滑到哪個纜車站，都可以按 <kbd>Enter</kbd> 搭上去</li>}
        {hotel && <li><b>山腳的橘色箭頭</b>是{hotel}，可以走進去</li>}
        <li><b>{touch ? `按${corner}的暫停，回主畫面` : <>按 <kbd>Esc</kbd> 回主畫面</>}</b>{waiting ? `接受${waiting.name}的挑戰` : `可以換成單板，還有另外 ${RESORTS.length - 1} 座雪場、${duels ? '即時對戰' : '競速練習'}和雪崩山路`}</li>
      </ul>
    </section>
  )
}
