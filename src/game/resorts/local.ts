import { Resort } from '../resort'
import { readResort, RESORTS, type ResortId } from '.'

export { RESORTS }

/** 給測試和假人用：先把每座的檔案讀好，要用時就不必等。遊戲裡用的是 fetchResort。 */
const files = new Map(await Promise.all(RESORTS.map(async ({ id }) => [id, await readResort(id)] as const)))

const loaded = new Map<ResortId, Resort>()
export function loadResort(id: ResortId) {
  let resort = loaded.get(id)
  if (!resort) loaded.set(id, resort = new Resort(files.get(id)!))
  return resort
}
