// 打開網頁時最先跑：選語言，寫在 <html> 的 lang（src/text/language.ts 讀它），再下載那種語言的字型。
// 選過的優先；沒選過就看手機或瀏覽器的語言，中文和日文以外都用英文。
(function (fonts) {
  var html = document.documentElement, kept = null
  try { kept = localStorage.getItem('avalanche-express/language') } catch (e) { /* 不能存的瀏覽器每次都看它的語言 */ }
  var id = /^(zh|ja|en)$/.test(kept) ? kept : (/^(zh|ja)/.exec((navigator.language || '').toLowerCase()) || ['en'])[0]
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
