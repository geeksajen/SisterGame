import { useEffect, useRef, useState } from 'react'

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
