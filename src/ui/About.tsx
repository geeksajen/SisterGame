import { useSyncExternalStore, type ReactNode } from 'react'
import { RESORTS } from '../game/resorts'
import { currentVersion, versionLabel, type Updater } from '../update'
import { useEscape } from './ready'
import { say } from '../text'
import { opening } from '../text/opening'
import { Rich } from './Rich'
import { isTester } from '../track'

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
  return <span className="version">{say.about.version(versionLabel(currentVersion()!), latest)}</span>
}

/** 地圖資料來源。這是授權要求，每種用到雪場的玩法都要看得到。 */
export const Credits = ({ onOpen }: { onOpen?: () => void }) => (
  <p className="credits">
    <Rich text={opening.credits} with={{ gsi: <Out to={GSI}>国土地理院 標高タイル</Out>, osm: <Out to={OSM}>© OpenStreetMap contributors</Out> }} />
    {onOpen && <button onClick={onOpen}>{say.about.title}</button>}
  </p>
)
/** 首頁用的，縮成一行；每一份資料的全名、授權和加工說明在「關於這個遊戲」，從最前面的按鈕打開。 */
export const Sources = ({ onOpen }: { onOpen: () => void }) => (
  <p className="credits one-line">
    <button onClick={onOpen} aria-haspopup="dialog">{say.about.mapData}</button>
    <Rich text={say.home.sources} with={{ gsi: <Out to={GSI}>国土地理院</Out>, osm: <Out to={OSM}>© OpenStreetMap</Out>, esa: <Out to={ESA}>© ESA WorldCover</Out> }} />
  </p>
)

/** 關於這個遊戲：和真實雪場的關係、資料與授權。 */
export function About({ updater, onClose }: { updater?: Updater | null; onClose: () => void }) {
  useEscape(onClose)
  return (
    <div className="veil">
      <div className="panel settings about-game" role="dialog" aria-label={say.about.title}>
        <h2>{say.about.title}</h2>
        {updater && <Version updater={updater} />}
        <p>{say.about.unofficial}</p>
        <p>{say.about.privacy}</p>
        <p>{say.about.tracking}</p>
        {isTester() && <p><b>{say.about.tester}</b></p>}
        <h3>{say.about.mapData}</h3>
        <dl>
          <div><dt>{say.about.terrain}</dt><dd><Rich text={say.about.terrainSource} with={{ gsi: <Out to={GSI}>地理院タイル（標高タイル）</Out> }} /><small><Rich text={say.about.terrainLicense} with={{ license: <Out to="https://www.digital.go.jp/resources/open_data/public_data_license_v1.0">公共データ利用規約（PDL1.0）</Out> }} /></small></dd></div>
          <div><dt>{say.about.buildings}</dt><dd><Rich text={say.about.buildingsSource} with={{ osm: <Out to={OSM}>© OpenStreetMap contributors</Out>, overture: <Out to="https://overturemaps.org">Overture Maps Foundation</Out> }} /><small><Out to="https://opendatacommons.org/licenses/odbl/1-0/">Open Database License（ODbL）</Out></small></dd></div>
          <div><dt>{say.about.forest}</dt><dd><Out to={ESA}>© ESA WorldCover project 2021</Out> / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium<small><Out to="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</Out></small></dd></div>
        </dl>
        {WEB && <p>{say.about.download}{RESORTS.map((r) => <a key={r.id} href={`./data/${r.id}.json`} download>{r.name}</a>)}</p>}
        <h3>{say.about.software}</h3>
        <p>{say.about.packages}{WEB && <Out to="./licenses.txt">{say.about.licenses}</Out>}</p>
        <div className="actions">
          <button className="primary" autoFocus onClick={onClose}>{say.common.close}</button>
        </div>
      </div>
    </div>
  )
}
