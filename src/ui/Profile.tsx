import { useMemo, useState, type ReactNode } from 'react'
import { NAME_LENGTH } from '../game/challenge'
import type { Engine } from '../game/engine'
import type { AccountState } from '../game/keeper'
import { nextStamp, passport, type Page } from '../game/passport'
import { keptRaces } from '../game/records'
import type { ResortId } from '../game/resorts'
import type { SaveData } from '../game/save'
import { About } from './About'
import { AccountPanel } from './Account'
import { number, stopwatch } from './format'
import { Flame, Icon, Star } from './icons'
import { MedalChip, MedalCloth } from './Medals'
import { Back, Bank } from './pit'
import { portraitOf } from './portraits'
import { useEscape } from './ready'
import { Records } from './Records'
import { Settings } from './Settings'
import { useCard, usePit } from './use-pit'
import { say } from '../text'

const Tally = ({ icon, name, unit, children }: { icon: ReactNode; name: string; unit: string; children: number }) => (
  <div>{icon}<dt>{name}</dt><dd>{number(children)}<small>{unit}</small></dd></div>
)

/** 名字：直接點就能改。沒寫的話，傳挑戰和對戰時才會再問。 */
function Nick({ engine, name }: { engine: Engine; name: string }) {
  const [typed, setTyped] = useState(name)
  return (
    <label className="named-board nick">
      {/* 看不見的同一段字把框框撐開，名字多長就多寬 */}
      <span data-text={typed || say.profile.pickName}><input
        aria-label={say.common.yourName} value={typed} maxLength={NAME_LENGTH * 2} placeholder={say.profile.pickName} autoComplete="off" enterKeyHint="done"
        onChange={(e) => { setTyped(e.target.value); engine.setName(e.target.value) }} onBlur={() => setTyped(engine.getState().save.name)}
        // 正在打字，按鍵不是給遊戲的
        onKeyUp={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          e.stopPropagation()
          if ((e.key === 'Enter' || e.key === 'Escape') && !e.nativeEvent.isComposing) e.currentTarget.blur()
        }}
      /></span>
      <Icon name="pen" size={20} />
    </label>
  )
}

/** 一座雪場的票，點了看每個起點。 */
const Pass = ({ page: { resort, stamps, done, finds }, onOpen }: { page: Page; onOpen: () => void }) => {
  const full = done === stamps.length
  return (
    <button className={full ? 'pass full' : done ? 'pass' : 'pass none'} aria-haspopup="dialog" onClick={onOpen}>
      <img src={portraitOf(resort.id)} alt="" />
      {full && <span className="stamp">{say.profile.allDone}</span>}
      <b>{resort.name}</b>
      <i><u style={{ width: `${(done / stamps.length) * 100}%` }} /></i>
      <small>{done ? `${done}${say.common.slash}${stamps.length}` : say.profile.notYet}{finds.some((f) => f.found) && <Star />}</small>
    </button>
  )
}

/** 打開的那張票：每個起點蓋章了沒、最快多久。 */
function Log({ page: { resort, stamps, done, finds }, onRide, onClose }: { page: Page; onRide: (start: string) => void; onClose: () => void }) {
  useEscape(onClose)
  return (
    <div className="veil" onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <section className="panel log" role="dialog" aria-modal="true" aria-label={say.profile.passport(resort.name)}>
        <header>
          <img src={portraitOf(resort.id)} alt="" />
          <h2>{resort.name}<small>{done}{say.common.slash}{stamps.length}</small></h2>
          <button className="round" aria-label={say.common.close} title={say.common.close} autoFocus onClick={onClose}><Icon name="close" /></button>
        </header>
        <ol>
          {stamps.map(({ start, name, time }) => (
            <li key={start}>
              <i className={time === null ? '' : 'done'}>{time !== null && <Icon name="check" size={18} />}</i>
              <b>{name}</b>
              {time === null ? <button aria-label={say.profile.rideIt(name)} onClick={() => onRide(start)}>{say.profile.ride}</button> : <strong>{stopwatch(time)}</strong>}
            </li>
          ))}
          {finds.map(({ id, name, grove, found }) => (
            <li key={id} className={found ? 'find got' : 'find'}>
              <i><Star /></i>
              <b>{found ? name : say.profile.unknown}</b>
              <span>{found ? grove : say.profile.hidden(grove)}</span>
            </li>
          ))}
        </ol>
      </section>
    </div>
  )
}

/** 「滑雪護照」：角色、滑雪護照和成績；右上角是設定和帳號。 */
export function Profile({ engine, save, account }: { engine: Engine; save: SaveData; account: AccountState }) {
  const { card, setCard, toggle, close } = useCard<ResortId | 'records' | 'medals' | 'settings' | 'account' | 'about'>(), root = usePit(engine, '')
  const pages = passport(save.times, save.finds), next = nextStamp(pages, save.resort), open = pages.find((p) => p.resort.id === card)
  const races = useMemo(() => keptRaces(save), [save])
  const total = (of: (p: Page) => number) => pages.reduce((sum, p) => sum + of(p), 0)
  return (
    <>
      <main className={card === 'medals' ? 'map pit profile hung' : 'map pit profile'} inert={card === 'medals'} ref={root}>
        <h1>{say.common.me}</h1>
        <Back engine={engine} />
        <div className="pit-tools">
          <button className="round" aria-label={say.common.settings} title={say.common.settings} aria-haspopup="dialog" onClick={() => toggle('settings')}><Icon name="gear" /></button>
          {engine.accounts && <button className={engine.nudging ? 'round fresh' : 'round'} aria-label={say.common.saveProgress} title={say.common.saveProgress} aria-haspopup="dialog" onClick={() => toggle('account')}><Icon name={!account.email ? 'person' : account.safe ? 'saved' : 'cloud'} /></button>}
        </div>
        <dl className="tally">
          <Tally icon={<Icon name="mountain" />} name={say.profile.resorts} unit={`${say.common.slash}${pages.length}`}>{pages.filter((p) => p.done).length}</Tally>
          <Tally icon={<Icon name="flag" />} name={say.profile.starts} unit={`${say.common.slash}${total((p) => p.stamps.length)}`}>{total((p) => p.done)}</Tally>
          <Tally icon={<Flame size={20} />} name={say.profile.daily} unit={say.profile.days}>{engine.streak}</Tally>
          <Tally icon={<Icon name="jump" />} name={say.profile.farthest} unit={say.profile.meters}>{save.farthest}</Tally>
        </dl>
        <div className="pit-foot">
          <div className="which"><Nick key={account.email ?? ''} engine={engine} name={save.name} /><MedalChip save={save} fresh={engine.unseen} onOpen={() => { toggle('medals'); engine.admire() }} /></div>
          <nav className="passes" aria-label={say.profile.passports}>{pages.map((p) => <Pass key={p.resort.id} page={p} onOpen={() => toggle(p.resort.id)} />)}</nav>
          <Bank>
            <div className="start">
              <button className="small" onClick={engine.openCloset}><Icon name="hanger" />{say.profile.changeOutfit}</button>
              {races.length > 0 && <button className="small" aria-label={say.records.title} aria-haspopup="dialog" onClick={() => toggle('records')}><Icon name="watch" />{say.records.short}</button>}
              {next ? <button className="primary" autoFocus onClick={() => engine.rideFrom(next.resort.id, next.stamp.start)}>{say.profile.nextStamp}<small>{next.resort.name}{say.common.dot}{next.stamp.name}</small></button>
                : <button className="primary" autoFocus onClick={engine.toMenu}>{say.profile.again}</button>}
            </div>
          </Bank>
        </div>
      </main>
      {card === 'medals' && <MedalCloth engine={engine} save={save} onClose={close} />}
      {card === 'records' && <Records engine={engine} races={races} name={save.name} onClose={close} />}
      {open && <Log page={open} onRide={(start) => engine.rideFrom(open.resort.id, start)} onClose={close} />}
      {card === 'settings' && (
        <Settings
          engine={engine} save={save} account={account} aside onClose={close} onAccount={() => setCard('account')} onAbout={() => setCard('about')}
          onTeach={() => { engine.setTaught(false); engine.toMenu() }}
        />
      )}
      {card === 'account' && <AccountPanel engine={engine} save={save} account={account} onClose={close} />}
      {card === 'about' && <About onClose={close} />}
    </>
  )
}
