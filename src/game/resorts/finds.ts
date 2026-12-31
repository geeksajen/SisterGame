import type { ResortId } from '.'

/** 樹林裡的小發現在護照上的 id，存在玩家的存檔裡，定了就不能改。用樹林區在官網的名字，小發現改名也不會不見。 */
export const findId = (resort: string, grove: { ja: string }) => `${resort}-${grove.ja}`

/** 小神社：在護照上的 id，以及藏在哪片樹林（官網的名字） */
export const SHRINE = { id: 'nekoma-フローズンツリーA', grove: 'フローズンツリーA' }

/** 每座雪場藏了什麼、在哪片樹林。寫在這裡，滑雪護照不用下載每座雪場；start-ids.test.ts 會檢查相符。 */
export const FINDS: Record<ResortId, [id: string, name: string, grove: string][]> = {
  naeba: [],
  nekoma: [[SHRINE.id, '貓神小神社', '霧冰樹林 A']],
  rusutsu: [],
  kiroro: [],
}
