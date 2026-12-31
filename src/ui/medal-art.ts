import { MEDALS, type MedalId, type MedalKind, type Rim } from '../game/medals'

/** 徽章的圖案，畫在 100×100 的格子裡。形狀和底色是哪一類，外圈是難度，中間是做了什麼。加新的徽章就在 ART 加一筆。 */

const RED = '#d93424', GOLD = '#ffc531', INK = '#14284a', ICE = '#dfe8f7'
const RIMS: Record<Rim, string> = { white: '#fff', silver: '#a9b8d2', gold: GOLD }
const PEAK = 'M50 5L94 34Q97 37 96 41L86 85Q84 93 76 93H24Q16 93 14 85L4 41Q3 37 6 34Z'
const HEX = 'M50 4L90 25Q95 28 95 33V67Q95 72 90 75L50 96L10 75Q5 72 5 67V33Q5 28 10 25Z'
const KITE = 'M44 7Q50 2 56 7L93 44Q98 50 93 56L56 93Q50 98 44 93L7 56Q2 50 7 44Z'
const ROUND = 'M50 5A45 45 0 1 1 49.9 5Z'
const SHIELD = 'M12 8H88Q93 8 93 13V66Q93 70 89 72L54 94Q50 97 46 94L11 72Q7 70 7 66V13Q7 8 12 8Z'
const BUBBLE = 'M27 8H73Q94 8 94 29V59Q94 80 73 80H52L34 95Q30 98 30 92V80H27Q6 80 6 59V29Q6 8 27 8Z'
const KINDS: Record<MedalKind, readonly [shape: string, fill: string]> = {
  explore: [PEAK, '#1b62d1'], ride: [HEX, RED], air: [KITE, '#f08a12'], life: [ROUND, '#0c7f78'], race: [SHIELD, INK], friend: [BUBBLE, '#1fb866'],
}

const fill = (d: string, color = '#fff') => `<path d="${d}" fill="${color}"/>`
const line = (d: string, color = '#fff', width = 6) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`
const dot = (x: number, y: number, r: number, color = '#fff') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/>`
const text = (words: string | number, x: number, y: number, size: number) => `<text x="${x}" y="${y}" font-size="${size}" fill="#fff" text-anchor="middle" font-weight="900">${words}</text>`
const put = (x: number, y: number, size: number, art: string) => `<g transform="translate(${x} ${y}) scale(${size})">${art}</g>`
const mountain = (x: number, y: number, size: number) => put(x, y, size, fill('M-26 18L-4-18L8 0L13-6L28 18Z', ICE) + fill('M-4-18L8 0L3 5L-3-1L-9 6L-14-2Z'))
const crown = (x: number, y: number, size: number) => put(x, y, size, fill('M-14 9L-16-7L-7-1L0-12L7-1L16-7L14 9Z', GOLD))
const flame = (x: number, y: number, size: number) => put(x, y, size, fill('M0-20C3-10 17-4 17 8A17 15 0 0 1-17 8C-17 0-12-3-10-9C-7-7-6-4-6-1C-1-6 0-12 0-20Z', '#ff5a48') + fill('M1-3C2 2 9 4 9 11A8.500 8 0 0 1-8 11C-8 6-4 5-3 1C-1 2 0 4 0 5C1 3 1 0 1-3Z', GOLD))
const gate = (x: number, color: string) => put(x, 40, 0.85, line('M-14-16V18M14-16V18', '#fff', 4) + fill('M-14-16H14V0H-14Z', color))

/** step 是這一級的目標，level 是第幾級 */
const ART: Record<MedalId, (step: number, level: number) => string> = {
  first: () => line('M30 26C62 30 34 46 52 54S66 66 58 78', ICE) + line('M66 76V38', '#fff', 5) + fill('M66 36L84 45L66 54Z', GOLD) + dot(29, 26, 6),
  tour: () => [[36, 42], [66, 42], [36, 72], [66, 72]].map(([x, y]) => mountain(x, y, 0.62)).join(''),
  whole: (_, level) => mountain(50, 60, 1.15) + dot(68, 34, 15) + `<circle cx="68" cy="34" r="13" fill="none" stroke="${RED}" stroke-width="4"/>` +
    (level > 1 ? `<text x="68" y="41" font-size="20" fill="${RED}" text-anchor="middle" font-weight="900">${level}</text>` : line('M62 34l4.500 4.500L74 30', RED, 4)),
  shrine: () => fill('M20 32Q50 40 80 32L82 41Q50 47 18 41ZM27 41h8v43h-8ZM65 41h8v43h-8ZM27 49h46v6H27Z', RED) + fill('M37 63L38 58L45 62H55L62 58L63 63Q66 82 50 82T37 63Z') + dot(45, 69, 2.2, INK) + dot(55, 69, 2.2, INK),
  flow: () => line('M34 22C76 30 22 46 50 53S72 70 38 80', '#fff', 8) + line('M56 22C98 32 44 46 72 55S90 72 60 82', GOLD, 5),
  king: () => mountain(50, 64, 1.35) + crown(46, 27, 1.15),
  spin: () => line('M72 34A27 27 0 1 0 77 55', '#fff', 7) + fill('M80 22V42H60Z') + text(360, 50, 57, 19),
  animals: () => fill('M36 48Q28 18 37 17T46 42H54Q54 18 63 17T64 48Q74 56 72 68Q68 82 50 82T28 68Q26 56 36 48Z') + dot(41, 61, 3.5, INK) + dot(59, 61, 3.5, INK) + fill('M46 68H54L50 73Z', RED) + line('M38 26V38M62 26V38', '#ffc9d9', 4),
  soak: () => fill('M24 58V44Q24 34 36 34H60Q76 34 76 48V58Z', '#c08a5a') + dot(32, 36, 5, '#a8703f') + dot(62, 44, 3, INK) + dot(75, 48, 3, INK) + `<rect x="44" y="24" width="12" height="9" rx="4" fill="${GOLD}"/>` +
    fill('M12 58Q20 52 28 58T44 58T60 58T76 58T88 58Q84 84 50 84T12 58Z', ICE) + line('M30 25Q26 20 30 15M70 27Q66 22 70 17', '#fff', 4),
  clean: () => gate(32, '#ff5a48') + gate(68, '#3f8cff') + line('M50 22C58 36 42 46 50 60V76', GOLD),
  daily: (step) => flame(50, 40, 1.25) + text(step, 50, 86, 20),
  duel: () => dot(33, 36, 9, GOLD) + fill('M19 66Q19 48 33 48T47 66Z', GOLD) + dot(67, 36, 9) + fill('M53 66Q53 48 67 48T81 66Z'),
}

/** 一枚徽章的 svg 內容。level 是拿到第幾級，0 是還沒拿到，畫成虛線的影子。clip 是這一枚專用的記號，圖案才不會超出外框。 */
export function medalArt(id: MedalId, level: number, clip: string) {
  const { kind, steps } = MEDALS.find((m) => m.id === id)!, [shape, color] = KINDS[kind], [goal, rim] = steps[Math.max(0, level - 1)], art = ART[id](goal, level)
  if (!level) return `<path d="${shape}" fill="#0b1a35" fill-opacity=".34" stroke="#fff" stroke-opacity=".45" stroke-width="3.5" stroke-dasharray="7 6"/><g class="faint">${art}</g>`
  const inner = `transform="translate(5 5) scale(.9)" d="${shape}"`
  return `<clipPath id="${clip}"><path ${inner}/></clipPath><path d="${shape}" transform="translate(0 6)" fill="#0b1a35" fill-opacity=".4"/><path d="${shape}" fill="${RIMS[rim]}" stroke="${RIMS[rim]}" stroke-width="7" stroke-linejoin="round"/>
    <g clip-path="url(#${clip})"><path ${inner} fill="${color}"/><path d="M-10-10H65L22 110H-10Z" fill="#fff" fill-opacity=".13"/><g transform="translate(6.5 6.5) scale(.87)">${art}</g></g>`
}
