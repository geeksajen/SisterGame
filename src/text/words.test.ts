import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import ts from 'typescript'
import { describe, expect, it, vi } from 'vitest'

const SRC = path.join(import.meta.dirname, '..')
/** 裡面的中文和日文是雪道、起點的代號或名稱，不是要翻譯的句子 */
const NAMES = ['game/daily.ts', 'game/gates.ts', 'game/lesson.ts', 'game/mountain-rider.ts', 'game/rooms.ts', 'game/resorts/finds.ts', 'game/resorts/starts.ts']
/** 地圖資料來源的名稱，照授權的寫法 */
const SOURCES = ['国土地理院 標高タイル', '地理院タイル（標高タイル）', '公共データ利用規約（PDL1.0）']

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
      .filter((f) => /\.tsx?$/.test(f) && !/(\.test|-bot)\.ts$/.test(f) && !f.startsWith('text/') && !NAMES.includes(f))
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
})
