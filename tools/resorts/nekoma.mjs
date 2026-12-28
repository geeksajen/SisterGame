/**
 * 貓魔滑雪場（星野リゾート ネコマ マウンテン）。南北兩區各有自己的山腳，中間用雙向的纜椅相連。
 * 滑道與纜椅用 OpenStreetMap 上的名稱對應；同名但不同條的用編號（w 開頭）。
 * 難度照官網的標示，和 OpenStreetMap 上的不一定相同。
 */
export default {
  id: 'nekoma',
  name: '貓魔',
  /** 用哪個時間點的 OpenStreetMap；專案裡存的就是這一天的 */
  osmDate: '2026-12-26T11:00:00Z',
  /** 遊玩範圍的中心，以及東西、南北各幾個 320 公尺的大區塊 */
  center: { lat: 37.6066, lon: 140.0353 },
  tiles: { x: 8, z: 16 },
  /** 遠景向外延伸幾公尺 */
  surround: 6400,
  /**
   * 終點有三處：南區山腳、北區山腳，以及只能搭纜椅離開的霧冰谷，用經緯度分開。
   * across 是終點線的走向；line 是直接指定終點線，三個方向滑進來的谷底才圍得住。
   */
  bases: [
    { foot: 765, north: 37.6, across: 'x' },
    { foot: 1045, south: 37.62, across: 'x' },
    { foot: 1090, south: 37.605, north: 37.6085, west: 140.0405, line: [[37.60615, 140.04193], [37.60705, 140.04193], [37.60768, 140.04256], [37.60768, 140.04420]] },
  ],

  /** width 是滑道半寬（公尺），沒寫就用預設值；smooth 是把路線拉順的範圍 */
  runs: {
    // 北區
    'Devil 1': { name: '魔鬼貓 1', ja: 'デビル1', level: 'intermediate' },
    'Devil 2': { name: '魔鬼貓 2', ja: 'デビル2', level: 'advanced' },
    'Devil 3': { name: '魔鬼貓 3', ja: 'デビル3', level: 'intermediate' },
    'Forest 1': { name: '森林貓 1', ja: 'フォレスト1', level: 'intermediate' },
    'Forest 2': { name: '森林貓 2', ja: 'フォレスト2', level: 'advanced', width: 9 },
    'Forest 3': { name: '森林貓 3', ja: 'フォレスト3', level: 'intermediate' },
    'Excite 1': { name: '興奮貓 1', ja: 'エキサイト1', level: 'advanced', width: 16 },
    'Excite 2': { name: '興奮貓 2', ja: 'エキサイト2', level: 'intermediate' },
    'Deep 1': { name: '深雪貓 1', ja: 'ディープ1', level: 'advanced' },
    'Deep 2': { name: '深雪貓 2', ja: 'ディープ2', level: 'intermediate' },
    'Friendly': { name: '友善貓', ja: 'フレンドリーゲレンデ', level: 'easy', width: 16 },
    // 接到友善貓的兩小段，地圖上也叫 Friendly
    'w253992687': { ja: '', level: 'easy' },
    'w253992690': { ja: '', level: 'easy' },

    // 南區：山頂與霧冰谷
    'Peak 1': { name: '山頂 1', ja: 'ピーク1', level: 'intermediate', width: 9 },
    'w253675314': { name: '山頂 3', ja: 'ピーク3', level: 'advanced' },
    'w253675315': { name: '山頂 3 稜線', ja: 'ピーク3尾根', level: 'easy', width: 9 },
    'Peak 4': { name: '山頂 4', ja: 'ピーク4', level: 'easy', width: 16 },
    'Frozen 1': { name: '霧冰 1', ja: 'フローズン1', level: 'intermediate', width: 9 },
    'Frozen 2': { name: '霧冰 2', ja: 'フローズン2', level: 'intermediate' },
    'Frozen 3': { name: '霧冰 3', ja: 'フローズン3', level: 'intermediate' },
    'Frozen 4': { name: '霧冰 4', ja: 'フローズン4', level: 'advanced' },

    // 南區：山谷
    'White Valley 1': { name: '白谷 1', ja: 'ホワイトバレー1', level: 'intermediate' },
    'White Valley 2': { name: '白谷 2', ja: 'ホワイトバレー2', level: 'advanced' },
    'White Valley 3': { name: '白谷 3', ja: 'ホワイトバレー3', level: 'easy', width: 9 },
    'Black Valley 1': { name: '黑谷 1', ja: 'ブラックバレー1', level: 'advanced' },
    'Black Valley 2': { name: '黑谷 2', ja: 'ブラックバレー2', level: 'advanced' },
    'Black Valley 3': { name: '黑谷 3', ja: 'ブラックバレー3', level: 'easy', width: 9 },
    'Black Valley 4': { name: '黑谷 4', ja: 'ブラックバレー4', level: 'advanced', width: 16 },
    'Black Valley 5': { name: '黑谷 5', ja: 'ブラックバレー5', level: 'advanced' },

    // 南區：山腳
    'Zunai': { name: '祖奈 1', ja: 'ズナイ1', level: 'intermediate' },
    '8': { name: '祖奈 2', ja: 'ズナイ2', level: 'easy', width: 16 },
    'Datto': { name: '達托', ja: 'ダット', level: 'intermediate' },
    'Panorama Line': { name: '全景線', ja: 'パノラマライン', level: 'easy', width: 9 },
    'Batow 1': { name: '巴托 1', ja: 'バトウ1', level: 'advanced' },
    'Batow 2': { name: '巴托 2', ja: 'バトウ2', level: 'intermediate' },

    // 黑谷 1 的下半段，地圖上另外標成公園
    'Step Up Park South': { name: '黑谷 1', ja: 'ブラックバレー1', level: 'advanced' },
    'White Valley to Park Entrance': { skip: true },
  },

  /**
   * run 是到站後預設滑哪一條；both 代表雙向都能搭，down 和 downRun 是反方向到站的起點名稱與滑道。
   * skip 是已經停用的。
   * key 是起點 id 的後半段，存檔的紀錄、影子和挑戰碼都靠它，定了就不能改；地圖上的名稱改了也照舊。只有起點的纜車需要。
   */
  lifts: {
    'Devil Cat Chair': { key: 'デビルキャットチェア', name: '魔鬼貓纜椅', ja: 'デビルキャットチェア' },
    'Forest Cat Chair': { key: 'フォレストキャットチェア', name: '森林貓纜椅', ja: 'フォレストキャットチェア' },
    'Excite Cat Chair': { key: 'エキサイトキャットチェア', name: '興奮貓纜椅', ja: 'エキサイトキャットチェア' },
    'Deep Cat Chair': { key: 'ディープキャットチェア', name: '深雪貓纜椅', ja: 'ディープキャットチェア' },
    'Friendly Cat Express': { key: 'フレンドリーキャットエクスプレス', name: '友善貓快速纜椅', ja: 'フレンドリーキャットエクスプレス', run: 'Friendly' },
    'Nyalts chair': { key: 'ニャルツチェア', name: '喵茲連結纜椅', ja: 'ニャルツチェア', both: true, down: '喵茲連結纜椅（南側）', downRun: 'Peak 4' },
    'Frozen Chair': { key: '霧氷チェア', name: '霧冰纜椅', ja: '霧氷チェア', run: 'Frozen 2' },
    'Rock Chair': { key: 'ロックチェア', name: '岩石纜椅', ja: 'ロックチェア' },
    'Alts Express': { key: 'アルツエクスプレス', name: '阿爾茲快速纜椅', ja: 'アルツエクスプレス' },
    'First Chair': { key: 'ファーストチェア', name: '第一纜椅', ja: 'ファーストチェア' },
    'White Valley Chair': { key: 'ホワイトバレーチェア', name: '白谷纜椅', ja: 'ホワイトバレーチェア' },
    'Black Valley Express': { key: 'ブラックバレーエクスプレス', name: '黑谷快速纜椅', ja: 'ブラックバレーエクスプレス', run: 'Black Valley 3' },
    'Batow Chair': { key: 'バトウチェア', name: '巴托纜椅', ja: 'バトウチェア' },
    'アルツゴンドラ': { skip: true },
    '第1高速ペアリフト': { skip: true },
    'Not operational': { skip: true },
    '丸山第3ロマンスリフト': { skip: true },
    '雄国第1Aトリプルリフト': { skip: true },
  },

  /**
   * 地圖上沒畫的短路：from 是從滑道接到山下的車站，to 是從山上的車站接到滑道起點或另一座車站。
   * 有名字的三條讓南區和北區可以一路接著滑，少一條就有車站到不了。
   */
  links: [
    { lift: 'Black Valley Express', from: 'White Valley 1', name: '往黑谷快速纜椅', level: 'easy', early: 70 },
    { lift: 'Black Valley Express', to: 'Nyalts chair', name: '往喵茲連結纜椅', level: 'easy' },
    { lift: 'Excite Cat Chair', from: 'Friendly', name: '往興奮貓纜椅', level: 'easy', early: 90, rejoin: 110 },
    { lift: 'Excite Cat Chair', to: 'Excite 1', level: 'intermediate' },
    { lift: 'Forest Cat Chair', to: 'Forest 1', level: 'easy' },
  ],

  /**
   * 樹林區：滑道外開放穿樹的地方，每個點是緯度、經度、半寬，從入口往出口描。
   * 位置照官網的樹林區地圖（霧冰 1 接山頂 3 的地方進去，在山頂 3 和喵茲連結纜椅之間）；那張是手繪的，範圍用空拍圖估計。
   * find 是林間空地上的小發現，是遊戲自己加的，真實的雪場沒有。
   */
  groves: [
    {
      name: '霧冰樹林 A', ja: 'フローズンツリーA', level: 'intermediate', find: { name: '貓神小神社', at: [37.610660, 140.037296] },
      path: [[37.611541, 140.038135, 12], [37.611532, 140.037840, 28], [37.611343, 140.037602, 42], [37.611047, 140.037477, 42], [37.610714, 140.037602, 40], [37.610373, 140.037477, 34], [37.610058, 140.037591, 26], [37.609852, 140.037670, 18]],
    },
  ],

  levels: {},
}
