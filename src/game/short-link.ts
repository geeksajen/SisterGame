/**
 * 短網址：挑戰碼存在資料庫，網址只留一個代號。資料庫連不上時，傳的人會改用整串都在網址裡的寫法（challenge.ts 的 LINK）。
 * main.ts 會用到，要保持很小。
 */
export const SHORT_LINK = '#s='
/** 代號用的字：沒有容易看錯的 0、O、1、I、L。firebase/database.rules.json 也有一份 */
export const SHORT_LETTERS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'
const LENGTH = 8
/** 資料庫收多長的挑戰碼，和 firebase/database.rules.json 一樣 */
export const LONGEST = 4000

/** 做一個新的代號。random 給一個 0 到 255 的亂數。 */
export function newShort(random: () => number) {
  let id = ''
  while (id.length < LENGTH) {
    // 除不盡的那幾個不用，每個字出現的機會才一樣
    const at = random()
    if (at < 256 - (256 % SHORT_LETTERS.length)) id += SHORT_LETTERS[at % SHORT_LETTERS.length]
  }
  return id
}

/** 從網址或貼上的訊息裡找代號；沒有就是 null。 */
export function findShort(text: string) {
  const found = text.match(/(?:#|%23)s(?:=|%3D)([a-z0-9]+)/i)?.[1].toUpperCase()
  return found && isShort(found) ? found : null
}
/** 是不是代號的樣子，要先換成大寫。 */
export const isShort = (id: string) => id.length === LENGTH && [...id].every((letter) => SHORT_LETTERS.includes(letter))

/** 資料庫給的是不是挑戰碼的樣子；裡面寫了什麼由 readChallenge 檢查。 */
export const isCode = (v: unknown): v is string => typeof v === 'string' && v.length <= LONGEST && /^[\w-]+$/.test(v)
