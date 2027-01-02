import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import fonteditor, { type FontEditor } from 'fonteditor-core'
import type { Plugin } from 'vite'
import { tightResort } from '../src/game/resorts/tight'
import { PAGES as SCENES, pageIn, type Page } from '../src/page'
import WORDS from './pages.json'

/** 打包時用的 Vite 外掛：讓第一次打開要下載的東西愈少愈好。 */

/** 不是中文版要用的文字檔 */
const FOREIGN = /^text\/(places-)?(ja|en)\.ts$/
/**
 * 遊戲裡會顯示的字：程式、雪場檔和 index.html 裡出現過的都算，不含註解和測試；英數和半形符號全留。
 * 日文的字型（日文版和英文版用）只看那兩種語言的文字，以及雪場檔裡的日文名稱。
 */
function lettersIn(root: string, japanese: boolean) {
  const used = new Set<number>()
  const files = readdirSync(path.join(root, 'src'), { recursive: true, encoding: 'utf8' }).map((f) => f.replaceAll('\\', '/'))
    .filter((f) => /\.(tsx?|json)$/.test(f) && !/(\.test|-bot)\.ts$/.test(f) && (japanese ? FOREIGN.test(f) || /^(text\/opening|ui\/About|game\/rooms)\.tsx?$/.test(f) : !FOREIGN.test(f))).map((f) => path.join('src', f))
  for (const file of ['index.html', ...files]) {
    const text = readFileSync(path.join(root, file), 'utf8')
    const shown = /\.tsx?$/.test(file) ? text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '') : text
    // 雪道的名稱是用中文找的，日文的字型用不到
    for (const c of japanese ? shown.replace(/^ {2}'[^']+': (?=['"])/gm, '') : shown) used.add(c.codePointAt(0)!)
  }
  if (japanese) {
    const dir = path.join(root, 'src/game/resorts')
    for (const file of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
      for (const [, ja] of readFileSync(path.join(dir, file), 'utf8').matchAll(/"ja":"([^"]*)"/g)) for (const c of ja) used.add(c.codePointAt(0)!)
    }
  }
  for (let code = 0x20; code < 0x7f; code++) used.add(code)
  return [...used].filter((code) => code >= 0x20)
}

/** 原本的字型每種粗細切成一百多段，用到的字散在二十幾段裡；把那些字抽出來合成一個檔案。 */
function slim(dir: string, weight: string, letters: number[]) {
  const css = readFileSync(path.join(dir, `${weight}.css`), 'utf8')
  const slices = [...css.matchAll(/url\(\.\/files\/([^)]+\.woff2)\)[^;]*;\s*unicode-range: ([^;]+);/g)].map(([, file, range]) => ({
    file, ranges: range.split(',').map((r) => r.trim().slice(2).split('-').map((hex) => parseInt(hex, 16))),
  }))
  const wanted = new Map<string, number[]>()
  for (const code of letters) {
    // 重複的範圍以後面的為準，和瀏覽器一樣
    const slice = slices.findLast((s) => s.ranges.some(([from, to = from]) => code >= from && code <= to))
    if (slice) wanted.set(slice.file, [...(wanted.get(slice.file) ?? []), code])
  }
  let font: FontEditor.Font | null = null
  for (const [file, subset] of wanted) {
    const part = fonteditor.Font.create(readFileSync(path.join(dir, 'files', file)), { type: 'woff2', subset })
    if (!font) font = part
    else font.merge(part, { scale: 1 })
  }
  return font!.write({ type: 'woff2', toBuffer: true })
}

/** 加上 LANGUAGES=1 打包或開發，才能換成日文和英文；公開的網頁版有加（pages.yml） */
const MANY = process.env.LANGUAGES === '1'
/** 選語言的程式，直接寫進 index.html，比什麼都先跑 */
const languageScript = (fonts: string[]) => readFileSync(path.join(import.meta.dirname, 'language.js'), 'utf8').replace(/^\/\/.*\n/gm, '').replace('FONTS', JSON.stringify(fonts))
/** 開發時也要能換語言。 */
export const chooseLanguages = (): Plugin => ({
  name: 'choose-languages',
  apply: 'serve',
  transformIndexHtml: () => (MANY ? [{ tag: 'script', children: languageScript([]), injectTo: 'head-prepend' }] : []),
})

/** 玩家自己打的字（例如名字）不在裡面時，會用系統的字型顯示。preload 是和程式一起先下載，介面出現時文字才不會閃一下。 */
export function slimFonts(preload: boolean): Plugin {
  let root = ''
  return {
    name: 'slim-fonts',
    apply: 'build',
    enforce: 'pre',
    configResolved(config) { root = config.root },
    async load(id) {
      const found = /@fontsource\/noto-sans-(tc|jp)\/(\d+)\.css$/.exec(id.replaceAll('\\', '/'))
      if (!found) return null
      const [, script, weight] = found
      await fonteditor.woff2.init()
      const made = path.join(root, 'node_modules/.cache/fonts', `noto-${script}-${weight}.woff2`)
      mkdirSync(path.dirname(made), { recursive: true })
      writeFileSync(made, slim(path.dirname(id), weight, lettersIn(root, script === 'jp')))
      const url = path.relative(path.dirname(id), made).replaceAll('\\', '/')
      return `@font-face { font-family: 'Noto Sans ${script.toUpperCase()}'; font-weight: ${weight}; font-display: swap; src: url(${url}) format('woff2'); }`
    },
    transformIndexHtml: {
      order: 'post',
      handler: (_, { bundle }) => {
        const files = Object.keys(preload && bundle ? bundle : {}).filter((file) => file.endsWith('.woff2'))
        if (MANY) return [{ tag: 'script', children: languageScript(files.map((file) => `./${file}`)), injectTo: 'head-prepend' }]
        return files.filter((file) => file.includes('noto-tc')).map((file) => ({ tag: 'link', attrs: { rel: 'preload', as: 'font', type: 'font/woff2', crossorigin: '', href: `./${file}` }, injectTo: 'head' }))
      },
    },
  }
}

/** 遊戲要下載的雪場檔換成比較小的寫法，山的樣子完全一樣。給人下載的原檔（openFiles）不變。 */
export function tightResorts(): Plugin {
  return {
    name: 'tight-resorts',
    apply: 'build',
    enforce: 'pre',
    transform(code, id) {
      if (!/\/src\/game\/resorts\/\w+\.json$/.test(id.replaceAll('\\', '/'))) return
      return { code: JSON.stringify(tightResort(JSON.parse(code))), map: null }
    },
  }
}

/** 遊戲的程式要等文字下載好才跑，所以網頁一打開就先下載，不用排隊。 */
export const preloadGame = (): Plugin => ({
  name: 'preload-game',
  apply: 'build',
  transformIndexHtml: {
    order: 'post',
    handler: (_, { bundle }) => Object.values(bundle ?? {}).flatMap((file) => (file.type === 'chunk' && file.isDynamicEntry && file.name === 'play'
      ? [{ tag: 'link', attrs: { rel: 'modulepreload', crossorigin: '', href: `./${file.fileName}` }, injectTo: 'head' as const }] : [])),
  },
})

/**
 * 公開時授權要求附上的檔案。雪場檔用到 OpenStreetMap 的資料，要讓人拿得到做好的資料庫，所以原檔也放一份；
 * licenses.txt 是打包進來的每個套件的授權全文。
 */
export function openFiles(): Plugin {
  let root = ''
  return {
    name: 'open-files',
    apply: 'build',
    configResolved(config) { root = config.root },
    generateBundle() {
      const dir = path.join(root, 'src/game/resorts')
      for (const file of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
        this.emitFile({ type: 'asset', fileName: `data/${file}`, source: readFileSync(path.join(dir, file)) })
      }
      const packages = new Set([...this.getModuleIds()].map((id) => /node_modules\/((?:@[^/]+\/)?[^/]+)\//.exec(id.replaceAll('\\', '/'))?.[1]))
      const texts = [...packages].filter((name) => name !== undefined).sort().map((name) => {
        // Firebase 的套件只寫了用 Apache 2.0，沒有附全文
        if (/^(@firebase\/|firebase$)/.test(name)) return `${name}\n\nCopyright Google LLC\n\n${readFileSync(path.join(root, 'tools/licenses/apache-2.0.txt'), 'utf8').trim()}\n`
        const home = path.join(root, 'node_modules', name), file = readdirSync(home).find((f) => /^licen[cs]e/i.test(f))
        if (!file) throw new Error(`${name} 沒有授權檔`)
        return `${name}\n\n${readFileSync(path.join(home, file), 'utf8').trim()}\n`
      })
      this.emitFile({ type: 'asset', fileName: 'licenses.txt', source: texts.join(`\n${'-'.repeat(60)}\n\n`) })
    },
  }
}

/** 在 index.html 寫下打包的時間當作版本，已經打開的遊戲靠它知道有沒有新版（src/update.ts）。 */
export const stampVersion = (): Plugin => ({
  name: 'stamp-version',
  apply: 'build',
  transformIndexHtml: () => [{ tag: 'meta', attrs: { name: 'version', content: new Date().toISOString() }, injectTo: 'head' }],
})

/** 圖的內容換了，網址就跟著換，聊天軟體才不會一直拿以前記住的那張。 */
const stamp = (file: string) => createHash('sha256').update(readFileSync(file)).digest('hex').slice(0, 8)

const pictureOf = (site: string, file: string) => `${site}${file}?v=${stamp(path.join(import.meta.dirname, '../public', file))}`

/** 網頁的圖示換了，瀏覽器才會重新拿。 */
export const freshIcons = (): Plugin => ({
  name: 'fresh-icons',
  apply: 'build',
  transformIndexHtml: (html) => html.replace(/href="\.\/([\w-]+\.png)"/g, (_, file: string) => `href="./${file}?v=${stamp(path.join(import.meta.dirname, '../public', file))}"`),
})

/** 把網址貼到聊天軟體時的預覽圖。規定要寫完整的網址，所以還沒有填 site 時就沒有圖。標題和說明寫在 index.html。 */
export const shareCard = (site: string): Plugin => ({
  name: 'share-card',
  transformIndexHtml: () => (site ? [['og:url', site], ['og:image', pictureOf(site, 'share.jpg')], ['og:image:alt', '雪崩快遞：滑單板的人正在過旗門'], ['og:image:width', '1200'], ['og:image:height', '630']] : [])
    .map(([property, content]) => ({ tag: 'meta', attrs: { property, content }, injectTo: 'head' as const }))
    .concat(site ? [{ tag: 'meta', attrs: { property: 'twitter:card', content: 'summary_large_image' }, injectTo: 'head' as const }] : []),
})

/**
 * 日文和英文各有一個網址：ja/ 和 en/；六種分享也各有一個，例如 dare/、ja/dare/（src/page.ts）。內容和 index.html 一樣，只換標題、說明和預覽圖（文字在 pages.json）。
 * 聊天軟體不會執行遊戲，只讀網頁裡寫好的字，所以要分開。<base> 讓其他檔案都還是從最上面那一層拿，不用放好幾份。
 */
export function scenePages(site: string): Plugin {
  let out = ''
  return {
    name: 'scene-pages',
    apply: 'build',
    configResolved(config) { out = path.resolve(config.root, config.build.outDir) },
    transformIndexHtml: () => (MANY && site ? [['zh-Hant', ''], ['ja', 'ja/'], ['en', 'en/'], ['x-default', 'en/']] : [])
      .map(([hreflang, page]) => ({ tag: 'link', attrs: { rel: 'alternate', hreflang, href: site + page }, injectTo: 'head' as const })),
    closeBundle() {
      const root = path.join(out, 'index.html')
      if (!existsSync(root)) return
      const html = readFileSync(root, 'utf8')
      for (const id of MANY ? LANGUAGES : LANGUAGES.slice(0, 1)) for (const scene of [undefined, ...SCENES]) {
        const folder = folderOf(id, scene)
        if (!folder) continue
        mkdirSync(path.join(out, folder), { recursive: true })
        writeFileSync(path.join(out, folder, 'index.html'), pageOf(html, id, site, scene))
      }
    },
  }
}
const LANGUAGES = ['zh', 'ja', 'en'] as const
type Language = (typeof LANGUAGES)[number]
const folderOf = (id: Language, scene?: Page) => pageIn('/', id, scene).slice(1)
/** 預覽圖的檔名 */
export const pictureFile = (id: Language, scene?: Page) => `${['share', scene, id === 'zh' ? null : id].filter(Boolean).join('-')}.jpg`
/** 把打包好的 index.html 換成那一種語言、那一種分享。 */
export function pageOf(html: string, id: Language, site: string, scene?: Page) {
  const swap = (from: RegExp, to: string) => {
    if (!from.test(html)) throw new Error(`index.html 裡找不到 ${from}`)
    html = html.replace(from, () => to)
  }
  const meta = (name: string, content: string) => swap(new RegExp(`<meta (name|property)="${name}" content="[^"]*"`), `<meta ${name.includes(':') ? 'property' : 'name'}="${name}" content="${content}"`)
  const folder = folderOf(id, scene), card = scene ? WORDS[id].scenes[scene] : id === 'zh' ? null : WORDS[id]
  swap(/<html lang="zh-Hant">\s*<head>/, `<html lang="${id === 'zh' ? 'zh-Hant' : id}">\n  <head>\n    <base href="${folder.replace(/[^/]+/g, '..')}" />`)
  if (id !== 'zh') {
    swap(/<title>[^<]*<\/title>/, `<title>${WORDS[id].title}</title>`)
    meta('description', WORDS[id].description)
    meta('og:locale', WORDS[id].locale)
  }
  if (card) {
    meta('og:title', card.headline)
    meta('og:description', card.pitch)
  }
  // 搜尋只要找得到首頁
  if (scene) swap(/<\/head>/, '  <meta name="robots" content="noindex" />\n  </head>')
  if (site && card) {
    // Facebook 會把連結換成 og:url，分享的內容寫在 # 後面，換掉就不見了，所以分享的頁面不寫
    if (scene) swap(/<meta property="og:url"[^>]*>\s*/, '')
    else meta('og:url', site + folder)
    meta('og:image', pictureOf(site, pictureFile(id, scene)))
    meta('og:image:alt', card.picture)
  }
  return html
}
