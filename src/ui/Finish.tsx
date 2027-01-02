import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { outcome } from '../game/challenge'
import type { Engine, GameState, Stamped } from '../game/engine'
import type { RideState } from '../game/mountain-rider'
import { RESORTS, type ResortId } from '../game/resorts'
import { clock } from './format'
import { Icon } from './icons'
import { VERDICTS } from './invite'
import { Prizes } from './Medals'
import { Bank } from './pit'
import { tapped } from './taps'
import kiroro from './tickets/kiroro.webp'
import naeba from './tickets/naeba.webp'
import nekoma from './tickets/nekoma.webp'
import rusutsu from './tickets/rusutsu.webp'
import { say } from '../text'

const PICTURES: Record<ResortId, string> = { naeba, nekoma, rusutsu, kiroro }

/** 滑完一趟：人轉過來對著鏡頭揮手，下面掛著別座雪場的票，點一下就去那裡滑；雪堆上是再滑一次。想自己在山腳滑就收起來。 */
export function Finish({ engine, ride: { result, beginner, onward }, stamped, promised }: { engine: Engine; ride: RideState; stamped: Stamped | null; promised: GameState['promised'] }) {
  const root = useRef<HTMLDivElement>(null), { mate, prizes } = engine.getState(), here = engine.place!.name, rival = result?.rival
  // 手指可能還按著畫面在轉彎，剛出現的這一下先不收
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const wait = setTimeout(() => setReady(true), 350)
    return () => clearTimeout(wait)
  }, [])
  // 量好標題和票中間剩下哪裡，人站在那裡
  useLayoutEffect(() => {
    const el = root.current!, box = (name: string) => el.querySelector(name)!.getBoundingClientRect()
    const measure = () => {
      const head = box('.headline'), foot = box('.finish-foot'), bank = box('.pit-bank'), beside = innerWidth > innerHeight
      engine.frameFinale({ left: beside ? foot.right + 8 : 8, right: innerWidth - 8, top: head.bottom + 6, bottom: (beside ? bank : box('.where-next')).top - 8, width: innerWidth, height: innerHeight })
    }
    measure()
    const watch = new ResizeObserver(measure)
    for (const part of [el, el.querySelector('.headline')!, el.querySelector('.finish-foot')!]) watch.observe(part)
    return () => watch.disconnect()
  }, [engine])
  const title = rival ? VERDICTS[outcome(result.time, rival.time)](rival.name) : mate ? say.report.together(mate) : say.ride.done
  const note = stamped ? say.ride.stampAt(stamped.name, stamped.done, stamped.total)
    : !result || mate ? null : `${clock(result.time)}${result.midway ? '' : say.common.dot + (result.isBest ? say.ride.bestTime : say.ride.best(clock(result.best)))}`
  // 第一趟的徽章在這裡才頒，金幣也一起算
  const coins = (result?.coins ?? 0) + prizes.reduce((sum, p) => sum + p.coins, 0)
  const keys = (n: number) => !engine.touch && <kbd>{n}</kbd>
  return (
    <div
      className="finish pit" ref={root} role="group" aria-label={title} inert={!ready}
      onClick={(e) => { if (e.target === e.currentTarget) engine.fold(true) }}
    >
      <div className="headline">
        <h2>{title}</h2>
        {(note || result) && <p>{note && <span className={stamped ? 'fresh' : ''}>{note}</span>}{result && <span aria-label={say.common.earned(coins)}><i className="coin" />+{coins}</span>}</p>}
        {prizes.length > 0 && <Prizes prizes={prizes} />}
      </div>
      <div className="finish-foot">
        <div className="where-next">
          <h3>{say.ride.nextResort}</h3>
          <button className="shut" tabIndex={-1} aria-label={say.ride.fold} title={say.ride.foldKey} {...tapped(() => engine.fold(true))}><Icon name="close" /></button>
        </div>
        <div className="tickets">
          {engine.elsewhere.map((id, i) => (
            <button key={id} tabIndex={-1} {...tapped(() => engine.useTicket(id))}>
              <img src={PICTURES[id]} alt="" />{keys(i + 2)}
              <b>{RESORTS.find((r) => r.id === id)!.name}</b><small>{say.ride.tickets[id]}</small>
            </button>
          ))}
        </div>
      </div>
      <Bank>
        <div className="start">
          {promised ? <button className="primary" tabIndex={-1} {...tapped(engine.keepPromise)}>{say.ride.promised(promised.name)}</button>
            : <button className="primary" tabIndex={-1} title={onward?.again} {...tapped(engine.board)}>{keys(1)}{say.ride.againAt(here)}</button>}
          {engine.canInvite && !beginner && <button className="small" tabIndex={-1} {...tapped(engine.inviteAlong)}><Icon name="send" size={26} />{say.ride.invite}</button>}
          <button className="small" tabIndex={-1} title={engine.touch ? undefined : '5'} {...tapped(engine.openMap)}><Icon name="mountain" size={26} />{say.ride.map}</button>
        </div>
      </Bank>
    </div>
  )
}
