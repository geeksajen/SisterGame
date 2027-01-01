import { kindOf, pathFor } from './page'

/** 打開網頁時的網址 */
const start = typeof location === 'undefined' ? null : { pathname: location.pathname, hash: location.hash }
/** 換掉網址後面的連結，空的就是清掉。 */
export function putLink(hash = '') {
  const page = kindOf(hash) === kindOf(start!.hash) ? start!.pathname : location.pathname
  history.replaceState(null, '', pathFor(page, location.search, hash, start!.hash))
}
