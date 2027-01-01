import type { Challenge } from '../game/challenge'
import type { Engine, GameState, Stamped } from '../game/engine'
import type { Boarding, Indoors, Onward, RideState } from '../game/mountain-rider'
import { ROOMS } from '../game/rooms'
import type { HudStyle } from '../game/save'
import type { JumpMode } from '../game/skater'
import { HOTEL_COLOR, LIFT_COLORS } from '../game/view/mountain'
import { Credits } from './About'
import { clock, LEVEL_NAMES, number } from './format'
import { Altitude, Angle, Dial } from './Dial'
import { Bar, GhostTag, Toasts } from './Hud'
import { Icon } from './icons'
import { Ahead, Gauge, Slope, Speed, Tape } from './Instruments'
import { LessonTip, Welcome } from './Lesson'
import { Minimap } from './Minimap'
import { RideReport } from './RideReport'
import { SignButton } from './ShareRun'
import { Streak } from './Streak'
import { tapped } from './taps'
import { say } from '../text'
import { Rich } from './Rich'

const ARROWS = { [-1]: '←', 0: '↑', 1: '→' }

/** 路牌：這是哪座雪場、正在滑的滑道，以及下一個岔路在哪邊、還有多遠。 */
function Sign({ engine, ride, next }: { engine: Engine; ride: RideState; next?: RideState['ahead']['junctions'][number] }) {
  return (
    <div className="sign">
      <div className="resort-tag">{engine.place!.name}</div>
      {ride.run && <div className={`run-name ${ride.run.level}`} key={ride.run.name}>{ride.run.name}<small>{LEVEL_NAMES[ride.run.level]}</small></div>}
      {next && (
        <div className={`next ${!next.run ? 'goal' : engine.place!.groves.some((g) => g === next.run) ? 'wild' : next.level}`}>
          <b>{ARROWS[next.side]}</b>{next.run?.name ?? say.common.finish}{next.run && <small>{LEVEL_NAMES[next.level]}</small>}
          <span>{say.ride.aheadBy(Math.max(10, Math.round(next.far / 10) * 10))}</span>
        </div>
      )}
    </div>
  )
}

/** 時間，以及和最佳紀錄（或上一趟）差多少。 */
function Timer({ ride, compare }: { ride: RideState; compare: boolean }) {
  const { result, split } = ride
  let note: { text: string; tone: string } | null = null
  if (result?.midway) note = null
  else if (result) note = result.isBest ? { text: say.ride.bestTime, tone: 'faster' } : { text: say.ride.best(clock(result.best)), tone: '' }
  else if (compare && split) {
    const gap = Math.round(split.seconds * 10) / 10, { name } = split
    note = gap === 0 ? { text: say.invite.same(name), tone: '' }
      : gap < 0 ? { text: say.invite.faster(name, (-gap).toFixed(1)), tone: 'faster' } : { text: say.invite.slower(name, gap.toFixed(1)), tone: 'slower' }
  }
  return (
    <div className="card timer">
      <span>{say.ride.time}</span><b>{clock(ride.elapsed)}</b>
      {note && <em className={note.tone}>{note.text}</em>}
      {result && <em className="earned" aria-label={say.common.earned(result.coins)}><i className="coin" />+{result.coins}</em>}
    </div>
  )
}

/** 坐在纜車上：看成績單和風景。用手指玩時，纜車的名稱和到站的按鈕都放在下面那張卡片。 */
function LiftHud({ engine, ride, ascent, waiting, sign }: { engine: Engine; ride: RideState; ascent: NonNullable<RideState['ascent']>; waiting: Challenge | null; sign: boolean }) {
  const { touch } = engine, { cue } = ascent
  // 快到站時收起成績單，才看得到車站
  const result = cue ? null : ride.result, tip = cue === 'now' ? say.ride.now : cue === 'ready' ? say.ride.getReady : say.ride.arriving
  const name = <div className="run-name" style={{ background: LIFT_COLORS[ascent.kind] }}>{ascent.name}<small>{(ascent.rise < 0 ? say.ride.down : say.ride.up)(Math.abs(ascent.rise))}</small></div>
  return (
    <>
      {!touch && <div className={`sign ${result ? 'beside' : ''}`}>{name}</div>}
      <div className="card timer"><span>{say.ride.altitude}</span><b>{number(ride.altitude)}</b></div>
      {result && (ride.beginner ? <Welcome result={result} hotel={engine.place!.hotel?.name} waiting={waiting} grip={engine.grip} hand={engine.getState().save.hand} duels={engine.duels} /> : <RideReport engine={engine} result={result} mate={engine.getState().mate} />)}
      <div className={`card boost ${result ? 'beside' : ''} ${cue === 'now' ? 'now' : ''}`}>
        {sign && <SignButton engine={engine} where="lift" />}
        {touch ? <span className="keys">{cue ? <b>{tip}</b> : name}{cue !== 'done' && <button {...tapped(engine.skipLift)}>{cue ? say.ride.standUp : say.ride.toStation}</button>}</span>
          : cue ? <span className="keys"><b>{tip}</b>{cue !== 'done' && <span><kbd>{say.common.space}</kbd> {say.ride.standUp}</span>}</span>
          : <span className="keys"><span><kbd>←</kbd> <kbd>→</kbd> {say.ride.lookAround}</span><span><kbd>{say.common.space}</kbd> {say.ride.toStation}</span></span>}
        <Bar fill={ascent.progress} />
        {touch && !cue && <p>{say.ride.drag}</p>}
      </div>
    </>
  )
}

/** 剛下車，正滑去雪道的入口；全部自己動，不想等可以跳過。 */
function AlightHud({ engine, ride }: { engine: Engine; ride: RideState }) {
  return (
    <>
      <Toasts toasts={ride.toasts} />
      {!ride.fork && <div className="card boost">
        <span className="keys"><b>{say.ride.gotOff}</b>{engine.touch ? <button {...tapped(engine.skipLift)}>{say.ride.setOff}</button> : <span><kbd>{say.common.space}</kbd> {say.ride.setOff}</span>}</span>
      </div>}
    </>
  )
}

/** 按 Enter 會做什麼 */
const ACTIONS = { sit: say.ride.sit, lie: say.ride.lie, sleep: say.ride.sleep, soak: say.ride.soak }
/** 正在休息時，按方向鍵會做什麼 */
const RISES = { sit: say.ride.standUp, lie: say.ride.getUp, asleep: say.ride.getUp, soak: say.ride.getOut }

/** 在飯店裡走路和休息。 */
function LobbyHud({ engine, lobby: { hotel, room, action, resting } }: { engine: Engine; lobby: Indoors }) {
  const { name } = ROOMS[room], { touch } = engine
  const text = !action ? '' : action.do !== 'door' ? ACTIONS[action.do] : action.to === 'outside' ? say.ride.outside : action.to === 'lobby' ? say.ride.toLobby : say.ride.enter(ROOMS[action.to].name)
  const color = ROOMS[action?.do === 'door' && action.to !== 'outside' ? action.to : room].color
  return (
    <>
      <div className="sign"><div className="run-name" key={room} style={{ background: ROOMS[room].color }}>{room === 'lobby' ? hotel : name}<small>{room === 'lobby' ? name : resting === 'asleep' ? say.ride.goodNight : hotel}</small></div></div>
      {action && <button className="card tip board" {...tapped(engine.visit)} style={{ background: color }}><kbd>Enter</kbd> {text}</button>}
      {(resting || !touch) && (
        <div className="card strolling">
          <span>{engine.grip === 'thumb' ? say.ride.slideAside : <><kbd>←</kbd> <kbd>↑</kbd> <kbd>↓</kbd> <kbd>→</kbd> </>}{resting ? RISES[resting] : say.ride.walk}</span>
          {!resting && <><span><kbd>{say.common.space}</kbd> {say.ride.hop}</span><span><kbd>C</kbd> {say.ride.lookAtMe}</span></>}
        </div>
      )}
    </>
  )
}

/** 這裡有哪些雪道可以滑：只是提示，亮著的是現在要去的那條，點別的就轉過去。 */
function Fork({ engine, fork: { ways, at } }: { engine: Engine; fork: NonNullable<RideState['fork']> }) {
  return (
    <div className="fork" role="group" aria-label={say.ride.pickRun}>
        {ways.map((w, i) => (
          <button key={w.name} className={`${w.level} ${i === at ? 'on' : ''}`} tabIndex={-1} {...tapped(() => engine.choose(i))}>
            <b>{i === 0 ? '←' : i === ways.length - 1 ? '→' : '↑'}</b>{w.name}<small>{LEVEL_NAMES[w.level]}</small>
          </button>
        ))}
    </div>
  )
}

/** 這條纜車會到哪裡：能滑的雪道（顏色是難度）和落差。 */
const Leads = ({ to: { runs, drop } }: { to: Boarding }) => (
  <small className="leads">
    <span>{say.ride.to}</span>{runs.slice(0, 2).map((r) => <em key={r.name} className={r.level}>{r.name}{say.common.dot}{LEVEL_NAMES[r.level]}</em>)}
    <span>{say.ride.drop(runs.length, number(drop))}</span>
  </small>
)

const WHY: Record<Onward['why'], string> = { again: say.ride.again, higher: say.ride.higher, other: say.ride.other }

/** 滑完一趟，接下來去哪裡：搭最近的纜車、去別的地方，或看地圖自己選。選了就直接帶過去；想自己在山腳滑就收起來。 */
function Next({ engine, onward, hotel, stamped, promised, beginner }: { engine: Engine; onward: Onward[]; hotel?: string; stamped: Stamped | null; promised: GameState['promised']; beginner: boolean }) {
  const next = beginner ? null : stamped?.next
  return (
    <div className="card onward" role="group" aria-label={say.ride.next}>
      <h2>{say.ride.nextTitle}</h2>
      <button className="shut" tabIndex={-1} aria-label={say.ride.fold} title={say.ride.foldKey} {...tapped(() => engine.fold(true))}><Icon name="close" /></button>
      {promised && <button className="promised" tabIndex={-1} {...tapped(engine.keepPromise)}><b>{say.ride.promised(promised.name)}</b></button>}
      {stamped && (
        <section className="stamped" role="status">
          <i>{stamped.done === stamped.total ? say.ride.allStamped : say.ride.stamped}</i>
          <span><b>{stamped.name}</b><small>{stamped.resort} {stamped.done}{say.common.slash}{stamped.total}</small></span>
          {next && <button tabIndex={-1} aria-label={say.ride.nextStampAt(next.place)} title={next.place} {...tapped(() => engine.rideFrom(next.resort, next.start))}>{say.ride.nextStamp}</button>}
        </section>
      )}
      <div>
        {onward.map((to, i) => (
          <button key={i} tabIndex={-1} {...tapped(() => engine.board(i))} style={{ background: LIFT_COLORS[to.kind] }}>
            <b><kbd>{i + 1}</kbd>{WHY[to.why]}</b>
            <span>{say.ride.take(to.name)}</span>
            <Leads to={to} />
          </button>
        ))}
        <div className="others">
          <button className="browse" tabIndex={-1} {...tapped(engine.openMap)}><b><kbd>{onward.length + 1}</kbd>{engine.canInvite && !beginner ? say.ride.seeMap : say.ride.seeMapMyself}</b></button>
          {engine.canInvite && !beginner && <button className="dare" tabIndex={-1} {...tapped(engine.inviteAlong)}><b>{engine.getState().mate ? say.share.pass : say.share.together}</b></button>}
        </div>
      </div>
      {hotel && <p>{say.ride.hotel(hotel)}</p>}
    </div>
  )
}

/** 饅頭道的節奏：接下來換哪一邊，以及連續幾顆。 */
function Beat({ moguls: { streak, next }, grip }: { moguls: NonNullable<RideState['moguls']>; grip: Engine['grip'] }) {
  return (
    <div className="card lesson beat" role="status">
      <b className={next < 0 ? 'on' : ''}>←</b>
      <span>{streak > 1 ? say.ride.moguls(streak) : grip === 'thumb' ? say.ride.mogulsThumb : say.ride.mogulsKeys}</span>
      <b className={next > 0 ? 'on' : ''}>→</b>
    </div>
  )
}

/** 旁邊的纜車；卡住或離滑道太遠時，改成回去的辦法。 */
function Nearby({ engine, ride: { dock, hint, finished } }: { engine: Engine; ride: RideState }) {
  if (dock) return (
    <button className="card tip board" {...tapped(() => engine.board())} style={{ background: LIFT_COLORS[dock.kind] }}>
      <kbd>Enter</kbd> {(dock.rise < 0 ? say.ride.liftDown : say.ride.liftUp)(dock.name)}
      <Leads to={dock} />
    </button>
  )
  if (!hint) return null
  const why = hint === 'stuck' ? say.ride.stuck : say.ride.far, way = finished ? say.ride.toStationNear : say.ride.toRun
  return engine.touch ? <button className="card tip board back" {...tapped(engine.backToRun)}>{why}{hint === 'far' && say.common.comma}{way}</button>
    : <div className="card tip">{why}<Rich text={say.ride.press} with={{ way }} /></div>
}

/** 正在滑行。pro 多了坡度、海拔尺、前方路況和快慢比較；用手指玩時畫面小，儀表只留時速，加速能量畫在按鈕上；直拿單手滑的 pro 換成 Dial 和海拔。 */
function SkiHud({ engine, ride, pro, jumpMode, stamped, promised }: { engine: Engine; ride: RideState; pro: boolean; jumpMode: JumpMode; stamped: Stamped | null; promised: GameState['promised'] }) {
  const { dock, hotel, air } = ride, { touch } = engine, full = pro && !touch
  return (
    <>
      <Streak engine={engine} />
      <GhostTag engine={engine} />
      <Sign engine={engine} ride={ride} next={ride.ahead.junctions[0]} />
      {/* 一起滑不比快慢，不寫時間 */}
      {!engine.getState().mate && <Timer ride={ride} compare={pro} />}
      {touch ? <Speed speed={ride.speed} /> : <Gauge ride={ride} pro={pro} />}
      {full && <Tape altitude={ride.altitude} drop={ride.drop} />}
      {full && <Slope degrees={ride.slope} />}
      {/* 山腳要看的是搭車的提示，不再需要前方路況 */}
      {full && !ride.finished && !dock && !hotel && <div className="dash"><Ahead ahead={ride.ahead} /></div>}
      {pro && touch && !ride.finished && !dock && !hotel && <><Altitude engine={engine} ride={ride} /><Dial engine={engine} ride={ride} /></>}
      {ride.lesson && <LessonTip lesson={ride.lesson} jumpMode={jumpMode} grip={engine.grip} />}
      {ride.moguls && !ride.lesson && <Beat moguls={ride.moguls} grip={engine.grip} />}
      {ride.weave && ride.weave.streak > 1 && !ride.lesson && <div className={ride.weave.neat ? 'card lesson beat gaps neat' : 'card lesson beat gaps'} role="status"><span>{say.ride.gaps(ride.weave.streak)}</span></div>}
      {full && air && (
        <div className="panel-dark air" aria-hidden="true">
          <b>{air.height.toFixed(1)}<small>{say.common.meters}</small></b><span>{say.ride.airHeight}</span>
          <b>{air.seconds.toFixed(1)}<small>{say.common.seconds}</small></b><span>{say.ride.airTime}</span>
        </div>
      )}
      <Angle engine={engine} />
      <Toasts toasts={ride.toasts} />
      {ride.cheering && <div className="shout arrived">{say.ride.atFoot}</div>}
      {hotel ? (
        <button className="card tip board" {...tapped(engine.visit)} style={{ background: HOTEL_COLOR }}><kbd>Enter</kbd> {say.ride.enter(hotel)}</button>
      ) : ride.onward && !ride.folded ? <Next engine={engine} onward={ride.onward} hotel={engine.place!.hotel?.name} stamped={stamped} promised={promised} beginner={ride.beginner} /> : ride.onward ? (
        <div className="folded">
          <button className="card reopen" tabIndex={-1} {...tapped(() => engine.fold(false))}><kbd>0</kbd> {say.ride.nextTitle}</button>
          <Nearby engine={engine} ride={ride} />
        </div>
      ) : <Nearby engine={engine} ride={ride} />}
    </>
  )
}

/** waiting 是朋友傳來、還沒比完的挑戰；arriving 是剛從朋友分享的連結滑進來；sign 是分享的路牌出現了。 */
export function ResortHud({ engine, ride, style, jumpMode, waiting, stamped, promised, arriving, sign }: { arriving: GameState['arriving']; sign: boolean; engine: Engine; ride: RideState; style: HudStyle; jumpMode: JumpMode; waiting: Challenge | null; stamped: Stamped | null; promised: GameState['promised'] }) {
  const { ascent, lobby } = ride
  return (
    <div className="hud ride">
      {/* 畫面跳到別的地方時閃一下白，看起來像剪接而不是當掉；從首頁滑出去沒有跳接 */}
      {ride.cut > 0 && <div className="flash" key={ride.cut} />}
      {lobby ? <LobbyHud engine={engine} lobby={lobby} /> : ascent ? <LiftHud engine={engine} ride={ride} ascent={ascent} waiting={waiting} sign={sign} />
        : ride.alighting ? <AlightHud engine={engine} ride={ride} />
        : <SkiHud engine={engine} ride={ride} pro={style === 'pro'} jumpMode={jumpMode} stamped={stamped} promised={promised} />}
      {arriving?.hint && !engine.touch && <div className="keys-hint" role="img" aria-label={say.ride.keysTurn}><kbd>←</kbd><kbd>→</kbd></div>}
      {arriving?.shown === 0 && <Credits />}
      {!lobby && ride.fork && <Fork engine={engine} fork={ride.fork} />}
      {!lobby && <Minimap engine={engine} next={ascent ? undefined : ride.ahead.junctions.find((j) => j.side)} />}
    </div>
  )
}
