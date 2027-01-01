/** 滑雪賺多少金幣。雪崩山路的金幣在路上撿，不在這裡。 */

/** 在雪場每下降幾公尺賺一枚 */
const DROP = 10

/** 在雪場滑到山腳：下降愈多賺愈多，滑多快都一樣。 */
export const rideCoins = (drop: number) => Math.max(0, Math.round(drop / DROP))
/** 競速練習和對戰：過一門一枚，漏掉的沒有。marks 是每一門過得怎樣（見 GateRide）。 */
export const gateCoins = (marks: string) => [...marks].filter((m) => m !== 'm').length
