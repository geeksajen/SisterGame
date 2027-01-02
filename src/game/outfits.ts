import { say } from '../text'

export type Sparks = 'fire' | 'ice' | 'star'

export interface Outfit {
  id: string
  name: string
  price: number
  hatShape: 'beanie' | 'bear' | 'bunny' | 'fox' | 'none'
  jacket: string
  pants: string
  hat: string
  /** 帽緣、手套、靴子 */
  trim: string
  /** 雪板、圍巾、雪鏡框 */
  accent: string
  lens: string
  /** 頭髮；沒寫就是紅棕色 */
  hair?: string
  /** 整套的造型：身上和雪板上多的東西，形狀在 view/costumes.ts；這時不背小背包、不圍圍巾 */
  set?: 'ning' | 'fox' | 'yeti' | 'space'
  /** 身上會發亮的地方，例如冰晶和噴射背包的火；沒寫就和 accent 一樣 */
  glow?: string
  /** 滑過的地方留下什麼：狐火、碎冰、星星 */
  sparks?: Sparks
  /** 新上架的：還沒進更衣室看過的人，首頁會提醒。下次上新的時拿掉 */
  fresh?: true
}

/** 小甯：首頁揮手、第一趟帶路的也是她 */
export const NING = 'ning'

export const OUTFITS: Outfit[] = [
  { id: 'courier', get name() { return say.names.outfits.courier }, price: 0, hatShape: 'beanie', jacket: '#e8402f', pants: '#1d355f', hat: '#1d355f', trim: '#fff1d6', accent: '#ffc531', lens: '#39c0e8' },
  { id: NING, get name() { return say.names.outfits.ning }, price: 1000, hatShape: 'beanie', jacket: '#e5195f', pants: '#232c5c', hat: '#1d355f', trim: '#fff1d6', accent: '#ffc531', lens: '#39c0e8', hair: '#2b2329', set: 'ning', glow: '#c9e01f', fresh: true },
  { id: 'fox', get name() { return say.names.outfits.fox }, price: 1500, hatShape: 'fox', jacket: '#2b3a78', pants: '#f4ead6', hat: '#f08a2c', trim: '#d93424', accent: '#ffc531', lens: '#ff9a3c', set: 'fox', sparks: 'fire', fresh: true },
  { id: 'yeti', get name() { return say.names.outfits.yeti }, price: 1500, hatShape: 'none', jacket: '#6ecaf0', pants: '#3f97cb', hat: '#4aaede', trim: '#2c6fa3', accent: '#9ff0ff', lens: '#ffd257', set: 'yeti', glow: '#8deaff', sparks: 'ice', fresh: true },
  { id: 'space', get name() { return say.names.outfits.space }, price: 2000, hatShape: 'none', jacket: '#6a4bd8', pants: '#4a33a8', hat: '#ffffff', trim: '#ffffff', accent: '#ff7d3c', lens: '#ffb52e', set: 'space', glow: '#39d8ff', sparks: 'star', fresh: true },
  { id: 'mint', get name() { return say.names.outfits.mint }, price: 150, hatShape: 'beanie', jacket: '#45b8a2', pants: '#f3ede0', hat: '#f7a58f', trim: '#fffaf0', accent: '#ff7d5c', lens: '#ffd257' },
  { id: 'sakura', get name() { return say.names.outfits.sakura }, price: 300, hatShape: 'beanie', jacket: '#f58fae', pants: '#5b4a86', hat: '#fff4f7', trim: '#ffffff', accent: '#79c8f2', lens: '#b58cff' },
  { id: 'aurora', get name() { return say.names.outfits.aurora }, price: 500, hatShape: 'beanie', jacket: '#4a50d0', pants: '#1c2150', hat: '#1c2150', trim: '#c9d4ff', accent: '#35e0a6', lens: '#7dffd4' },
  { id: 'bear', get name() { return say.names.outfits.bear }, price: 800, hatShape: 'bear', jacket: '#3f8f5f', pants: '#6b4a35', hat: '#a87449', trim: '#f4dcb8', accent: '#e8402f', lens: '#ffcf5a' },
  { id: 'bunny', get name() { return say.names.outfits.bunny }, price: 1200, hatShape: 'bunny', jacket: '#7fb8ee', pants: '#e9eefb', hat: '#ffffff', trim: '#ffc9d9', accent: '#ff86a8', lens: '#5fd0f0' },
]

export const findOutfit = (id: string) => OUTFITS.find((o) => o.id === id) ?? OUTFITS[0]

/** 新上架、還沒看過也還沒有的造型。 */
export const unseen = ({ owned, viewed }: { owned: readonly string[]; viewed: readonly string[] }) => OUTFITS.filter((o) => o.fresh && !owned.includes(o.id) && !viewed.includes(o.id))
/** 更衣室裡站在後面的兩套，或首頁衣架上的三套：不是身上這套，還沒有的先、貴的先。 */
export const onDisplay = (owned: readonly string[], shown: string, count = 2) =>
  OUTFITS.filter((o) => o.id !== shown).sort((a, b) => Number(owned.includes(a.id)) - Number(owned.includes(b.id)) || b.price - a.price).slice(0, count)
