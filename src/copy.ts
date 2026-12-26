/** 複製一段文字；瀏覽器不讓用剪貼簿時回傳 false。 */
export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // 聊天軟體內建的瀏覽器常常沒有剪貼簿功能，改用舊的方法
    const box = document.createElement('textarea')
    box.value = text
    box.style.cssText = 'position: fixed; opacity: 0'
    document.body.append(box)
    box.select()
    const done = document.execCommand('copy')
    box.remove()
    return done
  }
}
