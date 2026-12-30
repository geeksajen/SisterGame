import { expect, it } from 'vitest'
import { EVENTS } from './gates'
import { markOf } from './challenge'
import { LESSON } from './lesson'
import { loadResort, RESORTS } from './resorts/local'
import { FINDS, findId } from './resorts/finds'
import { STARTS } from './resorts/starts'
import type { ResortId } from './resorts'

/**
 * 已經給玩家用過的起點 id。紀錄、影子和挑戰碼都靠它對應，所以只能往下加，不能改也不能刪：
 * 這裡失敗代表玩家在那個起點的紀錄會不見，要改的是 tools/resorts/ 裡的設定，不是這張表。
 */
const KNOWN: Record<ResortId, string[]> = {
  naeba: [
    'naeba-筍山ロマンスリフト', 'naeba-プリンス第1ゴンドラ', 'naeba-筍平ロマンスリフト1・2番線', 'naeba-大斜面ロマンスリフト',
    'naeba-プリンス第2ゴンドラ', 'naeba-第8高速リフト', 'naeba-第3高速リフト', 'naeba-第5高速リフト', 'naeba-第4高速リフト',
    'naeba-火打第1ロマンスリフト', 'naeba-第4ロマンスリフト1番線',
  ],
  nekoma: [
    'nekoma-ディープキャットチェア', 'nekoma-エキサイトキャットチェア', 'nekoma-霧氷チェア', 'nekoma-デビルキャットチェア',
    'nekoma-ブラックバレーエクスプレス', 'nekoma-フォレストキャットチェア', 'nekoma-ロックチェア', 'nekoma-ニャルツチェア-down',
    'nekoma-ホワイトバレーチェア', 'nekoma-アルツエクスプレス', 'nekoma-フレンドリーキャットエクスプレス', 'nekoma-バトウチェア',
    'nekoma-ファーストチェア',
  ],
  rusutsu: [
    'rusutsu-イゾラ第3クワッド', 'rusutsu-イゾラ第1クワッド', 'rusutsu-イゾラゴンドラ', 'rusutsu-イゾラ第2クワッド',
    'rusutsu-イゾラ第4クワッド', 'rusutsu-イーストゴンドラ2号線', 'rusutsu-ウエストゴンドラ', 'rusutsu-ウエストタイガーペアリフト',
    'rusutsu-イーストクワッド', 'rusutsu-ウエスト第2クワッド', 'rusutsu-アクロス第2ペアリフト', 'rusutsu-アクロス第1ペアリフト',
    'rusutsu-ウエスト第1クワッド', 'rusutsu-イースト第1ペアリフト',
  ],
  kiroro: [
    'kiroro-キロロゴンドラ', 'kiroro-朝里第2エクスプレス', 'kiroro-長峰第2エクスプレス', 'kiroro-余市第1エクスプレス',
    'kiroro-余市第2リフト', 'kiroro-センターエクスプレス', 'kiroro-長峰第1エクスプレス', 'kiroro-ファミリーリフト',
  ],
}

it.each(RESORTS)('$name的起點 id 和玩家存檔裡的一樣，新的也登記了', ({ id }) => {
  expect(loadResort(id).starts.map((s) => s.id).sort()).toEqual([...KNOWN[id]].sort())
})

it.each(RESORTS)('滑雪護照列出的$name起點，名稱、順序和難度都和雪場檔一樣', ({ id }) => {
  const rank = ['easy', 'intermediate', 'advanced']
  expect(STARTS[id]).toEqual(loadResort(id).starts.map((s) => [s.id, s.name, rank.find((level) => s.choices.some((r) => r.level === level))]))
})

it.each(RESORTS)('滑雪護照列出的$name小發現和雪場檔一樣', ({ id }) => {
  expect(FINDS[id]).toEqual(loadResort(id).groves.flatMap((g) => (g.find ? [[findId(id, g), g.find.name, g.name]] : [])))
})

it('已經給玩家找過的小發現，id 不能改也不能刪', () => {
  expect(Object.values(FINDS).flat().map(([id]) => id)).toEqual(expect.arrayContaining(['nekoma-フローズンツリーA']))
})

it('同一座雪場的起點，在挑戰碼裡的記號不重複', () => {
  for (const ids of Object.values(KNOWN)) expect(new Set(ids.map((id) => markOf(id))).size).toBe(ids.length)
})

it('教學的起點和固定賽道的雪場都還在', () => {
  expect(KNOWN[LESSON.resort]).toContain(LESSON.start)
  for (const { resort } of EVENTS) expect(Object.keys(KNOWN)).toContain(resort)
})
