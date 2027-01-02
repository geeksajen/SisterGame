import type { ThemeId } from '../game/themes'

/** 線條圖示，畫在 24×24 的格子裡，顏色跟著文字。旁邊沒有字的按鈕要自己加 aria-label。 */
const PATHS = {
  back: 'M15 5l-7 7l7 7',
  info: 'M12 11v6M12 7.2v.1',
  close: 'M6 6l12 12M18 6L6 18',
  friends: 'M8.5 11a3.5 3.5 0 1 0 0-7a3.5 3.5 0 1 0 0 7M2.5 20c0-3.5 2.5-6 6-6s6 2.5 6 6M16 4.3a3.5 3.5 0 0 1 0 6.5M18 14.5c2.2.8 3.5 2.9 3.5 5.5',
  person: 'M12 11.5a4 4 0 1 0 0-8a4 4 0 1 0 0 8M4.5 20.5c0-4 3-6.5 7.5-6.5s7.5 2.5 7.5 6.5',
  passport: 'M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2M12 6.8a3.4 3.4 0 1 0 0 6.8a3.4 3.4 0 1 0 0-6.8M9 17.3h6',
  cloud: 'M7 19a4.5 4.5 0 0 1-.5-9a6 6 0 0 1 11.4 1A4 4 0 0 1 17.5 19Z',
  camera: 'M4 7.5h3.5L9 5h6l1.5 2.5H20a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5H4a1.5 1.5 0 0 1-1.5-1.5V9A1.5 1.5 0 0 1 4 7.5M12 9.8a3.4 3.4 0 1 0 0 6.8a3.4 3.4 0 1 0 0-6.8',
  send: 'M21 3L10 14M21 3l-7 18l-4-7l-7-4Z',
  copy: 'M10 8h9a1.5 1.5 0 0 1 1.5 1.5v9.5a1.5 1.5 0 0 1-1.5 1.5h-9a1.5 1.5 0 0 1-1.5-1.5V9.5A1.5 1.5 0 0 1 10 8M5 16H4a1 1 0 0 1-1-1V4.5A1.5 1.5 0 0 1 4.5 3H14a1 1 0 0 1 1 1v1',
  flag: 'M6 21V4M6 5h12v8H6',
  length: 'M4 12h16M7.5 8.5L4 12l3.5 3.5M16.5 8.5L20 12l-3.5 3.5',
  drop: 'M3 6l6 6l3-3l8 9M20 12v6h-6',
  more: 'M5 12v.1M12 12v.1M19 12v.1',
  expand: 'M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7',
  turn: 'M20 8c-2-2-5-3-8-3c-5 0-9 2-9 5s4 5 9 5h3M12 11.5l3.5 3.5-3.5 3.5M20 8V4M20 8h-4',
  swap: 'M4 8h14M14.5 4.5L18 8l-3.5 3.5M20 16H6M9.5 12.5L6 16l3.5 3.5',
  check: 'M5 12.5l4.5 4.5L19 7',
  dawn: 'M3 18h18M7 18a5 5 0 0 1 10 0M12 9V4M9.5 6.5L12 4l2.5 2.5M4.5 11l1.5 1M19.5 11l-1.5 1',
  ice: 'M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4',
  dusk: 'M3 18h18M7 18a5 5 0 0 1 10 0M12 4v5M9.5 6.5L12 9l2.5-2.5M4.5 11l1.5 1M19.5 11l-1.5 1',
  gear: 'M9.4 5.5L10 2.3L14 2.3L14.6 5.5L16.3 6.5L19.4 5.4L21.4 8.9L18.9 11L18.9 13L21.4 15.1L19.4 18.6L16.3 17.5L14.6 18.5L14 21.7L10 21.7L9.4 18.5L7.7 17.5L4.6 18.6L2.6 15.1L5.1 13L5.1 11L2.6 8.9L4.6 5.4L7.7 6.5ZM12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6',
  sound: 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5ZM15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11',
  muted: 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5ZM16 9.5l5 5M21 9.5l-5 5',
  pin: 'M12 21s7-6.2 7-11.5a7 7 0 0 0-14 0C5 14.8 12 21 12 21ZM12 7.3a2.3 2.3 0 1 0 0 4.6a2.3 2.3 0 1 0 0-4.6',
  parcel: 'M4 8l8-4l8 4v8l-8 4l-8-4ZM4 8l8 4l8-4M12 12v8',
  saved: 'M7 19a4.5 4.5 0 0 1-.5-9a6 6 0 0 1 11.4 1A4 4 0 0 1 17.5 19ZM9.3 14l2 2l3.5-3.8',
  pen: 'M4 20l1-4.5L16 4.5l3.5 3.5L8.5 19Z',
  hanger: 'M9 5a3 3 0 1 1 4 2.8c-.7.3-1 .8-1 1.7L21 16.5c.8.6.4 2-.7 2H3.7c-1.1 0-1.5-1.4-.7-2L12 9.5',
  house: 'M3.5 11.5L12 4l8.5 7.5M6 9.5V20h12V9.5M10 20v-5.5h4V20',
  watch: 'M12 21a7.5 7.5 0 1 0 0-15a7.5 7.5 0 1 0 0 15M12 10v3.5l2.3 1.7M9.5 2.5h5M12 2.5V6M18.5 6l1.3 1.3',
  again: 'M5 8.5A8 8 0 1 1 4 13M4.5 3.5v5.5h5.5',
  slope: 'M12 21V8M7 12.5L12 7l5 5.5M5 3h14',
  mountain: 'M2.5 19L9 7l4 7l2.5-4L21.5 19Z',
  jump: 'M3 19c5 0 7-3 8-8M8 12.5L11 10l2.5 3M15 6h6M18 3l3 3l-3 3',
  tap: 'M4 20h16M12 17V6M8 9.5L12 5.5l4 4',
  hold: 'M4 20h16M7 16.5h10M7 13h10M12 10V3.5M9 6l3-3l3 3',
  thumb: 'M8 3h8a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2M9 13h6M10.5 11L9 13l1.5 2M13.5 11l1.5 2l-1.5 2',
  pads: 'M4 7h16a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2M6 12h3M15.5 12H18',
  left: 'M8 3h8a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2M9.2 15v3M11 15v3',
  right: 'M8 3h8a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2M13 15v3M14.8 15v3',
  simple: 'M4 17a8 8 0 0 1 16 0M12 17l3.5-5',
  pro: 'M3 13a5 5 0 0 1 10 0M8 13l2-3M16 6v12M19 6h-3M19 12h-3M19 18h-3M3 18h10',
  night: 'M19.5 14.5A8 8 0 0 1 9.5 4.5A8 8 0 1 0 19.5 14.5Z',
} satisfies Record<ThemeId | string, string>

export type IconName = keyof typeof PATHS
export const Icon = ({ name, size = 24 }: { name: IconName; size?: number }) => (
  <svg className="icon" aria-hidden="true" width={size} height={size} viewBox="0 0 24 24"><path d={PATHS[name]} /></svg>
)
/** 最適合這條賽道的雪板 */
export const Star = () => <svg className="star" aria-hidden="true" viewBox="0 0 24 24"><path d="M12 2.8l2.8 5.9l6.4.8l-4.7 4.5l1.2 6.4L12 17.3l-5.7 3.1l1.2-6.4L2.8 9.5l6.4-.8Z" /></svg>
export const Flame = ({ size = 14 }: { size?: number }) => <svg aria-hidden="true" width={size} height={size * 8 / 7} viewBox="0 0 14 16"><path fill="#d93424" d="M7 .5C8 3.5 12.8 5.5 12.8 10A5.8 5.8 0 0 1 1.2 10C1.2 7.5 2.8 6.5 3.5 4.5C4.5 5 5 6 5 7C6.5 5.5 7 3 7 .5Z" /></svg>
/** Google 的標誌，登入按鈕規定要有 */
export const Google = () => (
  <svg aria-hidden="true" width="22" height="22" viewBox="0 0 48 48">
    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
  </svg>
)
export const Crown = () => <svg className="crown" aria-hidden="true" width="34" height="26" viewBox="0 0 34 26"><path d="M3 22L1.5 6l8.5 6L17 2l7 10l8.5-6L31 22Z" /></svg>
/** 兩支旗子，從中間滑過去 */
export const Through = () => (
  <svg className="through" aria-hidden="true" width="92" height="72" viewBox="0 0 92 72">
    <path className="trail" d="M60 4C66 20 30 26 42 42S52 62 46 68" /><path className="arrow" d="M39 61l7 7l8-6" />
    <path className="pole" d="M14 60V20M78 60V20" /><path className="cloth" d="M14 20h18v14H14ZM60 20h18v14H60Z" />
  </svg>
)
/** 穿過金色投遞圈 */
export const Hoop = () => (
  <svg className="hoop" aria-hidden="true" width="80" height="72" viewBox="0 0 80 72">
    <circle cx="44" cy="34" r="27" /><path className="trail" d="M3 60C16 60 26 52 40 40" />
    <path className="box" d="M37 25h20v18H37Z" /><path className="tape" d="M47 25v18" />
  </svg>
)
