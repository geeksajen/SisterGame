import type { ReactNode } from 'react'
import type { Challenge } from '../game/challenge'
import type { Engine } from '../game/engine'
import type { LessonState, LessonStep } from '../game/lesson'
import type { RideResult } from '../game/resort-mode'
import { RESORTS } from '../game/resorts'
import type { SaveData } from '../game/save'
import type { JumpMode } from '../game/skater'
import ning from './faces/ning.webp'
import { clock } from './format'
import { say } from '../text'
import { Rich } from './Rich'

/** key 是跳躍要按哪裡：空白鍵，或畫面上的「跳」 */
const TIPS: Record<LessonStep, (jump: JumpMode, key: string) => ReactNode> = {
  turn: () => <Rich text={say.lesson.turn} />,
  brake: () => <Rich text={say.lesson.brake} />,
  jump: (jump, key) => <Rich text={jump === 'instant' ? say.lesson.jump : say.lesson.chargedJump} with={{ key: <kbd>{key}</kbd> }} />,
  free: () => <Rich text={say.lesson.free} />,
}

/** 單手滑的說法，兩種跳法都是點一下 */
const THUMB_TIPS: Record<LessonStep, string> = say.lesson.thumb

/** 第一趟邊滑邊教的提示，是小甯在說話；下面的點是三招學會了幾招。 */
export function LessonTip({ lesson: { step, at, praised }, jumpMode, grip }: { lesson: LessonState; jumpMode: JumpMode; grip: Engine['grip'] }) {
  const learned = at + (praised ? 1 : 0)
  return (
    <div className={`card lesson ${praised ? 'praised' : ''}`} role="status" key={`${step}${praised}`}>
      <img src={ning} alt="" />
      <span>{praised ? say.lesson.learned : grip === 'thumb' ? THUMB_TIPS[step] : TIPS[step](jumpMode, grip === 'pads' ? say.common.jumpKey : say.common.space)}</span>
      <i>{[0, 1, 2].map((n) => <em key={n} className={n < learned ? 'done' : ''} />)}</i>
    </div>
  )
}

/** 第一次坐纜車時，介紹接下來可以做什麼。waiting 是先學再比的人還沒比的挑戰；hand 是單手滑時暫停鍵在哪一邊。 */
export function Welcome({ result, hotel, waiting, grip, hand, duels }: { result: RideResult; hotel?: string; waiting: Challenge | null; grip: Engine['grip']; hand: SaveData['hand']; duels: boolean }) {
  const touch = grip !== 'keys', pauseAt = say.lesson.pauseAt[grip === 'pads' ? 'pads' : hand]
  return (
    <section className="panel-dark report welcome" aria-label={say.lesson.firstDone}>
      <header>
        <div><span>{say.lesson.firstDoneTitle}</span><b>{clock(result.time)}</b></div>
        <p><Rich text={say.lesson.justDone} with={{ run: result.runs[0] ?? result.start, line: <br /> }} /></p>
      </header>
      <ul>
        <li><Rich text={say.lesson.goesOn} /></li>
        {touch ? <li><Rich text={say.lesson.tapMap} /></li>
          : <li><Rich text={say.lesson.pressMap} with={{ keys: <b><Rich text={say.lesson.mapKey} /></b> }} /></li>}
        {hotel && <li><Rich text={say.lesson.hotel} with={{ hotel }} /></li>}
        <li><b>{touch ? pauseAt : <Rich text={say.lesson.escKey} />}</b>{waiting ? say.lesson.acceptDare(waiting.name) : say.lesson.whatElse(RESORTS.length - 1, duels)}</li>
      </ul>
    </section>
  )
}
