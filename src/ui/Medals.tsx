import { useId, useState, type CSSProperties } from 'react'
import type { Engine } from '../game/engine'
import { latest, levelOf, MEDALS, progress, REWARD, type Medal, type MedalId, type Won } from '../game/medals'
import { RESORTS } from '../game/resorts'
import type { SaveData } from '../game/save'
import { number } from './format'
import { Icon } from './icons'
import { medalArt } from './medal-art'
import { useEscape } from './ready'
import { say } from '../text'

export function MedalMark({ id, level }: { id: MedalId; level: number }) {
  const clip = `medal${useId().replace(/\W/g, '')}`
  return <svg className="medal" aria-hidden="true" viewBox="-6 -6 112 114" dangerouslySetInnerHTML={{ __html: medalArt(id, level, clip) }} />
}
const count = (save: SaveData) => MEDALS.filter((m) => levelOf(save, m)).length
const Count = ({ save }: { save: SaveData }) => <>{count(save)}<small>{say.common.slash}{MEDALS.length}</small></>

/** 「滑雪護照」名字旁邊的那一格：最近拿到的幾枚（放不下的收起來），以及一共幾枚。 */
export const MedalChip = ({ save, fresh, onOpen }: { save: SaveData; fresh: boolean; onOpen: () => void }) => {
  const got = latest(save)
  return (
    <button className={fresh ? 'medal-chip fresh' : 'medal-chip'} aria-label={say.medals.count(count(save), MEDALS.length)} aria-haspopup="dialog" onClick={onOpen}>
      <span>{(got.length ? got.slice(0, 3) : MEDALS.slice(0, 1)).map((m) => <MedalMark key={m.id} id={m.id} level={levelOf(save, m)} />)}</span>
      <b><Count save={save} /></b>
      <Icon name="back" size={20} />
    </button>
  )
}

/** 點一枚：怎麼拿、還差多少、給多少金幣。 */
function About({ engine, save, medal, onClose }: { engine: Engine; save: SaveData; medal: Medal; onClose: () => void }) {
  useEscape(onClose)
  const { id, steps } = medal, level = levelOf(save, medal), next = steps[level], [goal] = next ?? steps[steps.length - 1], far = progress(save, medal)
  const place = far?.resort && RESORTS.find((r) => r.id === far.resort)!.name
  return (
    <div className="veil" onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <section className="medal-card" role="dialog" aria-modal="true" aria-label={say.medals.names[id]}>
        <MedalMark id={id} level={level || 1} />
        <button className="round" aria-label={say.common.close} title={say.common.close} autoFocus onClick={onClose}><Icon name="close" /></button>
        <h2>{say.medals.names[id]}</h2>
        <p>{say.medals.hows[id](goal)}</p>
        {far && <div className="far" style={{ '--fill': far.done / far.total } as CSSProperties}><i /><b>{place && `${place} `}{far.done}{say.common.slash}{far.total}</b></div>}
        {next ? <>
          <p className="prize"><i className="coin" />{say.common.gold(number(REWARD[next[1]]))}</p>
          <button className="primary" onClick={() => engine.goFor(id)}>{say.profile.ride}</button>
        </> : <p className="prize"><Icon name="check" size={22} />{say.medals.got}</p>}
      </section>
    </div>
  )
}

/** 徽章布：掛在桿子上，拿到的別上去，還沒的是虛線。 */
export function MedalCloth({ engine, save, onClose }: { engine: Engine; save: SaveData; onClose: () => void }) {
  const [open, setOpen] = useState<Medal | null>(null)
  useEscape(() => { if (!open) onClose() })
  return (
    <section className="medals" role="dialog" aria-modal="true" aria-label={say.medals.title}>
      <button className="round pit-top" aria-label={say.common.back} title={say.common.back} autoFocus onClick={onClose}><Icon name="back" /></button>
      <h2>{say.medals.title}<b><Count save={save} /></b></h2>
      <div className="cloth">
        <ul>
          {MEDALS.map((m) => {
            const level = levelOf(save, m)
            return <li key={m.id}><button className={level ? '' : 'none'} aria-haspopup="dialog" aria-label={level ? say.medals.owned(say.medals.names[m.id]) : say.medals.names[m.id]} onClick={() => setOpen(m)}><MedalMark id={m.id} level={level} /><span>{say.medals.names[m.id]}</span></button></li>
          })}
        </ul>
      </div>
      {open && <About engine={engine} save={save} medal={open} onClose={() => setOpen(null)} />}
    </section>
  )
}

/** 第一趟滑完一次頒：排成一排，一枚一枚跳出來。 */
export const Prizes = ({ prizes }: { prizes: Won[] }) => (
  <ul className="medal-row" role="status">
    {prizes.map(({ id, level }, i) => <li key={id} style={{ animationDelay: `${0.3 + i * 0.22}s` }}><MedalMark id={id} level={level} /><b>{say.medals.names[id]}</b></li>)}
  </ul>
)

/** 滑到一半拿到：跳出來兩秒多，不擋按鈕，遊戲不停。 */
export const MedalWon = ({ won: { id, level, coins } }: { won: Won }) => (
  <div className="medal-won" role="status" key={id + level}>
    <svg className="rays" aria-hidden="true" viewBox="-100 -100 200 200">{Array.from({ length: 12 }, (_, i) => <path key={i} transform={`rotate(${i * 30})`} d={`M-7-62L0-${i % 2 ? 90 : 78}L7-62Z`} fill={i % 2 ? 'var(--gold)' : '#fff'} />)}</svg>
    <MedalMark id={id} level={level} />
    <b>{say.medals.names[id]}<small><i className="coin" />{say.common.gold(number(coins))}</small></b>
  </div>
)
