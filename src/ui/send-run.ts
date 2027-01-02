import { copyText } from '../copy'
import type { Engine } from '../game/engine'
import type { Run } from '../game/resort'
import { share } from '../track'
import { address, PHONE, runMessage, sendToLine } from './invite'

/** 把一條雪道傳給朋友：手機直接打開 LINE 選人，電腦複製訊息。要在點下去的當下呼叫，瀏覽器才讓遊戲打開 LINE。 */
export function sendRun(engine: Engine, run: Run | null = engine.sharedRun) {
  if (!run) return
  const site = address('run'), message = runMessage(run.name, engine.place!.name, engine.inviteTo(run), site)
  engine.sentRun(run)
  share('run', PHONE && site ? 'line' : 'copy')
  if (PHONE && site) {
    engine.pause()
    sendToLine(message)
  } else void copyText(message).then((done) => engine.tell(done ? 'copied' : { message }))
}
