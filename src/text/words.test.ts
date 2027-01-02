import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import ts from 'typescript'
import { VENUES } from '../game/daily'
import { readResort, RESORTS } from '../game/resorts'
import { FINDS } from '../game/resorts/finds'
import { STARTS } from '../game/resorts/starts'
import { en } from './en'
import { ja } from './ja'
import { zh } from './zh'
import { describe, expect, it, vi } from 'vitest'

const SRC = path.join(import.meta.dirname, '..')
/** 裡面的中文和日文是雪道、起點的代號或名稱，不是要翻譯的句子 */
const NAMES = ['game/daily.ts', 'game/gates.ts', 'game/lesson.ts', 'game/mountain-rider.ts', 'game/rooms.ts', 'game/tickets.ts', 'game/resorts/finds.ts', 'game/resorts/starts.ts']
/** 只出現在 PostHog 的報表上，玩家看不到 */
const REPORTS = ['track.ts']
/** 地圖資料來源的名稱，照授權的寫法 */
const SOURCES = ['国土地理院', '国土地理院 標高タイル', '地理院タイル（標高タイル）', '公共データ利用規約（PDL1.0）']

/** 一個檔案裡會顯示給玩家看的中文或日文。註解、著色器和只寫在主控台的錯誤不算。 */
function shownIn(file: string) {
  const source = ts.createSourceFile(file, readFileSync(path.join(SRC, file), 'utf8'), ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS), found: string[] = []
  const visit = (node: ts.Node): void => {
    if (ts.isNewExpression(node) && /Error$/.test(node.expression.getText())) return
    if (ts.isJsxText(node) || ts.isStringLiteralLike(node) || ts.isTemplateHead(node) || ts.isTemplateMiddleOrTemplateTail(node)) {
      if (/[\u3040-\u30ff\u4e00-\u9fff]/.test(node.text) && !/void main|varying|gl_/.test(node.text)) found.push(node.text.trim())
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
  return found.filter((text) => !SOURCES.includes(text))
}

describe('遊戲裡的文字', () => {
  it('都放在 src/text，不寫在別的地方', () => {
    const files = readdirSync(SRC, { recursive: true, encoding: 'utf8' }).map((f) => f.replaceAll('\\', '/'))
      .filter((f) => /\.tsx?$/.test(f) && !/(\.test|-bot|-check)\.ts$/.test(f) && !f.startsWith('text/') && ![...NAMES, ...REPORTS].includes(f))
    expect(files.length).toBeGreaterThan(100)
    expect(files.flatMap((f) => shownIn(f).map((text) => `${f}：${text}`))).toEqual([])
  })

  it('main.ts 用到的檔案，文字還沒下載也能跑', async () => {
    vi.resetModules()
    const { say } = await import('.')
    expect(say).toBeUndefined()
    const { dailyEvent } = await import('../game/daily'), { findEvent } = await import('../game/gates'), { courseOf, homeOf } = await import('../game/lesson')
    const { parseSave } = await import('../game/save'), { RESORTS } = await import('../game/resorts'), { opening } = await import('./opening')
    const { pending } = await import('../game/challenge'), { findInvite } = await import('../game/run-link'), { findCourse } = await import('../game/course-link')
    const save = parseSave(null)
    expect([homeOf(save, pending('', '')), courseOf(save, 9000).resort, findEvent('daily-9000')!.resort, findInvite(''), findCourse('')]).toEqual(['naeba', 'naeba', dailyEvent(9000).resort, null, null])
    expect(RESORTS.map((r) => r.name)).toEqual(Object.values(opening.resorts))
  })

  /** 一份文字裡的每一句；函式寫成一種名字，數字和名字的語序本來就會不同 */
  const flat = (value: unknown, at = ''): [string, string][] => typeof value === 'object' && value
    ? Object.entries(value).flatMap(([key, v]) => (at || key !== 'places' ? flat(v, at ? `${at}.${key}` : key) : []))
    : [[at, typeof value === 'string' ? value : typeof value]]
  /** 句子裡要由畫面放進來的東西：{名字} 和 [按鍵] */
  const slots = (text: string) => [...text.matchAll(/\{\w+\}|\[[^\]]+\]/g)].map(([m]) => m).sort()

  it.each([['日文', ja], ['英文', en]] as const)('%s和中文一句對一句，該放進來的東西一樣多', (_, words) => {
    const mine = new Map(flat(words)), ours = flat(zh)
    expect([...mine.keys()]).toEqual(expect.arrayContaining(ours.map(([at]) => at)))
    expect(mine.size).toBe(ours.length)
    expect(ours.filter(([at, text]) => slots(text).join() !== slots(mine.get(at)!).join()).map(([at]) => at)).toEqual([])
  })

  it.each([['日文', ja], ['英文', en]] as const)('每條雪道、纜車和起點都有%s名稱', async (_, words) => {
    const names = [...Object.values(STARTS).flat().map(([, name]) => name), ...Object.values(FINDS).flat().flatMap(([, name, grove]) => [name, grove]), ...Object.values(VENUES).flat().map(([, run]) => run)]
    for (const { id } of RESORTS) {
      const { runs, groves = [], lifts, starts, hotel, cafe } = await readResort(id)
      names.push(...[...runs, ...groves, ...lifts, ...starts].map((x) => x.name), ...[hotel, cafe].flatMap((x) => (x ? [x.name] : [])))
    }
    expect([...new Set(names)].filter((name) => name && !words.places[name])).toEqual([])
  })

  it('英文裡沒有漏掉的中文', () => {
    // 牌子上本來就寫著日文
    const { signs, ...rest } = en
    expect(Object.keys(signs).length).toBeGreaterThan(5)
    expect([...flat(rest), ...Object.entries(en.places).map(([, v]) => ['places', v])].filter(([, text]) => /[\u3000-\u9fff\uff00-\uffef]/.test(text))).toEqual([])
  })
})
