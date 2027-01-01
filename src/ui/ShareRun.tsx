import { useEffect, useState, type ReactNode, type Ref } from 'react'
import { createPortal } from 'react-dom'
import type { Engine, Notice } from '../game/engine'
import type { Run } from '../game/resort'
import { LEVEL_NAMES } from './format'
import { Icon } from './icons'
import { useEscape } from './ready'
import { sendRun } from './send-run'
import { tapped } from './taps'
import { say } from '../text'

/** 路牌上緣的雪，跟著文字的寬度拉長 */
const Snow = () => (
  <svg className="snow" aria-hidden="true" viewBox="0 0 122 22" preserveAspectRatio="none">
    <path d="M3 15C5 3 16 2 26 4C38 0 50 2 58 5C70 1 78 2 82 6C92 2 104 1 112 5C120 6 122 14 119 18C110 21 106 14 97 15C86 20 78 14 70 14C62 13 58 20 48 16C40 13 24 21 15 18C8 16 5 20 3 15Z" />
  </svg>
)
/** 積雪的路牌。文字是真的字，換成別的語言時框會跟著變長。 */
export const Face = ({ children }: { children: ReactNode }) => <><Snow /><span>{children}</span><Icon name="send" size={20} /></>
const WORDS = say.share.together

/** 單手滑時的路牌，只畫出來：點一下還是要轉彎由 Thumb 分辨。 */
export const DrawnSign = ({ ref }: { ref: Ref<HTMLDivElement> }) => <div className="snow-sign beside" ref={ref}><Face>{WORDS}</Face></div>
/** 點了就揪朋友來滑剛剛那一段的路牌：按鈕操作時在暫停鍵下面，用鍵盤時在左上角，也可以按 F。 */
export const SignButton = ({ engine, where }: { engine: Engine; where: 'under' | 'corner' }) => (
  <button className={`snow-sign ${where}`} tabIndex={-1} {...tapped(engine.inviteAlong)}><Face>{where === 'corner' && <kbd>F</kbd>}{WORDS}</Face></button>
)
/** 包著雪霧、忽大忽小的紅點 */
export const Frost = () => <em className="frost" aria-hidden="true" />

/** 有好幾條雪道時，先選要分享哪一條；只有一條就直接分享。 */
export function ShareStart({ engine, runs }: { engine: Engine; runs: Run[] }) {
  const [open, setOpen] = useState(false)
  if (!runs.length) return null
  return (
    <>
      <button className="secondary" aria-haspopup={runs.length > 1 ? 'dialog' : undefined} onClick={() => (runs.length > 1 ? setOpen(true) : sendRun(engine, runs[0]))}>{say.share.here}</button>
      {open && <Which engine={engine} runs={runs} onClose={() => setOpen(false)} />}
    </>
  )
}
function Which({ engine, runs, onClose }: { engine: Engine; runs: Run[]; onClose: () => void }) {
  useEscape(onClose)
  // 按鈕在會捲動的面板裡，視窗要放到最外面才不會被擋住
  return createPortal(
    <div className="veil">
      <div className="panel pick-run" role="dialog" aria-modal="true" aria-label={say.share.whichRun}>
        <h2>{say.share.which}</h2>
        {runs.map((run, i) => (
          <button key={run.id} className={run.level} autoFocus={!i} onClick={() => { sendRun(engine, run); onClose() }}>{run.name}<small>{LEVEL_NAMES[run.level]}</small><Icon name="send" size={20} /></button>
        ))}
        <div className="actions"><button onClick={onClose}>{say.common.cancel}</button></div>
      </div>
    </div>,
    document.body,
  )
}

/** 複製好了留幾秒 */
const READ = 3000
/** 電腦複製好以後說一聲；瀏覽器不讓複製，就把訊息放出來自己選。 */
export function Told({ engine, notice }: { engine: Engine; notice: Notice }) {
  const copied = notice === 'copied', close = () => engine.tell(null)
  useEscape(close)
  useEffect(() => {
    if (!copied) return
    const id = setTimeout(() => engine.tell(null), READ)
    return () => clearTimeout(id)
  }, [copied, engine])
  if (notice === 'copied') return <p className="told" role="status">{say.common.copiedToFriend}</p>
  return (
    <div className="veil">
      <div className="panel share" role="dialog" aria-modal="true" aria-label={say.share.toFriend}>
        <h2>{say.share.toFriend}</h2>
        <p className="bad" role="alert">{say.share.blocked}{engine.touch ? say.share.holdToCopy : say.share.keysToCopy}</p>
        <textarea readOnly value={notice.message} rows={3} autoFocus onFocus={(e) => e.target.select()} />
        <div className="actions"><button className="primary" onClick={close}>{say.common.close}</button></div>
      </div>
    </div>
  )
}
