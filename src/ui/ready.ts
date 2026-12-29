import { useCallback, useEffect, useRef, useState } from 'react'

/** Esc 只關閉打開的面板；搶在引擎之前攔下，才不會順便離開或解除暫停。 */
export function useEscape(onClose: () => void) {
  useEffect(() => {
    const close = (e: KeyboardEvent) => {
      if (e.code !== 'Escape') return
      e.stopPropagation()
      onClose()
    }
    addEventListener('keydown', close, true)
    return () => removeEventListener('keydown', close, true)
  }, [onClose])
}

/** 從下面滑上來的面板收起來要多久（毫秒），和 index.css 的 .tune.leaving 一樣 */
const SINK = 200
/** 面板滑上來、收起來。first 是打開時對準的按鈕：不能用 autoFocus，面板還在畫面外時，瀏覽器會為了露出按鈕先捲上去，就變成突然跳出來。 */
export function useSheet(onClose: () => void) {
  const first = useRef<HTMLButtonElement>(null), [leaving, setLeaving] = useState(false)
  useEffect(() => first.current?.focus({ preventScroll: true }), [])
  useEffect(() => {
    if (!leaving) return
    const id = setTimeout(onClose, SINK)
    return () => clearTimeout(id)
  }, [leaving, onClose])
  const close = useCallback(() => setLeaving(true), [])
  useEscape(close)
  return { first, leaving, close }
}

/** 跳躍鍵剛好也是按鈕的確認鍵，等手離開後才讓按鈕可以用，免得一結束立刻又開始。 */
export function useReady() {
  const first = useRef<HTMLButtonElement>(null)
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const id = setTimeout(() => setReady(true), 900)
    return () => clearTimeout(id)
  }, [])
  useEffect(() => { if (ready) first.current?.focus() }, [ready])
  return { first, ready }
}
