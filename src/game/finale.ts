import { beside, isOpen, type PodiumSpot } from './podium'
import type { Resort, Run } from './resort'

/** 滑完一趟，兩個人回頭看鏡頭時站在哪裡：終點線往上一點的雪道上，鏡頭在坡下，身後是剛滑下來的山。 */

/** 先試往上這麼多公尺，擋住了就換下一個 */
const TRIES = [24, 32, 18, 42, 55, 12, 70, 90, 115, 140]
/** 也可以站在中線左右幾公尺 */
const ASIDES = [0, -4, 4, -7, 7]

/** x、z 是滑到的地方，run 是最後滑的那條。沒有一個地方是空的，就站在第一個。 */
export function finaleOf(resort: Resort, x: number, z: number, run: Run | null): PodiumSpot {
  const line = resort.toFinish(x, z, run), here = resort.near(line.x, line.z), on = here.find((n) => n.run === run) ?? here[0]
  const tries = on ? TRIES.filter((back) => back < on.along).flatMap((back) => ASIDES.map((aside) => {
    const { heading, ...at } = resort.pointOn(on.run, on.along - back)
    return { ...beside({ ...at, heading }, 0, aside), heading }
  })) : []
  // 雪道的兩側可能是樹林，所以先找在滑道裡面的
  return tries.find((spot) => resort.clearance(spot.x, spot.z) < 0 && isOpen(resort, spot)) ?? tries.find((spot) => isOpen(resort, spot)) ?? tries[0] ?? { x, z, heading: 0 }
}
