import { say } from '../text'

/**
 * 飯店裡的每一個空間：多大、門在哪裡、放了什麼家具、哪裡可以坐或躺。
 * 座標單位是公尺，原點在地板中央；-z 是面向雪山的那面牆，+z 是鏡頭這一側。
 * 家具的位置和大小規則與畫面共用，看到的家具就是走不過去的家具。
 */

export type RoomId = 'lobby' | 'puppy' | 'bird' | 'onsen'

export type HallKind = 'hearth' | 'sofa' | 'armchair' | 'table' | 'counter' | 'tree' | 'rack' | 'bench' | 'plant' | 'lamp' | 'shelf'
/** 房間和溫泉裡的家具 */
export type CosyKind = 'cloudbed' | 'cloudsofa' | 'puff' | 'cafe' | 'plush' | 'toyshelf' | 'starlamp'
  | 'nestbed' | 'egg' | 'stump' | 'mushroom' | 'birch' | 'nook' | 'plushbird'
  | 'pool' | 'settle' | 'washing' | 'lantern' | 'pine' | 'towels'
export type FurnitureKind = HallKind | CosyKind
/** w、d 是轉好方向之後，在 x、z 方向占多寬；turn 是轉幾個直角，0 面向鏡頭。 */
export interface Furniture<K extends FurnitureKind = FurnitureKind> { kind: K; x: number; z: number; w: number; d: number; turn: number }

/** at 是門的中央：在後面的牆上是 x，在左右兩面牆上是 z。 */
export interface Door { to: RoomId | 'outside'; wall: 'back' | 'left' | 'right'; at: number; width: number }

export interface Room<K extends FurnitureKind = FurnitureKind> {
  id: RoomId
  name: string
  /** 門牌上的日文 */
  ja: string
  color: string
  /** 左右各多寬 */
  half: number
  /** 面向雪山的牆，以及靠鏡頭這一側走得到的盡頭 */
  back: number
  front: number
  doors: readonly Door[]
  furniture: readonly Furniture<K>[]
}

export const HALF_WIDTH = 11
export const BACK = -7
export const FRONT = 6
/** 飯店大門 */
export const DOOR = { x: -7.7, width: 2.6 }

export const FURNITURE: readonly Furniture<HallKind>[] = [
  { kind: 'hearth', x: 1.6, z: -6.1, w: 3.6, d: 1.8, turn: 0 },
  { kind: 'sofa', x: -1.9, z: -2.7, w: 1.3, d: 3, turn: 1 },
  { kind: 'sofa', x: 5.1, z: -2.7, w: 1.3, d: 3, turn: 3 },
  { kind: 'armchair', x: 1.6, z: 0.7, w: 1.4, d: 1.3, turn: 2 },
  { kind: 'table', x: 1.6, z: -2.6, w: 1.7, d: 1.7, turn: 0 },
  { kind: 'counter', x: 8.3, z: 1.6, w: 1.2, d: 4.6, turn: 3 },
  { kind: 'shelf', x: 10.6, z: 1.6, w: 0.8, d: 4.2, turn: 3 },
  { kind: 'tree', x: 8.8, z: -4.7, w: 2.6, d: 2.6, turn: 0 },
  { kind: 'rack', x: -10.4, z: -4, w: 1.1, d: 2.6, turn: 1 },
  { kind: 'bench', x: 4.85, z: -6.4, w: 2.8, d: 1, turn: 0 },
  { kind: 'lamp', x: -2.9, z: -5.9, w: 0.7, d: 0.7, turn: 0 },
  { kind: 'plant', x: -5.3, z: -6.3, w: 0.9, d: 0.9, turn: 0 },
  { kind: 'plant', x: 10.2, z: 5.2, w: 0.9, d: 0.9, turn: 0 },
]

const ROOM_DOOR = 1.9

/** 兩件家具不是靠在一起，就是留一個人走得過去的寬度（0.9 公尺以上），不然會卡在中間。 */
export const ROOMS: { readonly [K in RoomId]: Room<K extends 'lobby' ? HallKind : CosyKind> } = {
  lobby: {
    id: 'lobby', name: say.names.rooms.lobby, ja: 'ロビー', color: '#c25a0a', half: HALF_WIDTH, back: BACK, front: FRONT,
    doors: [
      { to: 'outside', wall: 'back', at: DOOR.x, width: DOOR.width },
      { to: 'puppy', wall: 'left', at: -0.9, width: ROOM_DOOR },
      { to: 'bird', wall: 'left', at: 1.7, width: ROOM_DOOR },
      { to: 'onsen', wall: 'left', at: 4.3, width: ROOM_DOOR },
    ],
    furniture: FURNITURE,
  },
  puppy: {
    id: 'puppy', name: say.names.rooms.puppy, ja: 'わんこの部屋', color: '#2f7fd0', half: 5.5, back: -4, front: 4,
    doors: [{ to: 'lobby', wall: 'right', at: 1.6, width: ROOM_DOOR }],
    furniture: [
      { kind: 'cloudbed', x: -3.3, z: -2.3, w: 2.6, d: 3.2, turn: 0 },
      { kind: 'starlamp', x: -1.7, z: -3.6, w: 0.6, d: 0.6, turn: 0 },
      { kind: 'cloudsofa', x: 1.7, z: -3.1, w: 3.2, d: 1.3, turn: 0 },
      { kind: 'cafe', x: 1.7, z: -0.7, w: 1.3, d: 1.3, turn: 0 },
      { kind: 'plush', x: 4.3, z: -2.9, w: 1.9, d: 1.7, turn: 0 },
      { kind: 'toyshelf', x: -5.1, z: 1.5, w: 0.8, d: 2.2, turn: 1 },
      { kind: 'puff', x: -2.2, z: 1.7, w: 1.3, d: 1.3, turn: 0 },
    ],
  },
  bird: {
    id: 'bird', name: say.names.rooms.bird, ja: 'シマエナガの部屋', color: '#8a5a3c', half: 5.5, back: -4, front: 4,
    doors: [{ to: 'lobby', wall: 'right', at: 1.6, width: ROOM_DOOR }],
    furniture: [
      { kind: 'nestbed', x: -3.4, z: -2.2, w: 3.2, d: 3.4, turn: 0 },
      { kind: 'plushbird', x: -1.05, z: -3.1, w: 1.5, d: 1.4, turn: 0 },
      { kind: 'egg', x: 2, z: -2.9, w: 1.9, d: 1.7, turn: 0 },
      { kind: 'birch', x: 4.5, z: -3.1, w: 1.2, d: 1.2, turn: 0 },
      { kind: 'mushroom', x: -0.6, z: 0.3, w: 0.9, d: 0.9, turn: 1 },
      // 左右多留了放腳的地方
      { kind: 'stump', x: 0.8, z: 0.3, w: 1.9, d: 1.2, turn: 0 },
      { kind: 'mushroom', x: 2.2, z: 0.3, w: 0.9, d: 0.9, turn: 3 },
      { kind: 'nook', x: -5.1, z: 1.6, w: 0.8, d: 2.2, turn: 1 },
    ],
  },
  onsen: {
    id: 'onsen', name: say.names.rooms.onsen, ja: '露天風呂', color: '#24689c', half: 7, back: -5, front: 4.5,
    doors: [{ to: 'lobby', wall: 'right', at: 2.2, width: ROOM_DOOR }],
    furniture: [
      { kind: 'pool', x: -1.2, z: -2.6, w: 8.4, d: 4.8, turn: 0 },
      { kind: 'lantern', x: 3.5, z: -4.2, w: 0.9, d: 0.9, turn: 0 },
      { kind: 'pine', x: 6.1, z: -4, w: 1.4, d: 1.4, turn: 0 },
      { kind: 'settle', x: 3.5, z: -1.5, w: 1, d: 2.8, turn: 3 },
      { kind: 'towels', x: 6.6, z: -1.1, w: 0.7, d: 1.6, turn: 3 },
      { kind: 'washing', x: -6.3, z: 2.7, w: 1.2, d: 2.6, turn: 1 },
    ],
  },
}

/** 坐著、躺在床上、泡在溫泉裡 */
export type Ease = 'sit' | 'lie' | 'soak'
/** 可以休息的位置。躺著時 x、z 是腳的位置，頭在 heading 的反方向；y 是坐墊或床墊多高。 */
export interface Perch { how: Ease; x: number; y: number; z: number; heading: number }

/** 家具正面朝 +z 時，坐或躺的位置；turn 是面向哪邊，和家具的 turn 相加。 */
interface Seat { x: number; y: number; z: number; how?: Ease; turn?: number }
const SEATS: Partial<Record<FurnitureKind, readonly Seat[]>> = {
  sofa: [{ x: -0.62, y: 0.7, z: 0.35 }, { x: 0.62, y: 0.7, z: 0.35 }],
  armchair: [{ x: 0, y: 0.7, z: 0.35 }],
  bench: [{ x: -0.65, y: 0.68, z: 0.2 }, { x: 0.65, y: 0.62, z: 0.2 }],
  cloudbed: [{ x: 0, y: 0.62, z: 1.05, how: 'lie' }],
  nestbed: [{ x: 0, y: 0.62, z: 1.22, how: 'lie' }],
  cloudsofa: [{ x: -0.65, y: 0.7, z: 0.35 }, { x: 0.65, y: 0.7, z: 0.35 }],
  puff: [{ x: 0, y: 0.56, z: 0.18 }],
  egg: [{ x: 0, y: 0.66, z: 0.4 }],
  mushroom: [{ x: 0, y: 0.58, z: 0.12 }],
  settle: [{ x: -0.65, y: 0.62, z: 0.2 }, { x: 0.65, y: 0.62, z: 0.2 }],
  washing: [{ x: -0.7, y: 0.42, z: 0.15, turn: 2 }],
  pool: [{ x: 0, y: 0, z: -0.7, how: 'soak' }, { x: -3.1, y: 0, z: 0, how: 'soak', turn: 1 }, { x: 3.1, y: 0, z: 0, how: 'soak', turn: 3 }],
}

export const perchesOf = (f: Furniture): Perch[] => (SEATS[f.kind] ?? []).map(({ x, y, z, how = 'sit', turn = 0 }) => {
  const a = (f.turn * Math.PI) / 2, sin = Math.sin(a), cos = Math.cos(a)
  return { how, x: f.x + x * cos + z * sin, y, z: f.z - x * sin + z * cos, heading: Math.PI - a - (turn * Math.PI) / 2 }
})

/** 門口在哪裡，以及走進來要面向哪邊。 */
export function doorway({ half, back }: Room, { wall, at }: Door) {
  if (wall === 'back') return { x: at, z: back, heading: Math.PI }
  return wall === 'left' ? { x: -half, z: at, heading: Math.PI / 2 } : { x: half, z: at, heading: -Math.PI / 2 }
}
