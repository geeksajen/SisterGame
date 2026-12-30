import { BitReader, BitWriter } from './bits'
import { cleanName, markOf, SOMEONE } from './challenge'
import type { Resort, Run } from './resort'
import { RESORTS, type ResortId } from './resorts'

/**
 * 分享雪道：把「哪座雪場的哪一條」和是誰分享的寫成很短的一串字，放進網址。朋友打開就站在那條雪道的入口，沒有輸贏。
 * 內容來自別人，讀的時候每一項都要檢查。main.ts 會用到，所以不要 import 滑行規則。
 */
export interface RunInvite {
  /** 誰分享的 */
  name: string
  resort: ResortId
  /** 雪道的記號，要有雪場資料才知道是哪一條 */
  run: number
}

/** 網址裡放分享的地方。已經傳出去的連結都靠它，不能改 */
export const RUN_LINK = '#r='
/** 寫法改了就加一，舊的要照樣讀得出來 */
const VERSION = 1
const MARK = 16
const CHECK = 12
/** 最後固定加一個英文字母。有些聊天軟體會把網址結尾的符號切掉 */
const TAIL = 'a'

/** 用官網的日文名稱認，中文譯名改了，以前的連結還是能用。 */
export const markOfRun = (run: Pick<Run, 'ja'>) => markOf(run.ja, MARK)

/** 寫完內容以後，加上是誰分享的和檢查碼。分享賽道的連結也用這個。 */
export function sign(to: BitWriter, name: string) {
  const letters = new TextEncoder().encode(cleanName(name))
  to.raw(letters.length, 6)
  for (const byte of letters) to.raw(byte, 8)
  const text = to.toString(), check = new BitWriter()
  check.raw(markOf(text, CHECK), CHECK)
  return text + check + TAIL
}
/** 內容讀完以後，讀出是誰分享的；缺了或被改過是 null。 */
export function readSigned(code: string, from: BitReader) {
  const letters = Uint8Array.from({ length: from.raw(6) }, () => from.raw(8)), { length } = from
  if (new BitReader(code.slice(length)).raw(CHECK) !== markOf(code.slice(0, length), CHECK)) return null
  return cleanName(new TextDecoder().decode(letters)) || SOMEONE
}

export function writeInvite({ name, resort, run }: RunInvite) {
  const to = new BitWriter()
  to.raw(VERSION, 6)
  to.raw(markOf(resort), MARK)
  to.raw(run, MARK)
  return sign(to, name)
}

/** 從網址或貼上的一段文字裡找分享的雪道；沒有的話是 null，有但是讀不出來是 'lost'。 */
export function findInvite(text: string): RunInvite | 'lost' | null {
  const code = text.match(/(?:#|%23)r(?:=|%3D)([\w-]*)/i)?.[1]
  if (code === undefined) return null
  try {
    const from = new BitReader(code)
    if (from.raw(6) !== VERSION) return 'lost'
    const mark = from.raw(MARK), run = from.raw(MARK), name = readSigned(code, from)
    const resort = RESORTS.find((r) => markOf(r.id) === mark)
    if (!resort || name === null) return 'lost'
    return { name, resort: resort.id, run }
  } catch (error) {
    if (error instanceof RangeError) return 'lost'
    throw error
  }
}

/** 分享的是哪一條。同一條在地圖上分成好幾段時，從最長的那段滑；已經沒有這條了是 null。 */
export function runOf({ resort, run }: RunInvite, place: Resort): Run | null {
  if (place.id !== resort) return null
  return place.trails.filter((r) => place.shareable(r) && (markOfRun(r) === run || (r.was && markOf(r.was, MARK) === run))).reduce<Run | null>((a, b) => (a && a.length >= b.length ? a : b), null)
}
