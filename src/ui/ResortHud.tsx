import type { Challenge } from '../game/challenge'
import type { Engine, GameState, Stamped } from '../game/engine'
import type { Boarding, Indoors, RideState } from '../game/mountain-rider'
import { ROOMS } from '../game/rooms'
import type { HudStyle } from '../game/save'
import type { JumpMode } from '../game/skater'
import { HOTEL_COLOR, LIFT_COLORS } from '../game/view/mountain'
import { Credits } from './About'
import { LEVEL_NAMES, number } from './format'
import { Altitude, Angle, Dial, Watch } from './Dial'
import { Finish } from './Finish'
import { Bar, GhostTag, Speech, Toasts } from './Hud'
import { Ahead, Gauge, Slope, Speed, Tape } from './Instruments'
import { LessonTip, Welcome } from './Lesson'
import { Minimap } from './Minimap'
import { RideReport } from './RideReport'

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

/** 時間，以及和最佳紀錄（或上一趟）差多少；一起滑時只有時間，不比快慢。 */
function Timer({ ride, compare }: { ride: RideState; compare: boolean }) {
  const { split } = ride
  let note: { text: string; tone: string } | null = null
  if (compare && split) {
    const gap = Math.round(split.seconds * 10) / 10, { name } = split
    note = gap === 0 ? { text: say.invite.same(name), tone: '' }
      : gap < 0 ? { text: say.invite.faster(name, (-gap).toFixed(1)), tone: 'faster' } : { text: say.invite.slower(name, gap.toFixed(1)), tone: 'slower' }
  }
  return <Watch elapsed={ride.elapsed} note={note} />
}

/** 坐在纜車上：看成績單和風景。用手指玩時，纜車的名稱和到站的按鈕都放在下面那張卡片。 */
function LiftHud({ engine, ride, ascent, waiting }: { engine: Engine; ride: RideState; ascent: NonNullable<RideState['ascent']>; waiting: Challenge | null }) {
  const { touch } = engine, { cue } = ascent
  // 快到站時收起成績單，才看得到車站
  const result = cue ? null : ride.result, tip = cue === 'now' ? say.ride.now : cue === 'ready' ? say.ride.getReady : say.ride.arriving
  const name = <div className="run-name" style={{ background: LIFT_COLORS[ascent.kind] }}>{ascent.name}<small>{(ascent.rise < 0 ? say.ride.down : say.ride.up)(Math.abs(ascent.rise))}</small></div>
  return (
    <>
      <div className="sign"><div className="resort-tag">{engine.place!.name}</div>{!touch && !result && name}</div>
      {!touch && result && <div className="sign beside">{name}</div>}
      <Altitude altitude={ride.altitude} />
      {result && (ride.beginner ? <Welcome result={result} hotel={engine.place!.hotel?.name} waiting={waiting} grip={engine.grip} hand={engine.getState().save.hand} duels={engine.duels} /> : <RideReport engine={engine} result={result} mate={engine.getState().mate} />)}
      <div className={`card boost ${result ? 'beside' : ''} ${cue === 'now' ? 'now' : ''}`}>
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
      <div className="sign"><div className="resort-tag">{engine.place!.name}</div></div>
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

/** 正在滑行。教學時一次只說一件事：只留小甯的卡片和時速，路牌只寫現在這條，岔路、連續次數、地圖和其他儀表等教完才出現。pro 多了坡度、海拔尺、前方路況和快慢比較；用手指玩時畫面小，儀表只留時速，加速能量畫在按鈕上；直拿單手滑的 pro 換成 Dial 和海拔。 */
function SkiHud({ engine, ride, pro, jumpMode }: { engine: Engine; ride: RideState; pro: boolean; jumpMode: JumpMode }) {
  const { dock, hotel, air, teaching } = ride, { touch } = engine, full = pro && !touch && !teaching
  return (
    <>
      {!teaching && <Streak engine={engine} />}
      <GhostTag engine={engine} />
      <Speech engine={engine} />
      <Sign engine={engine} ride={ride} next={teaching ? undefined : ride.ahead.junctions[0]} />
      {!teaching && <Timer ride={ride} compare={pro && !engine.getState().mate} />}
      {touch ? <Speed speed={ride.speed} /> : <Gauge ride={ride} pro={pro} />}
      {full && <Tape altitude={ride.altitude} drop={ride.drop} />}
      {full && <Slope degrees={ride.slope} />}
      {/* 山腳要看的是搭車的提示，不再需要前方路況 */}
      {full && !ride.finished && !dock && !hotel && <div className="dash"><Ahead ahead={ride.ahead} /></div>}
      {/* 直拿單手滑的儀表；滑到終點也留在原地，要搭車或進飯店時才讓給按鈕 */}
      {pro && !teaching && <Altitude altitude={ride.altitude} />}
      {touch && <Dial engine={engine} ride={ride} plain={!pro} />}
      {ride.lesson && <LessonTip lesson={ride.lesson} jumpMode={jumpMode} grip={engine.grip} />}
      {ride.moguls && !teaching && <Beat moguls={ride.moguls} grip={engine.grip} />}
      {ride.weave && ride.weave.streak > 1 && !teaching && <div className={ride.weave.neat ? 'card lesson beat gaps neat' : 'card lesson beat gaps'} role="status"><span>{say.ride.gaps(ride.weave.streak)}</span></div>}
      {full && air && (
        <div className="panel-dark air" aria-hidden="true">
          <b>{air.height.toFixed(1)}<small>{say.common.meters}</small></b><span>{say.ride.airHeight}</span>
          <b>{air.seconds.toFixed(1)}<small>{say.common.seconds}</small></b><span>{say.ride.airTime}</span>
        </div>
      )}
      {!teaching && <Angle engine={engine} />}
      <Toasts toasts={teaching ? ride.toasts.filter((t) => t.tone === 'bad') : ride.toasts} />
      {ride.cheering && <div className="shout arrived">{say.ride.atFoot}</div>}
      {hotel ? (
        <button className="card tip board" {...tapped(engine.visit)} style={{ background: HOTEL_COLOR }}><kbd>Enter</kbd> {say.ride.enter(hotel)}</button>
      ) : ride.onward ? (
        <div className="folded">
          <button className="card reopen" tabIndex={-1} {...tapped(() => engine.fold(false))}><kbd>0</kbd> {say.ride.nextTitle}</button>
          <Nearby engine={engine} ride={ride} />
        </div>
      ) : <Nearby engine={engine} ride={ride} />}
    </>
  )
}

/** waiting 是朋友傳來、還沒比完的挑戰；arriving 是剛從朋友分享的連結滑進來。 */
export function ResortHud({ engine, ride, style, jumpMode, waiting, stamped, promised, arriving }: { arriving: GameState['arriving']; engine: Engine; ride: RideState; style: HudStyle; jumpMode: JumpMode; waiting: Challenge | null; stamped: Stamped | null; promised: GameState['promised'] }) {
  const { ascent, lobby } = ride
  if (ride.onward && !ride.folded && !ride.hotel) return <div className="hud ride">{ride.cut > 0 && <div className="flash" key={ride.cut} />}<Sign engine={engine} ride={ride} /><Finish engine={engine} ride={ride} stamped={stamped} promised={promised} />{ride.beginner && <Speech engine={engine} />}</div>
  return (
    <div className="hud ride">
      {/* 畫面跳到別的地方時閃一下白，看起來像剪接而不是當掉；從首頁滑出去沒有跳接 */}
      {ride.cut > 0 && <div className="flash" key={ride.cut} />}
      {lobby ? <LobbyHud engine={engine} lobby={lobby} /> : ascent ? <LiftHud engine={engine} ride={ride} ascent={ascent} waiting={waiting} />
        : ride.alighting ? <AlightHud engine={engine} ride={ride} />
        : <SkiHud engine={engine} ride={ride} pro={style === 'pro'} jumpMode={jumpMode} />}
      {arriving?.hint && !engine.touch && <div className="keys-hint" role="img" aria-label={say.ride.keysTurn}><kbd>←</kbd><kbd>→</kbd></div>}
      {arriving?.shown === 0 && <Credits />}
      {!lobby && ride.fork && <Fork engine={engine} fork={ride.fork} />}
      {!lobby && !ride.teaching && <Minimap engine={engine} cue={engine.getState().mapCue} next={ascent ? undefined : ride.ahead.junctions.find((j) => j.side)} />}
    </div>
  )
}
