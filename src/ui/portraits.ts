import type { ResortId } from '../game/resorts'

/** 每座雪場的縮圖，由 npm run portraits 產生。 */
const PORTRAITS = import.meta.glob<string>('../game/resorts/*.jpg', { eager: true, query: '?url', import: 'default' })
export const portraitOf = (id: ResortId) => PORTRAITS[`../game/resorts/${id}.jpg`]
