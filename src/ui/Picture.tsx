import { useState } from 'react'
import { useEscape } from './ready'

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
      <div className="panel picture" role="dialog" aria-label="成績的圖">
        <img src={url} alt="要傳給朋友的成績" />
        <p role="status">{touch ? '長按圖片，就能儲存或傳給朋友' : copied === false ? '瀏覽器不讓遊戲複製，請改用存成圖片' : '複製後，在聊天室按 Ctrl+V 貼上'}</p>
        <div className="actions">
          {!touch && <button className="primary" autoFocus onClick={copy}>{copied ? '複製好了' : '複製圖片'}</button>}
          {!touch && <a className="save" href={url} download={name}>存成圖片</a>}
          <button autoFocus={touch} onClick={onClose}>關閉</button>
        </div>
      </div>
    </div>
  )
}
