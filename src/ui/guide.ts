import { BOARDS, type Board, type BoardId } from '../game/carve'
import { say } from '../text'

/** 一塊雪板的說明，每一項都要一行放得下。 */
export interface Guide {
  /** 擅長什麼 */
  good: string
  /** 要留意什麼 */
  weak?: string
  /** 怎麼滑 */
  skill: string
}

export const GUIDE: Record<BoardId, Guide> = say.guide

/** 三種能力各幾格，1 到 5：和全部的雪板比。 */
export function traits(board: Board): [name: string, level: number][] {
  const level = (of: (b: Board) => number) => {
    const all = BOARDS.map(of), low = Math.min(...all)
    return 1 + Math.round(((of(board) - low) / (Math.max(...all) - low)) * 4)
  }
  return [[say.boards.turning, level((b) => b.quick)], [say.boards.gripping, level((b) => b.hold)], [say.boards.straight, level((b) => -b.friction)]]
}
