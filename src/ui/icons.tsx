import type { ThemeId } from '../game/themes'

/** 線條圖示，畫在 24×24 的格子裡，顏色跟著文字。旁邊沒有字的按鈕要自己加 aria-label。 */
const PATHS = {
  back: 'M15 5l-7 7l7 7',
  info: 'M12 11v6M12 7.2v.1',
  close: 'M6 6l12 12M18 6L6 18',
  friends: 'M8.5 11a3.5 3.5 0 1 0 0-7a3.5 3.5 0 1 0 0 7M2.5 20c0-3.5 2.5-6 6-6s6 2.5 6 6M16 4.3a3.5 3.5 0 0 1 0 6.5M18 14.5c2.2.8 3.5 2.9 3.5 5.5',
  person: 'M12 11.5a4 4 0 1 0 0-8a4 4 0 1 0 0 8M4.5 20.5c0-4 3-6.5 7.5-6.5s7.5 2.5 7.5 6.5',
  cloud: 'M7 19a4.5 4.5 0 0 1-.5-9a6 6 0 0 1 11.4 1A4 4 0 0 1 17.5 19Z',
  send: 'M21 3L10 14M21 3l-7 18l-4-7l-7-4Z',
  flag: 'M6 21V4M6 5h12v8H6',
  length: 'M4 12h16M7.5 8.5L4 12l3.5 3.5M16.5 8.5L20 12l-3.5 3.5',
  drop: 'M3 6l6 6l3-3l8 9M20 12v6h-6',
  more: 'M5 12v.1M12 12v.1M19 12v.1',
  swap: 'M4 8h14M14.5 4.5L18 8l-3.5 3.5M20 16H6M9.5 12.5L6 16l3.5 3.5',
  check: 'M5 12.5l4.5 4.5L19 7',
  dawn: 'M3 18h18M7 18a5 5 0 0 1 10 0M12 9V4M9.5 6.5L12 4l2.5 2.5M4.5 11l1.5 1M19.5 11l-1.5 1',
  ice: 'M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4',
  dusk: 'M3 18h18M7 18a5 5 0 0 1 10 0M12 4v5M9.5 6.5L12 9l2.5-2.5M4.5 11l1.5 1M19.5 11l-1.5 1',
  night: 'M19.5 14.5A8 8 0 0 1 9.5 4.5A8 8 0 1 0 19.5 14.5Z',
} satisfies Record<ThemeId | string, string>

export const Icon = ({ name, size = 24 }: { name: keyof typeof PATHS; size?: number }) => (
  <svg className="icon" aria-hidden="true" width={size} height={size} viewBox="0 0 24 24"><path d={PATHS[name]} /></svg>
)
/** 最適合這條賽道的雪板 */
export const Star = () => <svg className="star" aria-hidden="true" viewBox="0 0 24 24"><path d="M12 2.8l2.8 5.9l6.4.8l-4.7 4.5l1.2 6.4L12 17.3l-5.7 3.1l1.2-6.4L2.8 9.5l6.4-.8Z" /></svg>
export const Flame = () => <svg aria-hidden="true" width="14" height="16" viewBox="0 0 14 16"><path fill="#d93424" d="M7 .5C8 3.5 12.8 5.5 12.8 10A5.8 5.8 0 0 1 1.2 10C1.2 7.5 2.8 6.5 3.5 4.5C4.5 5 5 6 5 7C6.5 5.5 7 3 7 .5Z" /></svg>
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
