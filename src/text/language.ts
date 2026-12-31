/** 遊戲有哪些語言。加新的語言時，opening.ts 和 index.ts 也各加一份，少翻一句型別檢查就不會過。 */
export type Language = 'zh'

/** 現在用哪一種語言。整個遊戲打開以後就不會變。 */
export const language: Language = 'zh'
