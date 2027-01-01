import { useState } from 'react'
import { copyText } from '../copy'
import { cleanName, NAME_LENGTH, startOf, type Challenge } from '../game/challenge'
import type { Engine } from '../game/engine'
import { stopwatch } from './format'
import { address, messageFor, PHONE, sendToLine } from './invite'
import { useEscape } from './ready'
import { useShort } from './use-short'
import { say } from '../text'
import { Rich } from './Rich'

type Copied = 'all' | 'link' | 'failed'

/** 把最快的一趟傳給朋友：寫上名字，手機直接傳到 LINE，電腦複製訊息再貼到聊天軟體。 */
export function Share({ engine, run, rival, name }: { engine: Engine; run: Challenge; rival: Challenge | null; name: string }) {
  const [typed, setTyped] = useState(name)
  const [copied, setCopied] = useState<Copied | null>(null)
  useEscape(engine.closeShare)
  const site = address(), start = startOf(run, engine.place!)?.name
  const mine = { ...run, name: cleanName(typed) }, { short, waiting } = useShort(mine), { words, tail } = messageFor(mine, { site, short, start, beaten: rival })
  const message = `${words}\n${tail}`, line = PHONE && !!site
  const copy = async (what: 'all' | 'link') => setCopied(await copyText(what === 'all' ? message : tail) ? what : 'failed')
  return (
    <div className="veil">
      <form className="panel share" role="dialog" aria-label={say.common.dare} onSubmit={(e) => { e.preventDefault(); void copy('all') }}>
        <h2>{say.common.dare}</h2>
        <p><Rich text={site ? say.share.pitch : say.share.pitchPaste} with={{ time: <b>{stopwatch(run.time)}</b> }} /></p>
        <label>
          <span>{say.common.yourName}</span>
          <input
            value={typed} maxLength={NAME_LENGTH * 2} placeholder={say.common.friendsSee} autoComplete="off" autoFocus={!name}
            onChange={(e) => { setTyped(e.target.value); setCopied(null); engine.setName(e.target.value) }}
          />
        </label>
        {copied === 'failed' ? (
          <>
            <p className="bad" role="alert">{say.share.blocked}{engine.touch ? say.share.holdToCopy : say.share.keysToCopy}</p>
            <textarea readOnly value={message} rows={4} autoFocus onFocus={(e) => e.target.select()} />
          </>
        ) : <p className="message">{words}<span>{waiting ? `${site}…` : tail}</span></p>}
        <div className="actions">
          {line && <button className="primary" type="button" autoFocus={!!name} disabled={waiting} onClick={() => sendToLine(message)}>{say.common.toLine}</button>}
          <button className={line ? '' : 'primary'} type="submit" autoFocus={!line && !!name} disabled={waiting}>{copied !== 'all' ? say.share.copyMessage : line ? say.common.copied : say.common.copiedToFriend}</button>
          {site && <button type="button" disabled={waiting} onClick={() => void copy('link')}>{copied === 'link' ? say.common.copied : line ? say.share.copyLink : say.share.copyLinkOnly}</button>}
          <button type="button" onClick={engine.closeShare}>{say.common.close}</button>
        </div>
      </form>
    </div>
  )
}
