import { useState } from 'react'
import { copyText } from '../copy'
import { cleanName, isTogether, NAME_LENGTH, startOf, type Challenge } from '../game/challenge'
import type { Engine } from '../game/engine'
import { stopwatch } from './format'
import { address, darePage, messageFor, PHONE, sendToLine, togetherFor } from './invite'
import { useEscape } from './ready'
import { useShort } from './use-short'
import { say } from '../text'
import { Rich } from './Rich'
import { share } from '../track'

type Copied = 'all' | 'link' | 'failed'

/** 把最快的一趟傳給朋友，或揪朋友一起滑剛剛那一趟：寫上名字，手機直接傳到 LINE，電腦複製訊息再貼到聊天軟體。 */
export function Share({ engine, run, rival, name }: { engine: Engine; run: Challenge; rival: Challenge | null; name: string }) {
  const [typed, setTyped] = useState(name)
  const [copied, setCopied] = useState<Copied | null>(null)
  useEscape(engine.closeShare)
  const together = isTogether(run), site = address(together ? 'together' : darePage(run, rival)), title = together ? say.share.together : say.common.dare, start = startOf(run, engine.place!)?.name
  const mine = { ...run, name: cleanName(typed) }, { short, waiting } = useShort(mine), { words, tail } = together ? togetherFor(mine, engine.toured, { site, short }) : messageFor(mine, { site, short, start, beaten: rival })
  const message = `${words}\n${tail}`, line = PHONE && !!site
  const kind = together ? 'together' : 'dare'
  const copy = async (what: 'all' | 'link') => {
    share(kind, 'copy')
    setCopied(await copyText(what === 'all' ? message : tail) ? what : 'failed')
  }
  return (
    <div className="veil">
      <form className="panel share" role="dialog" aria-label={title} onSubmit={(e) => { e.preventDefault(); void copy('all') }}>
        <h2>{title}</h2>
        {together ? <p>{site ? say.share.togetherPitch : say.share.togetherPaste}</p> : <p><Rich text={site ? say.share.pitch : say.share.pitchPaste} with={{ time: <b>{stopwatch(run.time)}</b> }} /></p>}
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
          {line && <button className="primary" type="button" autoFocus={!!name} disabled={waiting} onClick={() => { share(kind, 'line'); sendToLine(message) }}>{say.common.toLine}</button>}
          <button className={line ? '' : 'primary'} type="submit" autoFocus={!line && !!name} disabled={waiting}>{copied !== 'all' ? say.share.copyMessage : line ? say.common.copied : say.common.copiedToFriend}</button>
          {site && <button type="button" disabled={waiting} onClick={() => void copy('link')}>{copied === 'link' ? say.common.copied : line ? say.share.copyLink : say.share.copyLinkOnly}</button>}
          <button type="button" onClick={engine.closeShare}>{say.common.close}</button>
        </div>
      </form>
    </div>
  )
}
