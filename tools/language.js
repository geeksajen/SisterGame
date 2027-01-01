// 打開網頁時最先跑：選語言，寫在 <html> 的 lang（src/text/language.ts 讀它），再下載那種語言的字型。
// 選過的優先；沒選過就看手機或瀏覽器的語言，中文和日文以外都用英文。
// /ja/ 和 /en/ 直接打開是那個網址的語言。後面有接東西的是朋友傳來的連結，網址是朋友的語言，所以還是看自己的手機，
// 並且記下來，不然滑完以後重新載入會換成網址的語言。
(function (fonts) {
  var html = document.documentElement, kept = null
  try { kept = localStorage.getItem('avalanche-express/language') } catch (e) { /* 不能存的瀏覽器每次都看它的語言 */ }
  // 從舊網址搬過來的，照那邊用的語言
  var moved = /^#m=(zh|ja|en)\./.exec(location.hash)
  if (moved && !kept) {
    kept = moved[1]
    try { localStorage.setItem('avalanche-express/language', kept) } catch (e) { /* 不能存就算了 */ }
  }
  var id = /^(zh|ja|en)$/.test(kept) ? kept : (/^(zh|ja)/.exec((navigator.language || '').toLowerCase()) || ['en'])[0]
  if (id !== kept && /^(ja|en)$/.test(html.lang)) {
    if (location.hash.length < 2) id = html.lang
    else try { localStorage.setItem('avalanche-express/language', id) } catch (e) { /* 不能存就算了 */ }
  }
  html.lang = id === 'zh' ? 'zh-Hant' : id
  html.dataset.languages = ''
  fonts.forEach(function (href) {
    if ((href.indexOf('noto-jp') >= 0) === (id === 'zh')) return
    var link = document.createElement('link')
    link.rel = 'preload'
    link.as = 'font'
    link.type = 'font/woff2'
    link.crossOrigin = ''
    link.href = href
    document.head.appendChild(link)
  })
})(FONTS)
