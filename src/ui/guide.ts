import { BOARDS, type Board, type BoardId } from '../game/carve'

/** 一塊雪板的說明，每一項都要一行放得下。 */
export interface Guide {
  /** 擅長什麼 */
  good: string
  /** 要留意什麼 */
  weak?: string
  /** 怎麼滑 */
  skill: string
}

export const GUIDE: Record<BoardId, Guide> = {
  sl: { good: '最短、轉得最快，小彎很俐落。', weak: '速度一快就抓不住雪。', skill: '短短點按，過了一門馬上換邊' },
  gs: { good: '轉彎和速度最平衡，沒把握就先選這塊。', skill: '早一點壓、壓淺一點，速度才留得住' },
  dh: { good: '最長、最穩，直線最快。', weak: '轉得慢，要提早壓刃。', skill: '彎還沒到就先壓好，直線一路蹲低' },
  psl: { good: '換刃最快的單板，小彎一個接一個。', weak: '速度一快就抓不住雪。', skill: '短短點按，前刃和後刃不停地換' },
  pgs: { good: '最長、最穩的單板，速度快也抓得牢。', weak: '換刃慢，要提早壓。', skill: '眼睛看下一門，還沒到就先換刃' },
  hh: { good: '板頭是方的，刃最長，彎刻得又深又圓。', weak: '後刃比較弱，換刃也慢。', skill: '慢慢壓深，等彎轉完再換刃' },
  all: { good: '什麼地形都滑得順，沒把握就先選這塊。', skill: '前刃、後刃輪流壓，放開就回正' },
  park: { good: '最短、最靈活，跳得最高。', weak: '速度一快就抓不住雪。', skill: '點一下就轉，不用按太久' },
  pow: { good: '板頭又寬又翹，滑道外的鬆雪上浮得起來。', weak: '壓過的雪道上比較鈍。', skill: '彎畫得長一點，有速度才浮得起來' },
}

/** 三種能力各幾格，1 到 5：和全部的雪板比。 */
export function traits(board: Board): [name: string, level: number][] {
  const level = (of: (b: Board) => number) => {
    const all = BOARDS.map(of), low = Math.min(...all)
    return 1 + Math.round(((of(board) - low) / (Math.max(...all) - low)) * 4)
  }
  return [['轉彎', level((b) => b.quick)], ['抓地', level((b) => b.hold)], ['直線', level((b) => -b.friction)]]
}
