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

  /**
   * width 是滑道半寬（公尺），沒寫就用預設值；smooth 是把路線拉順的範圍。
   * level 照官網的雪道表，一條一個；官方地圖分段上色的，用 stages 寫從幾公尺開始是什麼難度。
   * was 是以前用過的日文名稱，舊的分享連結靠它認。
   */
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
    'Deep 2': { name: '深雪貓 2', ja: 'ディープ2', level: 'intermediate', stages: [[0, 'advanced'], [350, 'intermediate']] },
    'Friendly': { name: '友善貓', ja: 'フレンドリーゲレンデ', level: 'easy', width: 16 },
    // 接到友善貓的兩小段，地圖上也叫 Friendly
    'w253992687': { ja: '', level: 'easy' },
    'w253992690': { ja: '', level: 'easy' },

    // 南區：山頂與霧冰谷
    'Peak 1': { name: '山頂 1', ja: 'ピーク1', level: 'intermediate', width: 9 },
    'w253675314': { name: '山頂 3', ja: 'ピーク3', level: 'advanced', stages: [[0, 'intermediate'], [350, 'advanced']] },
    'w253675315': { name: '山頂 2', ja: 'ピーク2', was: 'ピーク3尾根', level: 'intermediate', width: 9 },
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
    'Black Valley 2': { name: '黑谷 2', ja: 'ブラックバレー2', level: 'advanced', stages: [[0, 'advanced'], [250, 'easy']] },
    'Black Valley 3': { name: '黑谷 3', ja: 'ブラックバレー3', level: 'easy', width: 9 },
    'Black Valley 4': { name: '黑谷 4', ja: 'ブラックバレー4', level: 'advanced', width: 16 },
    'Black Valley 5': { name: '黑谷 5', ja: 'ブラックバレー5', level: 'advanced' },

    // 南區：山腳
    'Zunai': { name: '祖奈 1', ja: 'ズナイ1', level: 'intermediate', stages: [[0, 'easy'], [590, 'intermediate']] },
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
    // 官方地圖上的綠線，OpenStreetMap 沒有；照空拍圖描林子裡來回折的小路，從黑谷 3 進去，接到黑谷 2 的一半
    {
      name: '黑谷 2 繞道', ja: 'ブラックバレー2迂回', level: 'easy', smooth: 10, bench: true,
      trace: [[37.608091, 140.036887, 6], [37.608136, 140.036661, 6], [37.608199, 140.036434, 6], [37.608343, 140.036094, 6], [37.608460, 140.035810, 6], [37.608531, 140.035549, 6], [37.608540, 140.035368, 6.8], [37.608468, 140.035300, 6.8], [37.608361, 140.035368, 6.8], [37.608235, 140.035504, 6], [37.608082, 140.035583, 6], [37.607858, 140.035606, 6], [37.607633, 140.035731, 6], [37.607408, 140.035890, 6], [37.607184, 140.036003, 6], [37.607031, 140.036094, 6.8], [37.606923, 140.036162, 6.8], [37.606852, 140.036094, 6.8], [37.606914, 140.035867, 6.8], [37.607004, 140.035583, 6.5], [37.607076, 140.035391, 6.8], [37.607049, 140.035243, 6.8], [37.606914, 140.035232, 6.8], [37.606690, 140.035334, 6.8], [37.606465, 140.035470, 6.5], [37.606241, 140.035617, 6], [37.606016, 140.035731, 6], [37.605792, 140.035799, 6], [37.605567, 140.035844, 6]],
    },
  ],

  /**
   * 樹林區：滑道外開放穿樹的地方，每個點是緯度、經度、半寬，從入口往出口描。
   * 位置照官網的樹林區地圖（霧冰 1 接山頂 3 的地方進去，在山頂 3 和喵茲連結纜椅之間）；那張是手繪的，範圍用空拍圖估計。
   * find 是林間空地上的小發現，是遊戲自己加的，真實的雪場沒有；可以不寫。
   * relief 是滑得到的高低差：swell 是大起伏多高，gully 是溪溝從幾公尺到幾公尺、左右兩岸各加高多少。遊戲準備雪場時才加進地形，雪場檔的高度不變。
   */
  groves: [
    {
      name: '霧冰樹林 A', ja: 'フローズンツリーA', level: 'intermediate', find: { name: '貓神小神社', at: [37.610660, 140.037296] },
      path: [[37.611541, 140.038135, 12], [37.611532, 140.037840, 28], [37.611343, 140.037602, 42], [37.611047, 140.037477, 42], [37.610714, 140.037602, 40], [37.610373, 140.037477, 34], [37.610058, 140.037591, 26], [37.609852, 140.037670, 18]],
    },
    // 霧冰 1 往下，在山頂 3 和霧冰 2 之間，上面最陡
    {
      name: '霧冰樹林 B', ja: 'フローズンツリーB', level: 'intermediate',
      relief: { swell: 2.2, gully: { from: 170, to: 350, banks: [0.6, 4.2] } },
      path: [[37.612277, 140.039609, 12], [37.611631, 140.039552, 38], [37.610912, 140.039666, 48], [37.610193, 140.039949, 50], [37.609564, 140.040233, 44], [37.608891, 140.040539, 30], [37.608235, 140.040765, 16]],
    },
    // 霧冰纜椅和霧冰 3 之間，照官網的建議離開纜椅、往霧冰 3 出來
    {
      name: '霧冰樹林 C', ja: 'フローズンツリーC', level: 'intermediate',
      path: [[37.612816, 140.042149, 12], [37.612170, 140.042353, 36], [37.611451, 140.042784, 50], [37.610642, 140.043351, 50], [37.609834, 140.043804, 46], [37.609115, 140.044088, 32], [37.608442, 140.044258, 16]],
    },
    // 黑谷 2 和黑谷 4 之間，一路都陡；官網禁止越過黑谷快速纜椅，往黑谷 4 出來
    {
      name: '黑樹林 D', ja: 'ブラックツリーD', level: 'advanced',
      path: [[37.607408, 140.037931, 12], [37.606914, 140.037795, 34], [37.606241, 140.037681, 48], [37.605612, 140.037568, 48], [37.604983, 140.037477, 40], [37.604489, 140.037398, 26], [37.604130, 140.037409, 14]],
    },
    // 白谷纜椅靠白谷 1 的這一側，另一側禁止進入
    {
      name: '白樹林 E', ja: 'ホワイトスペシャルE', level: 'easy',
      path: [[37.605441, 140.030855, 10], [37.605118, 140.031127, 20], [37.604758, 140.031671, 30], [37.604444, 140.032352, 34], [37.604246, 140.033032, 32], [37.604219, 140.033599, 22], [37.604175, 140.033996, 14]],
    },
  ],

  /**
   * PARK：官網的「流せるパーク」就在達托，一路有跳台、箱子、鐵桿和雪牆。每個道具是從幾公尺開始、在中線右邊幾公尺。
   * 左邊留一條平的。左排的道具小、右排的大；太平的地方不放跳台，全景線穿過去的地方（900 到 1000 公尺）空著。
   */
  parks: [
    {
      run: 'ダット', from: 40, to: 1720, flat: 'left',
      props: [
        ['small', 110, 0.5], ['medium', 108, 7.6],
        ['box', 185, 0.5], ['rail', 185, 7],
        ['wall', 335, 8.6], ['wave', 385, 0.6], ['box', 390, 8],
        ['small', 590, 0.5], ['big', 588, 7.6],
        ['rail', 690, 0.5], ['wall', 690, 8.6],
        ['medium', 805, 0.4], ['big', 800, 7.6],
        ['box', 865, 0.5],
        ['box', 1010, 0.5], ['rail', 1010, 7], ['wave', 1065, 4.5],
        ['medium', 1140, 0.4], ['big', 1140, 7.6],
        ['box', 1215, 0.5], ['wall', 1210, 8.6],
        ['rail', 1275, 0.5], ['box', 1275, 7.5],
        ['medium', 1350, 0.4], ['big', 1345, 7.6],
        ['rail', 1430, 0.5], ['box', 1430, 7.5],
        ['small', 1500, 0.5], ['wall', 1495, 8.6],
        ['box', 1560, 0.5], ['rail', 1560, 7],
      ],
    },
    // 官網的 Step Up North：跳台從小到大，一級一級練。魔鬼貓 2 從 275 到 320 公尺穿過去，那裡不放
    {
      run: 'デビル3', from: 195, to: 558, flat: 'left',
      props: [
        ['small', 225, 0.5], ['small', 225, 7.4],
        ['medium', 335, 0.4], ['small', 337, 7.4],
        ['medium', 400, 0.4], ['big', 398, 7.7],
        ['big', 472, 0.2], ['big', 472, 7.9],
        ['box', 533, 0.5], ['rail', 533, 7],
      ],
    },
    // 官網的 Global：大跳台
    {
      run: 'バトウ1', from: 40, to: 462, flat: 'left',
      props: [
        ['medium', 78, 0.4], ['medium', 78, 7.6],
        ['big', 150, 0.2], ['big', 150, 7.9],
        ['big', 245, 0.1], ['giant', 243, 8],
        ['big', 360, 0.1], ['giant', 358, 8],
        ['box', 434, 0.5], ['rail', 434, 7],
      ],
    },
    // 官網春天的 banked slalom：彎道雪牆左右輪流
    {
      run: 'ディープ1', from: 265, to: 690, flat: 'left',
      props: [
        ...Array.from({ length: 9 }, (_, i) => [i % 2 ? 'bankL' : 'bankR', 285 + i * 41, i % 2 ? 1.6 : 7.8]),
        ['small', 660, 0.5], ['small', 660, 7.4],
      ],
    },
    // 官網的 Hike-up：山腳的小園區，道具都不大，適合第一次玩
    {
      run: 'ズナイ2', from: 315, to: 608, flat: 'left',
      props: [
        ['small', 350, -3], ['box', 350, 4], ['small', 350, 11],
        ['rail', 405, -3], ['box', 405, 4], ['wall', 405, 11.5],
        ['small', 460, -3], ['medium', 458, 4], ['small', 460, 11],
        ['box', 515, -3], ['rail', 515, 4], ['box', 515, 11],
        ['small', 565, -3], ['small', 565, 4], ['rail', 565, 11],
      ],
    },
  ],

  levels: {},
}
