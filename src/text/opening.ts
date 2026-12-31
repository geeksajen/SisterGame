import { language, type Language } from './language'

/** 遊戲還在下載時就要用到的文字。main.ts 會用到，所以和其他文字分開放，要保持很小。 */
const zh = {
  title: '雪崩快遞',
  /** 沒有取名字的人 */
  someone: '朋友',
  resorts: { naeba: '苗場', nekoma: '貓魔', rusutsu: '留壽都', kiroro: 'Kiroro' },
  heading: (place: string) => `前往${place}`,
  invited: (name: string) => `${name}邀你一起滑！`,
  course: (name: string) => `${name}邀你來滑！`,
  challenged: (name: string) => `${name}向你挑戰！`,
  /** 等雪山時正在做什麼 */
  steps: { download: '正在下載遊戲', snow: '正在鋪雪', trees: '正在種樹', soon: '快到了' },
  broken: '下載不完整。請檢查網路，再重新整理這個網頁。',
}

const OPENINGS: Record<Language, typeof zh> = { zh }

export const opening = OPENINGS[language]
