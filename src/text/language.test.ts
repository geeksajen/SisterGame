import { runInNewContext } from 'node:vm'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { pageOf } from '../../tools/web-build'
import { pageIn } from './language'

const SITE = 'https://example.com/snow/'

/** 打開網頁時選到的語言，以及之後記住的。page 是 <html> 原本的 lang。 */
function open({ page = 'zh-Hant', phone = 'zh-TW', kept = null as string | null, hash = '' } = {}) {
  const html = { lang: page, dataset: {} }, store = { kept }
  runInNewContext(readFileSync('tools/language.js', 'utf8').replace('FONTS', '[]'), {
    document: { documentElement: html }, navigator: { language: phone }, location: { hash },
    localStorage: { getItem: () => store.kept, setItem: (_: string, id: string) => { store.kept = id } },
  })
  return { lang: html.lang.slice(0, 2), kept: store.kept }
}

describe('打開時用哪種語言', () => {
  it('原本的網址看手機的語言，中文和日文以外是英文', () => {
    expect(open({ phone: 'zh-HK' }).lang).toBe('zh')
    expect(open({ phone: 'ja-JP' }).lang).toBe('ja')
    expect(open({ phone: 'ko-KR' }).lang).toBe('en')
  })
  it('直接打開 ja/ 是日文，選過的語言最優先', () => {
    expect(open({ page: 'ja' })).toEqual({ lang: 'ja', kept: null })
    expect(open({ page: 'ja', kept: 'en' }).lang).toBe('en')
  })
  it('朋友傳來的連結看自己的手機，之後重新載入也一樣', () => {
    const first = open({ page: 'ja', hash: '#r=abc' })
    expect(first.lang).toBe('zh')
    expect(open({ page: 'ja', kept: first.kept }).lang).toBe('zh')
  })
  it('從舊網址搬過來時照那邊的語言，這裡選過的還是優先', () => {
    expect(open({ hash: '#m=ja.zabc' })).toEqual({ lang: 'ja', kept: 'ja' })
    expect(open({ hash: '#m=ja.zabc#d=xyz', kept: 'en' })).toEqual({ lang: 'en', kept: 'en' })
  })
})

describe('每種語言的網址', () => {
  it('傳給朋友的是自己的語言的那一頁，不管現在在哪一頁', () => {
    for (const here of [SITE, `${SITE}ja/`, `${SITE}en/index.html`]) {
      expect(pageIn(here, 'zh')).toBe(SITE)
      expect(pageIn(here, 'ja')).toBe(`${SITE}ja/`)
      expect(pageIn(here, 'en')).toBe(`${SITE}en/`)
    }
    expect(pageIn('', 'ja')).toBe('')
  })
  it('標題、說明和預覽圖都換了語言', () => {
    const tags = ['og:url', 'og:image', 'og:image:alt'].map((name) => `<meta property="${name}" content="舊的">`).join('')
    const html = readFileSync('index.html', 'utf8').replace('</head>', `${tags}</head>`)
    for (const id of ['ja', 'en'] as const) {
      const page = pageOf(html, id, SITE), head = page.slice(0, page.indexOf('</head>'))
      expect(head).toContain(`<html lang="${id}">`)
      expect(head).toContain(`content="${SITE}${id}/"`)
      expect(head).toContain(`share-${id}.jpg?v=`)
      expect(head).not.toMatch(/雪崩快遞|舊的|滑雪/)
    }
  })
})
