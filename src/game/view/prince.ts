import type { Point } from '../resort'

/**
 * 苗場王子每一棟的樣子，照空拍圖和照片量的。地圖資料只有整塊的外圍，所以外圍先蓋成矮矮的裙樓，再把每一棟疊上去；
 * 每一棟都不能超出外圍，看到的牆才會剛好是碰得到的牆（prince.test.ts 會檢查）。
 */
export interface Wing {
  /** 四周的牆腳（公尺，雪場座標） */
  outline: Point[]
  /** 屋頂比飯店前的地面高多少，以及最上面沒有窗戶的一段多高（公尺） */
  height: number
  cap: number
  /** 窗戶的樣子：ribbon 是整圈連著的鏡面玻璃，wide 是寬的窗，grid 是一格一格的方窗，blank 是沒有窗的樓梯間 */
  face: Face
  /** 短的那兩面牆沒有窗 */
  solid?: boolean
  /** 樓梯間牆上的窗：一條直的玻璃，或一排橫的小縫 */
  slit?: 'glass' | 'steps'
}
export type Face = 'ribbon' | 'wide' | 'grid' | 'blank'

/** 哪座雪場、多高以上的建築算是王子的，以及裙樓多高（公尺） */
export const PRINCE = { resort: 'naeba', taller: 30, podium: 8 }

/** 每一間、每一層多大（公尺） */
export const BAY: Record<Face, { wide: number; tall: number }> = {
  ribbon: { wide: 4.4, tall: 3.3 }, wide: { wide: 5.2, tall: 3.4 }, grid: { wide: 3.7, tall: 3.3 }, blank: { wide: 4, tall: 4 },
}

export const WINGS: Wing[] = [
  // 2 號館：24 層的高樓，四個角斜切
  { outline: [[1116.1, 281.7], [1138.1, 276.9], [1145.3, 281.5], [1150.4, 304.9], [1145.8, 312.1], [1123.8, 316.9], [1116.6, 312.3], [1111.5, 288.9]], height: 80, cap: 8.5, face: 'ribbon' },
  // 旁邊的矮樓，一高一低
  { outline: [[1096.1, 246.6], [1115.4, 244], [1118.5, 270.5], [1099.3, 273]], height: 29, cap: 3, face: 'grid', solid: true },
  { outline: [[1092.6, 222.4], [1112, 219.9], [1115.4, 244], [1096.1, 246.6]], height: 35, cap: 4, face: 'grid', solid: true },
  // 4 號館：頂上一大段白牆
  { outline: [[1095.5, 146.1], [1120.2, 142.1], [1127.7, 188], [1103, 192]], height: 50, cap: 8.5, face: 'wide' },
  // 3 號館：兩頭各有一座高出屋頂的樓梯間
  { outline: [[1103.8, 126.5], [1131.8, 122.5], [1134.7, 139], [1107, 143.2]], height: 43, cap: 0, face: 'blank', slit: 'steps' },
  { outline: [[1092.9, 61], [1120.8, 57.5], [1131.8, 122.5], [1103.8, 126.5]], height: 32, cap: 1.5, face: 'grid', solid: true },
  { outline: [[1094.4, 41], [1117.3, 37.5], [1120.8, 57.5], [1097.2, 60.5]], height: 43, cap: 0, face: 'blank', slit: 'steps' },
  // 6 號館：順著彎折的長樓，轉角一座高塔
  { outline: [[1087.3, 36], [1114.3, 24.5], [1130.8, -19], [1104.2, -20]], height: 32, cap: 1.5, face: 'grid', solid: true },
  { outline: [[1104.2, -20], [1130.8, -19], [1137.6, -36.4], [1146, -44.6], [1121.9, -49.4], [1108.8, -35.6]], height: 45, cap: 0, face: 'blank', slit: 'glass' },
  { outline: [[1121.9, -49.4], [1146, -44.6], [1178, -76.4], [1163.4, -93.2]], height: 32, cap: 1.5, face: 'grid', solid: true },
  { outline: [[1163.4, -93.2], [1178, -76.8], [1164.2, -145.8], [1152.5, -145.5]], height: 32, cap: 1.5, face: 'grid', solid: true },
  { outline: [[1152.5, -145.5], [1164.2, -145.8], [1163.9, -147.6], [1171, -149.4], [1169.5, -158], [1150.9, -154.6]], height: 37, cap: 0, face: 'blank', slit: 'steps' },
]
