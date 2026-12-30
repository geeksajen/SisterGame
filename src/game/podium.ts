import type { Track } from './gates'
import type { Resort } from './resort'

/** 對戰比完時，頒獎台放在終點線後面的哪裡。 */
export interface PodiumSpot { x: number; z: number; heading: number }

/** 鏡頭在頒獎台前面多遠 */
export const LENS = 11.5
/** 頒獎台兩邊要空出多寬 */
export const STAGE_HALF = 2.6
/** 先試離終點線這麼遠，擋住了就換下一個 */
const TRIES = [9, 7, 11, 5, 3, 13]

/** 頒獎台前面 ahead、右邊 aside 公尺的地方。 */
export const beside = ({ x, z, heading }: PodiumSpot, ahead: number, aside: number) => ({
  x: x + Math.sin(heading) * ahead + Math.cos(heading) * aside, z: z - Math.cos(heading) * ahead + Math.sin(heading) * aside,
})
/** 從頒獎台到鏡頭之間，有沒有樹、柱子或房子擋住。 */
export function isOpen(resort: Resort, spot: PodiumSpot) {
  for (let ahead = -1.5; ahead <= LENS + 1; ahead += 1) {
    const half = STAGE_HALF * Math.min(1, 1.25 - ahead / LENS) + 0.4
    for (let aside = -half; aside <= half; aside += half / 3) {
      const { x, z } = beside(spot, ahead, aside)
      if (resort.solidAt(x, z)) return false
    }
  }
  return true
}
export function podiumOf({ finish, resort }: Track): PodiumSpot {
  const at = (ahead: number) => ({ ...beside(finish, ahead, 0), heading: finish.heading })
  return at(TRIES.find((ahead) => isOpen(resort, at(ahead))) ?? TRIES[0])
}
