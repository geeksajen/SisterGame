import type { TouchEvent } from 'react'

/** 手指離開時偏出按鈕這麼多，還是算按到（像素） */
export const SLOP = 14

/** 滑行時的按鈕。另一隻手指正按著別的地方時，手機不會送出 click，所以手指離開按鈕就算按了。 */
export const tapped = (act: () => unknown) => ({
  onClick: () => { act() },
  onTouchEnd: (e: TouchEvent<HTMLElement>) => {
    const { clientX: x, clientY: y } = e.changedTouches[0], box = e.currentTarget.getBoundingClientRect()
    // 擋掉接著送來的 click，不然會按到剛換上來的畫面
    if (e.cancelable) e.preventDefault()
    const near = x > box.left - SLOP && x < box.right + SLOP && y > box.top - SLOP && y < box.bottom + SLOP
    // 按鈕裡的東西可能畫在框外，例如小地圖的提醒，按在上面也算
    if (near || e.currentTarget.contains(document.elementFromPoint(x, y))) act()
  },
})

/** 給整片都拿來玩的地方：擋掉 iPhone 長按時的放大鏡、點兩下放大，以及從螢幕邊緣滑回上一頁。 */
export function still(el: HTMLElement | null) {
  const stop = (e: Event) => { if (e.cancelable) e.preventDefault() }
  el?.addEventListener('touchstart', stop, { passive: false })
  return () => el?.removeEventListener('touchstart', stop)
}
