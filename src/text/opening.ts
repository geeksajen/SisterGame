import { language, type Language } from './language'

/** 遊戲還在下載時就要用到的文字。main.ts 會用到，所以和其他文字分開放，要保持很小。 */
const zh = {
  title: '雪崩快遞',
  /** 首頁的大字；日文和英文比較長，直拿手機時分兩行 */
  mark: ['雪崩快遞'],
  /** 沒有取名字的人 */
  someone: '朋友',
  resorts: { naeba: '苗場', nekoma: '貓魔', rusutsu: '留壽都', kiroro: 'Kiroro' },
  heading: (place: string) => `前往${place}`,
  invited: (name: string) => `${name}邀你一起滑！`,
  course: (name: string) => `${name}邀你來滑！`,
  challenged: (name: string) => `${name}向你挑戰！`,
  /** 從群組排名的連結打開 */
  weekly: '這週誰最快？',
  /** 等雪山時正在做什麼 */
  steps: { download: '正在下載遊戲', snow: '正在鋪雪', trees: '正在種樹', soon: '快到了' },
  climbing: '準備雪山',
  /** 地圖資料的來源，授權要求寫出來。{gsi} 和 {osm} 是連結 */
  credits: '地形：{gsi}を加工，滑道與建築：{osm}，樹林：© ESA WorldCover 2021（Copernicus Sentinel data）',
  broken: '下載不完整。請檢查網路，再重新整理這個網頁。',
}
const ja: typeof zh = {
  title: '雪崩エクスプレス',
  mark: ['雪崩', 'エクスプレス'],
  someone: '友だち',
  resorts: { naeba: '苗場', nekoma: '猫魔', rusutsu: 'ルスツ', kiroro: 'キロロ' },
  heading: (place) => `${place}へ出発`,
  invited: (name) => `${name}から滑走のお誘い！`,
  course: (name) => `${name}からコースのお誘い！`,
  challenged: (name) => `${name}からの挑戦！`,
  weekly: '今週の最速は？',
  steps: { download: 'ゲームをダウンロード中', snow: '雪を敷いています', trees: '木を植えています', soon: 'まもなく到着' },
  climbing: '雪山を準備中',
  credits: '地形：{gsi}を加工、コースと建物：{osm}、森林：© ESA WorldCover 2021（Copernicus Sentinel data）',
  broken: 'ダウンロードが途中で止まりました。通信を確認して、ページを再読み込みしてください。',
}
const en: typeof zh = {
  title: 'Avalanche Express',
  mark: ['Avalanche ', 'Express'],
  someone: 'A friend',
  resorts: { naeba: 'Naeba', nekoma: 'Nekoma', rusutsu: 'Rusutsu', kiroro: 'Kiroro' },
  heading: (place) => `Heading to ${place}`,
  invited: (name) => `${name} invites you to ride!`,
  course: (name) => `${name} invites you to a race!`,
  challenged: (name) => `${name} challenges you!`,
  weekly: 'Who’s fastest this week?',
  steps: { download: 'Downloading the game', snow: 'Laying the snow', trees: 'Planting trees', soon: 'Almost there' },
  climbing: 'Preparing the mountain',
  credits: 'Terrain: based on {gsi}. Runs and buildings: {osm}. Forest: © ESA WorldCover 2021 (Copernicus Sentinel data)',
  broken: 'The download was incomplete. Check your connection and reload this page.',
}

const OPENINGS: Record<Language, typeof zh> = { zh, ja, en }

export const opening = OPENINGS[language]
