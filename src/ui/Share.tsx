import { useState } from 'react'
import { copyText } from '../copy'
import { cleanName, NAME_LENGTH, startOf, type Challenge } from '../game/challenge'
import type { Engine } from '../game/engine'
import { stopwatch } from './format'
import { address, messageFor, PHONE, sendToLine } from './invite'
import { useEscape } from './ready'

type Copied = 'all' | 'link' | 'failed'

/** 把最快的一趟傳給朋友：寫上名字，手機直接傳到 LINE，電腦複製訊息再貼到聊天軟體。 */
export function Share({ engine, run, rival, name }: { engine: Engine; run: Challenge; rival: Challenge | null; name: string }) {
  const [typed, setTyped] = useState(name)
  const [copied, setCopied] = useState<Copied | null>(null)
  useEscape(engine.closeShare)
  const site = address(), start = startOf(run, engine.place!)?.name
  const { words, tail } = messageFor({ ...run, name: cleanName(typed) }, { site, start, beaten: rival, marks: engine.sharedMarks })
  const message = `${words}\n${tail}`, line = PHONE && !!site
  const copy = async (what: 'all' | 'link') => setCopied(await copyText(what === 'all' ? message : tail) ? what : 'failed')
  return (
    <div className="veil">
      <form className="panel share" role="dialog" aria-label="向朋友挑戰" onSubmit={(e) => { e.preventDefault(); void copy('all') }}>
        <h2>向朋友挑戰</h2>
        <p>朋友{site ? '打開連結' : '在遊戲裡貼上這段訊息'}，就能和你最快的 <b>{stopwatch(run.time)}</b> 比賽，還會看到你的影子一起滑。</p>
        <label>
          <span>你的名字</span>
          <input
            value={typed} maxLength={NAME_LENGTH * 2} placeholder="朋友會看到這個名字" autoComplete="off" autoFocus={!name}
            onChange={(e) => { setTyped(e.target.value); setCopied(null); engine.setName(e.target.value) }}
          />
        </label>
        {copied === 'failed' ? (
          <>
            <p className="bad" role="alert">瀏覽器不讓遊戲複製。{engine.touch ? '請長按下面的文字，全選後拷貝。' : '請在下面按 Ctrl+A 全選，再按 Ctrl+C。'}</p>
            <textarea readOnly value={message} rows={4} autoFocus onFocus={(e) => e.target.select()} />
          </>
        ) : <p className="message">{words}<span>{tail}</span></p>}
        <div className="actions">
          {line && <button className="primary" type="button" autoFocus={!!name} onClick={() => sendToLine(message)}>傳到 LINE</button>}
          <button className={line ? '' : 'primary'} type="submit" autoFocus={!line && !!name}>{copied !== 'all' ? '複製訊息' : line ? '複製好了' : '複製好了，貼給朋友吧'}</button>
          {site && <button type="button" onClick={() => void copy('link')}>{copied === 'link' ? '複製好了' : line ? '複製連結' : '只複製連結'}</button>}
          <button type="button" onClick={engine.closeShare}>關閉</button>
        </div>
      </form>
    </div>
  )
}
