import type { Level } from '../resort'
import type { ResortId } from '.'

/** 離苗場的飯店最近的起點 */
export const HOTEL_START = 'naeba-第4ロマンスリフト1番線'

/** 每座雪場的起點和最簡單的那條是什麼難度，由高到低，和雪場檔的 starts 一樣。寫在這裡，滑雪護照不用下載每座雪場就能列出來；start-ids.test.ts 會檢查相符。 */
export const STARTS: Record<ResortId, [id: string, name: string, level: Level][]> = {
  naeba: [
    ['naeba-筍山ロマンスリフト', '筍山雙人纜椅', 'intermediate'],
    ['naeba-プリンス第1ゴンドラ', '王子第 1 纜車', 'easy'],
    ['naeba-筍平ロマンスリフト1・2番線', '筍平雙人纜椅', 'easy'],
    ['naeba-大斜面ロマンスリフト', '大斜面雙人纜椅', 'intermediate'],
    ['naeba-プリンス第2ゴンドラ', '王子第 2 纜車', 'intermediate'],
    ['naeba-第8高速リフト', '第 8 快速纜椅', 'intermediate'],
    ['naeba-第3高速リフト', '第 3 快速纜椅', 'easy'],
    ['naeba-第5高速リフト', '第 5 快速纜椅', 'easy'],
    ['naeba-第4高速リフト', '第 4 快速纜椅', 'easy'],
    ['naeba-火打第1ロマンスリフト', '火打第 1 雙人纜椅', 'easy'],
    ['naeba-第4ロマンスリフト1番線', '第 4 雙人纜椅', 'easy'],
  ],
  nekoma: [
    ['nekoma-ディープキャットチェア', '深雪貓纜椅', 'intermediate'],
    ['nekoma-エキサイトキャットチェア', '興奮貓纜椅', 'intermediate'],
    ['nekoma-霧氷チェア', '霧冰纜椅', 'intermediate'],
    ['nekoma-デビルキャットチェア', '魔鬼貓纜椅', 'intermediate'],
    ['nekoma-ブラックバレーエクスプレス', '黑谷快速纜椅', 'easy'],
    ['nekoma-フォレストキャットチェア', '森林貓纜椅', 'intermediate'],
    ['nekoma-ロックチェア', '岩石纜椅', 'easy'],
    ['nekoma-ニャルツチェア-down', '喵茲連結纜椅（南側）', 'easy'],
    ['nekoma-ホワイトバレーチェア', '白谷纜椅', 'intermediate'],
    ['nekoma-アルツエクスプレス', '阿爾茲快速纜椅', 'intermediate'],
    ['nekoma-フレンドリーキャットエクスプレス', '友善貓快速纜椅', 'easy'],
    ['nekoma-バトウチェア', '巴托纜椅', 'intermediate'],
    ['nekoma-ファーストチェア', '第一纜椅', 'easy'],
  ],
  rusutsu: [
    ['rusutsu-イゾラ第3クワッド', '伊索拉 3 號纜椅', 'intermediate'],
    ['rusutsu-イゾラ第1クワッド', '伊索拉 1 號纜椅', 'intermediate'],
    ['rusutsu-イゾラゴンドラ', '伊索拉纜車', 'intermediate'],
    ['rusutsu-イゾラ第2クワッド', '伊索拉 2 號纜椅', 'intermediate'],
    ['rusutsu-イゾラ第4クワッド', '伊索拉 4 號纜椅', 'advanced'],
    ['rusutsu-イーストゴンドラ2号線', '東山 2 號纜車', 'intermediate'],
    ['rusutsu-ウエストゴンドラ', '西山纜車', 'easy'],
    ['rusutsu-ウエストタイガーペアリフト', '西山老虎纜椅', 'advanced'],
    ['rusutsu-イーストクワッド', '東山四人纜椅', 'easy'],
    ['rusutsu-ウエスト第2クワッド', '西山 2 號纜椅', 'intermediate'],
    ['rusutsu-アクロス第2ペアリフト', '橫越 2 號纜椅', 'intermediate'],
    ['rusutsu-アクロス第1ペアリフト', '橫越 1 號纜椅', 'easy'],
    ['rusutsu-ウエスト第1クワッド', '西山 1 號纜椅', 'easy'],
    ['rusutsu-イースト第1ペアリフト', '東山 1 號纜椅', 'easy'],
  ],
  kiroro: [
    ['kiroro-朝里第2エクスプレス', '朝里 2 號纜椅', 'intermediate'],
    ['kiroro-キロロゴンドラ', 'Kiroro 纜車', 'intermediate'],
    ['kiroro-長峰第2エクスプレス', '長峰 2 號纜椅', 'intermediate'],
    ['kiroro-余市第2リフト', '余市 2 號纜椅', 'easy'],
    ['kiroro-余市第1エクスプレス', '余市 1 號纜椅', 'easy'],
    ['kiroro-センターエクスプレス', '中央纜椅', 'intermediate'],
    ['kiroro-長峰第1エクスプレス', '長峰 1 號纜椅', 'easy'],
    ['kiroro-ファミリーリフト', '家庭纜椅', 'easy'],
  ],
}
