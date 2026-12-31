import { useState } from 'react'
import { useEscape } from './ready'
import { say } from '../text'

/** 不能直接傳圖的時候，把圖放大，讓玩家自己存或複製。 */
export function Picture({ url, name, touch, onClose }: { url: string; /** 存成檔案時叫什麼 */ name: string; touch: boolean; onClose: () => void }) {
  const [copied, setCopied] = useState<boolean | null>(null)
  useEscape(onClose)
  const copy = async () => {
    try {
      // 剪貼簿只收 PNG；先交出去再慢慢轉，Safari 才會答應
      const png = (async () => {
        const image = new Image(), sheet = document.createElement('canvas')
        image.src = url
        await image.decode()
        Object.assign(sheet, { width: image.width, height: image.height })
        sheet.getContext('2d')!.drawImage(image, 0, 0)
        return new Promise<Blob>((done, fail) => sheet.toBlob((blob) => (blob ? done(blob) : fail(new Error('做不出圖')))))
      })()
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })])
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }
  return (
    <div className="veil">
      <div className="panel picture" role="dialog" aria-label={say.picture.label}>
        <img src={url} alt={say.picture.alt} />
        <p role="status">{touch ? say.picture.hold : copied === false ? say.picture.blocked : say.picture.paste}</p>
        <div className="actions">
          {!touch && <button className="primary" autoFocus onClick={copy}>{copied ? say.common.copied : say.picture.copy}</button>}
          {!touch && <a className="save" href={url} download={name}>{say.picture.save}</a>}
          <button autoFocus={touch} onClick={onClose}>{say.common.close}</button>
        </div>
      </div>
    </div>
  )
}
