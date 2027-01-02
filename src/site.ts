/** 遊戲的新網址和原本在 GitHub Pages 的網址，結尾都要有斜線。舊網址已經不再發布新版。 */
export const HOME: string = 'https://powshi.com/'
export const OLD_HOME: string = 'https://geeksajen.github.io/SisterGame/'

/**
 * 搬家了沒。true 時打開舊網址就帶著進度到新網址（move.ts）。舊網址不再發布了，不要改回 false。
 */
export const MOVED: boolean = true

/**
 * 對外用的網址。貼到聊天軟體時的預覽圖，以及桌面版複製出來的挑戰連結，都要用到完整的網址。
 */
export const SITE = MOVED ? HOME : OLD_HOME
