import { say } from '../text'

export interface Outfit {
  id: string
  name: string
  price: number
  hatShape: 'beanie' | 'bear' | 'bunny'
  jacket: string
  pants: string
  hat: string
  /** 帽緣、手套、靴子 */
  trim: string
  /** 雪板、圍巾、雪鏡框 */
  accent: string
  lens: string
}

export const OUTFITS: Outfit[] = [
  { id: 'courier', get name() { return say.names.outfits.courier }, price: 0, hatShape: 'beanie', jacket: '#e8402f', pants: '#1d355f', hat: '#1d355f', trim: '#fff1d6', accent: '#ffc531', lens: '#39c0e8' },
  { id: 'mint', get name() { return say.names.outfits.mint }, price: 150, hatShape: 'beanie', jacket: '#45b8a2', pants: '#f3ede0', hat: '#f7a58f', trim: '#fffaf0', accent: '#ff7d5c', lens: '#ffd257' },
  { id: 'sakura', get name() { return say.names.outfits.sakura }, price: 300, hatShape: 'beanie', jacket: '#f58fae', pants: '#5b4a86', hat: '#fff4f7', trim: '#ffffff', accent: '#79c8f2', lens: '#b58cff' },
  { id: 'aurora', get name() { return say.names.outfits.aurora }, price: 500, hatShape: 'beanie', jacket: '#4a50d0', pants: '#1c2150', hat: '#1c2150', trim: '#c9d4ff', accent: '#35e0a6', lens: '#7dffd4' },
  { id: 'bear', get name() { return say.names.outfits.bear }, price: 800, hatShape: 'bear', jacket: '#3f8f5f', pants: '#6b4a35', hat: '#a87449', trim: '#f4dcb8', accent: '#e8402f', lens: '#ffcf5a' },
  { id: 'bunny', get name() { return say.names.outfits.bunny }, price: 1200, hatShape: 'bunny', jacket: '#7fb8ee', pants: '#e9eefb', hat: '#ffffff', trim: '#ffc9d9', accent: '#ff86a8', lens: '#5fd0f0' },
]

export const findOutfit = (id: string) => OUTFITS.find((o) => o.id === id) ?? OUTFITS[0]
