import { say } from '../text'

/**
 * 連續次數的圖案，五個級距。中心在 (0, 0)，單位是像素。
 * 分成 art（底圖）、num（數字）、tag（一句話）三層，各自動。
 */
const INK = '#14284a'
/** 每一級的數字多大、寫什麼、底圖和字的顏色 */
const LOOKS = [
  { size: 40, word: say.instruments.streak[0], fill: '#ffd23f', line: 7, lean: 0, tag: ['#fff', INK, 32, 16] },
  { size: 58, word: say.instruments.streak[1], fill: 'url(#streak2)', line: 9, lean: -10, tag: ['#fff', INK, 40, 17] },
  { size: 72, word: say.instruments.streak[2], fill: 'url(#streak3)', line: 11, lean: -10, tag: ['#e8321f', '#fff', 48, 20] },
  { size: 86, word: say.instruments.streak[3], fill: 'url(#streak4)', line: 13, lean: -10, tag: [INK, '#ffd23f', 54, 22] },
  { size: 98, word: say.instruments.streak[4], fill: 'url(#streak5)', line: 14, lean: -10, tag: ['#e8321f', '#fff', 62, 24] },
] as const

const gradient = (id: string, stops: [number, string][]) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${stops.map(([at, color]) => `<stop offset="${at}" stop-color="${color}"/>`).join('')}</linearGradient>`
const DEFS = `<defs>${gradient('streak2', [[0, '#ffe27a'], [1, '#ff9d2e']])}${gradient('streak3', [[0, '#ffb13b'], [1, '#e8321f']])}${gradient('streak4', [[0, '#fff6c9'], [0.55, '#ffc933'], [1, '#ff7a1f']])}${gradient('streak5', [[0, '#fff'], [0.5, '#ffe680'], [1, '#f5a800']])}<radialGradient id="streak-glow"><stop offset="0" stop-color="#fff3b0" stop-opacity=".95"/><stop offset="1" stop-color="#ffd23f" stop-opacity="0"/></radialGradient></defs>`

/** 一塊雪 */
export const chunk = (x: number, y: number, s: number, color = '#fff') =>
  `<path transform="translate(${x} ${y}) rotate(${x * 3})" d="M0 ${-s}L${s * 0.85} ${-s * 0.3}L${s * 0.55} ${s * 0.8}L${-s * 0.6} ${s * 0.75}L${-s * 0.9} ${-s * 0.25}Z" fill="${color}"/>`
const chunks = (list: [number, number, number, string?][]) => `<g class="bits">${list.map((c) => chunk(...c)).join('')}</g>`

function burst(points: number, outer: number, inner: number, seed: number) {
  let d = ''
  for (let i = 0; i < points * 2; i++) {
    const a = (Math.PI * i) / points - Math.PI / 2, r = i % 2 ? inner : outer * (1 + 0.16 * Math.sin(i * 7.3 * seed))
    d += `${i ? 'L' : 'M'}${(Math.cos(a) * r * 1.35).toFixed(1)} ${(Math.sin(a) * r).toFixed(1)}`
  }
  return `${d}Z`
}
function flame(height: number, half: number, tongues: number, seed: number) {
  let d = `M${-half} 34`
  for (let i = 0; i <= tongues; i++) {
    const x = -half + (2 * half * i) / tongues, h = height * (1 - 0.55 * Math.abs((i / tongues) * 2 - 1)) * (1 + 0.18 * Math.sin(i * 5 + seed))
    if (i) d += `L${(x - (half / tongues) * 1.05).toFixed(1)} ${(34 - h).toFixed(1)}`
    d += `L${x.toFixed(1)} ${(34 - h * 0.42).toFixed(1)}`
  }
  return `${d}L${half} 34Q0 58 ${-half} 34Z`
}

const EDGE = `stroke="${INK}" stroke-width="3" stroke-linejoin="round"`
const ART = [
  '',
  [[-14, 32], [0, 42], [14, 32]].map(([y, long]) => `<path class="dart" d="M-54 ${y - 2.6}L${-54 - long} ${y}L-54 ${y + 2.6}Z" fill="#fff"/>`).join(''),
  `<path d="${burst(11, 70, 45, 1)}" fill="#fff" ${EDGE}/><path d="${burst(11, 56, 37, 1.3)}" fill="#cfe3ff"/>${chunks([[-104, -26, 6], [106, -32, 7], [-98, 30, 5], [108, 22, 5], [70, -60, 5]])}`,
  `<path class="flame" d="${flame(118, 112, 7, 0)}" fill="#e8321f" ${EDGE}/><path class="flame two" d="${flame(92, 92, 6, 2)}" fill="#ff7a1f"/><path class="flame three" d="${flame(66, 70, 5, 4)}" fill="#ffd23f"/>${chunks([[-124, -34, 6, '#ffb13b'], [126, -46, 7, '#ffb13b'], [-108, -66, 4, '#ffd23f'], [98, -78, 5, '#ffd23f'], [132, 6, 5]])}`,
  `<g class="shine"><ellipse rx="185" ry="112" fill="url(#streak-glow)"/>${Array.from({ length: 16 }, (_, i) => {
    const a = (i * Math.PI) / 8, at = (b: number) => `${(Math.cos(b) * 190).toFixed(1)} ${(Math.sin(b) * 120).toFixed(1)}`
    return `<path d="M0 0L${at(a - 0.085)}L${at(a + 0.085)}Z" fill="#ffd23f" opacity="${i % 2 ? 0.55 : 0.9}"/>`
  }).join('')}</g><path d="M-140 40L-84 -34L-52 0L0 -84L50 -4L86 -38L140 40Z" fill="#4c78c9" ${EDGE}/><path d="M0 -84L50 -4L30 40L0 40Z" fill="#3a61ab"/><path d="M-84 -34L-66 -14L-80 -4L-90 -12L-104 -8Z M86 -38L70 -20L82 -8L94 -14L108 -8Z M0 -84L24 -46L10 -36L0 -46L-12 -34L-26 -44Z" fill="#fff"/>${chunks([[-150, -30, 7], [152, -36, 8], [-128, -70, 5], [122, -80, 6], [-160, 14, 5], [164, 12, 5], [46, -96, 5], [-50, -92, 5]])}`,
]

/** 第 level 級（1 到 5）連續 n 次的圖案；word 不寫就是這一級自己的字。 */
export function badge(n: number, level: number, word?: string) {
  const { size, fill, line, lean, tag: [paper, ink, down, tall], word: own } = LOOKS[level - 1], says = word ?? own, half = (says.length * tall * 1.02 + 22) / 2
  const text = (color: string, y: number) => `<text text-anchor="middle" y="${size * 0.36 + y}" font-size="${size}" letter-spacing="${-size * 0.03}" paint-order="stroke" fill="${color}" stroke="${INK}" stroke-width="${line}" stroke-linejoin="round">×${n}</text>`
  const tag = says && `<g transform="translate(0 ${down}) rotate(-3)"><path d="M${-half} ${-tall * 0.72}L${half + 5} ${-tall * 0.78}L${half} ${tall * 0.74}L${-half - 5} ${tall * 0.7}Z" fill="${paper}" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/><text text-anchor="middle" y="${tall * 0.36}" font-size="${tall}" fill="${ink}">${says}</text></g>`
  return `<svg viewBox="-190 -125 380 230" width="380" height="230">${DEFS}<g class="art">${ART[level - 1]}</g><g class="num"><g transform="skewX(${lean})">${text(INK, line * 0.35)}${text(fill, 0)}</g></g><g class="tag">${tag}</g></svg>`
}

/** 畫面四周的速度線：座標 -1 到 1，拉成畫面的大小。gold 是一半的線變金色。 */
export function rim(gold: boolean) {
  const count = gold ? 46 : 30
  return `<svg viewBox="-1 -1 2 2" preserveAspectRatio="none">${Array.from({ length: count }, (_, i) => {
    const a = (i / count) * Math.PI * 2 + 0.13 * Math.sin(i * 9), r = (gold ? 0.8 : 0.9) + 0.14 * Math.sin(i * 5.1), w = 0.012 + 0.008 * Math.sin(i * 3), at = (b: number, far: number) => `${(Math.cos(b) * far).toFixed(3)} ${(Math.sin(b) * far).toFixed(3)}`
    return `<path d="M${at(a, r)}L${at(a - w, 1.6)}L${at(a + w, 1.6)}Z" fill="${gold && i % 2 ? '#ffd23f' : '#fff'}"/>`
  }).join('')}</svg>`
}
