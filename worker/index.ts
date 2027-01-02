/**
 * powshi.com 上唯一的伺服器程式：把 Firebase 的登入頁（/__/auth/ 等）轉接過來，
 * Google 的登入畫面才會寫 powshi.com，而不是 firebaseapp.com。其他網址都是靜態檔案，照原本的樣子給。
 * 做法是 Firebase 文件的「Proxy auth requests to firebaseapp.com」；只轉接到自己的專案，不能變成誰都能用的轉接站。
 */
const FIREBASE = 'skigame-3dcf6.firebaseapp.com'

interface Env { ASSETS: { fetch(request: Request): Promise<Response> } }

export default {
  fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)
    if (!/^\/__\/(?:auth|firebase)\//.test(url.pathname)) return env.ASSETS.fetch(request)
    url.protocol = 'https:'
    url.host = FIREBASE
    // 轉址要原封不動交給瀏覽器，不在這裡跟過去
    return fetch(new Request(url, new Request(request, { redirect: 'manual' })))
  },
}
