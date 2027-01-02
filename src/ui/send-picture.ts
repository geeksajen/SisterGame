import { PHONE } from './invite'
import { share } from '../track'

/** 把圖傳出去：手機直接打開分享選單；不行的話用 show 把圖放大，讓玩家自己存。要在按下去的當下呼叫，前面不能有 await。 */
export async function sendPicture({ file, url }: { file: File; url: string }, show: (url: string) => void) {
  share('picture', 'picture')
  if (!PHONE || !navigator.canShare?.({ files: [file] })) return show(url)
  try {
    await navigator.share({ files: [file] })
  } catch (error) {
    // 自己關掉分享選單不算失敗
    if ((error as Error).name !== 'AbortError') show(url)
  }
}
