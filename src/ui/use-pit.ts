import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import type { Engine } from '../game/engine'

/** 打開的是哪一張說明卡片；關掉時焦點回到原本的按鈕。 */
export function useCard<T extends string>() {
  const opener = useRef<HTMLElement | null>(null), [card, setCard] = useState<T | null>(null)
  const toggle = (next: T) => {
    opener.current = document.activeElement as HTMLElement | null
    setCard(card === next ? null : next)
  }
  const close = useCallback(() => {
    setCard(null)
    opener.current?.focus()
  }, [])
  return { card, setCard, toggle, close }
}

/** 把拱門和人放進按鈕、雪板架沒有蓋住的地方。layout 變了就重新量。 */
export function usePit(engine: Engine, layout: string) {
  const root = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const measure = () => {
      const box = (name: string) => root.current?.querySelector(name)?.getBoundingClientRect()
      const back = box('.pit-top'), foot = box('.pit-foot'), bank = box('.pit-bank'), rack = box('.pit-foot > :is(.rack, .brief, .passes)'), paired = !!box('.waiting-friend')
      if (!root.current || !back || !foot || !bank) return
      const upright = innerWidth < innerHeight, room = innerWidth - 2 * (back.width + 14)
      const arch = engine.framePit({
        top: upright ? Math.max(4, back.top - 6) : 4, bottom: upright ? foot.top - 14 : bank.top - 8,
        // 橫的小視窗，人站在雪板架的右邊；旁邊還站著朋友的話，大視窗也要讓開
        left: upright || (innerWidth > 1000 && !paired) ? 0 : Math.max(0, (rack?.right ?? 0) - (paired ? 10 : 40)), right: innerWidth, widest: upright ? room : innerWidth * 0.34,
      })
      root.current.style.setProperty('--foot', `${Math.round(innerHeight - foot.top)}px`)
      root.current.style.setProperty('--bank', `${Math.round(bank.height)}px`)
      root.current.style.setProperty('--arch', `${Math.round(arch)}px`)
    }
    measure()
    const watch = new ResizeObserver(measure)
    watch.observe(root.current!)
    for (const part of root.current!.querySelectorAll('.pit-foot')) watch.observe(part)
    return () => watch.disconnect()
  }, [engine, layout])
  return root
}
