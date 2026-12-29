import { useSyncExternalStore, type ReactNode } from 'react'
import { RESORTS } from '../game/resorts'
import { currentVersion, versionLabel, type Updater } from '../update'
import { useEscape } from './ready'

/** 外面的網頁：網頁版開新分頁，桌面版用平常的瀏覽器打開。 */
const Out = ({ to, children }: { to: string; children: ReactNode }) => <a href={to} target="_blank" rel="noopener noreferrer">{children}</a>

const GSI = 'https://maps.gsi.go.jp/development/ichiran.html'
const OSM = 'https://www.openstreetmap.org/copyright'
const ESA = 'https://esa-worldcover.org/en/data-access'
/** 打包好的網頁版才有這些檔案 */
const WEB = import.meta.env.MODE === 'web'

/** 網頁版的版本，讓玩家看得出手機上是不是最新的。 */
function Version({ updater }: { updater: Updater }) {
  const latest = useSyncExternalStore(updater.subscribe, () => updater.latest)
  return <span className="version">版本 {versionLabel(currentVersion()!)}{latest && '（最新）'}</span>
}

/** 地圖資料來源。這是授權要求，每種用到雪場的玩法都要看得到。 */
export const Credits = ({ onOpen, updater }: { onOpen?: () => void; updater?: Updater | null }) => (
  <p className="credits">
    地形：<Out to={GSI}>国土地理院 標高タイル</Out>を加工，滑道與建築：<Out to={OSM}>© OpenStreetMap contributors</Out>，樹林：© ESA WorldCover 2021（Copernicus Sentinel data）
    {onOpen && <button onClick={onOpen}>關於這個遊戲</button>}
    {updater && <Version updater={updater} />}
  </p>
)

/** 關於這個遊戲：和真實雪場的關係、資料與授權。 */
export function About({ onClose }: { onClose: () => void }) {
  useEscape(onClose)
  return (
    <div className="veil">
      <div className="panel settings about-game" role="dialog" aria-label="關於這個遊戲">
        <h2>關於這個遊戲</h2>
        <p>這是自己做的非官方作品，和苗場、貓魔、留壽都、Kiroro 滑雪場以及那裡的飯店都沒有關係。滑道寬度、樹和部分建築的位置是估計的，請不要拿來當實際滑雪的路線參考。</p>
        <p>沒有登入時，成績、金幣和造型只存在你的電腦或手機裡。用 Google 登入後，成績、滑過的路線、金幣、造型和你取的名字會存到 Google 的 Firebase，只有你自己讀得到；Firebase 的帳號資料裡會有你的 Google 名字、照片網址和 email，遊戲只拿 email 讓你認出是哪個帳號，不會給其他玩家看。在「保存進度」可以刪除帳號和雲端的進度。和朋友即時對戰時，名字、造型和滑行的位置會經過 Firebase 傳給對方。你自己傳給朋友的挑戰連結裡，有你寫的名字、造型、成績和滑過的路線，只有拿到連結的人看得到。</p>
        <h3>地圖資料</h3>
        <dl>
          <div><dt>地形高度</dt><dd><Out to={GSI}>地理院タイル（標高タイル）</Out>を加工して作成<small>国土地理院，<Out to="https://www.digital.go.jp/resources/open_data/public_data_license_v1.0">公共データ利用規約（PDL1.0）</Out></small></dd></div>
          <div><dt>滑道、纜車、建築</dt><dd><Out to={OSM}>© OpenStreetMap contributors</Out>；留壽都和 Kiroro 經由 <Out to="https://overturemaps.org">Overture Maps Foundation</Out> 取得<small><Out to="https://opendatacommons.org/licenses/odbl/1-0/">Open Database License（ODbL）</Out></small></dd></div>
          <div><dt>樹林範圍</dt><dd><Out to={ESA}>© ESA WorldCover project 2021</Out> / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium<small><Out to="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</Out></small></dd></div>
        </dl>
        {WEB && <p>做好的雪場檔可以下載，滑道、纜車和建築的部分同樣依 ODbL 授權：{RESORTS.map((r) => <a key={r.id} href={`./data/${r.id}.json`} download>{r.name}</a>)}</p>}
        <h3>軟體和字型</h3>
        <p>Three.js 和 React（MIT License），Noto Sans TC（SIL Open Font License 1.1）。{WEB && <Out to="./licenses.txt">授權全文</Out>}</p>
        <div className="actions">
          <button className="primary" autoFocus onClick={onClose}>關閉</button>
        </div>
      </div>
    </div>
  )
}
