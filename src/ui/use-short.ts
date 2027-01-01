import { useEffect, useRef, useState } from 'react'
import { DEPOT, stow } from '../depot'
import { writeChallenge, type Challenge } from '../game/challenge'
import { address } from './invite'

/** 分享時最多等短網址幾毫秒，過了就先讓人傳長的 */
const LONG_ENOUGH = 3000
/** 名字打到一半先不存，停下來這麼久才存（毫秒） */
const TYPING = 600

/**
 * 分享畫面打開時就把這一趟存起來，按下去才能馬上傳（iPhone 要在點擊的當下打開 LINE，不能等）。
 * short 是代號，空字串就是用長的；waiting 是還在等。
 */
export function useShort(run: Challenge | null) {
  const code = run && DEPOT && address() ? writeChallenge(run) : ''
  const [got, setGot] = useState({ code: '', short: '' }), before = useRef(false)
  useEffect(() => {
    if (!code) return
    let here = true
    const wait = before.current ? TYPING : 0, done = (short: string) => { if (here) setGot({ code, short }) }
    const begin = setTimeout(() => {
      before.current = true
      void stow(code).then(done)
    }, wait)
    const enough = setTimeout(() => done(''), wait + LONG_ENOUGH)
    return () => {
      here = false
      clearTimeout(begin)
      clearTimeout(enough)
    }
  }, [code])
  return got.code === code ? { short: got.short, waiting: false } : { short: '', waiting: true }
}
