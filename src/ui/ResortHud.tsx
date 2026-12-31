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
import { Ahead, Coach, Gauge, Grip, Slope, Speed, Tape } from './Instruments'
import { LessonTip, Welcome } from './Lesson'
import { Minimap } from './Minimap'
import { RideReport } from './RideReport'
import { SignButton } from './ShareRun'
import { tapped } from './taps'

const ARROWS = { [-1]: '←', 0: '↑', 1: '→' }

/** 路牌：正在滑的滑道，以及下一個岔路在哪邊、還有多遠。 */
function Sign({ engine, ride, next }: { engine: Engine; ride: RideState; next?: RideState['ahead']['junctions'][number] }) {
  return (
    <div className="sign">
      {ride.run && <div className={`run-name ${ride.run.level}`} key={ride.run.name}>{ride.run.name}<small>{LEVEL_NAMES[ride.run.level]}</small></div>}
      {next && (
        <div className={`next ${!next.run ? 'goal' : engine.place!.groves.includes(next.run) ? 'wild' : next.level}`}>
          <b>{ARROWS[next.side]}</b>{next.run?.name ?? '終點'}{next.run && <small>{LEVEL_NAMES[next.level]}</small>}
          <span>{Math.max(10, Math.round(next.far / 10) * 10)} 公尺</span>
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
  else if (result) note = result.isBest ? { text: '最佳時間！', tone: 'faster' } : { text: `最佳 ${clock(result.best)}`, tone: '' }
  else if (compare && split) {
    const gap = Math.round(split.seconds * 10) / 10, { name } = split
    note = gap === 0 ? { text: `和${name}一樣快`, tone: '' }
      : gap < 0 ? { text: `比${name}快 ${(-gap).toFixed(1)} 秒`, tone: 'faster' } : { text: `比${name}慢 ${gap.toFixed(1)} 秒`, tone: 'slower' }
  }
  return (
    <div className="card timer">
      <span>時間</span><b>{clock(ride.elapsed)}</b>
      {note && <em className={note.tone}>{note.text}</em>}
    </div>
  )
}

/** 坐在纜車上：看成績單和風景。用手指玩時，纜車的名稱和到站的按鈕都放在下面那張卡片。 */
function LiftHud({ engine, ride, ascent, waiting, sign }: { engine: Engine; ride: RideState; ascent: NonNullable<RideState['ascent']>; waiting: Challenge | null; sign: boolean }) {
  const { touch } = engine, { cue } = ascent
  // 快到站時收起成績單，才看得到車站
  const result = cue ? null : ride.result, tip = cue === 'now' ? '就是現在！' : cue === 'ready' ? '準備下車…' : '到站了，準備下車'
  const name = <div className="run-name" style={{ background: LIFT_COLORS[ascent.kind] }}>{ascent.name}<small>往{ascent.rise < 0 ? '下' : '上'} {Math.abs(ascent.rise)} 公尺</small></div>
  return (
    <>
      {!touch && <div className={`sign ${result ? 'beside' : ''}`}>{name}</div>}
      <div className="card timer"><span>海拔（公尺）</span><b>{number(ride.altitude)}</b></div>
      {result && (ride.beginner ? <Welcome result={result} hotel={engine.place!.hotel?.name} waiting={waiting} grip={engine.grip} hand={engine.getState().save.hand} duels={engine.duels} /> : <RideReport engine={engine} result={result} />)}
      <div className={`card boost ${result ? 'beside' : ''} ${cue === 'now' ? 'now' : ''}`}>
        {sign && <SignButton engine={engine} where="lift" />}
        {touch ? <span className="keys">{cue ? <b>{tip}</b> : name}{cue !== 'done' && <button {...tapped(engine.skipLift)}>{cue ? '站起來' : '直接到站'}</button>}</span>
          : cue ? <span className="keys"><b>{tip}</b>{cue !== 'done' && <span><kbd>空白鍵</kbd> 站起來</span>}</span>
          : <span className="keys"><span><kbd>←</kbd> <kbd>→</kbd> 轉頭看風景</span><span><kbd>空白鍵</kbd> 直接到站</span></span>}
        <Bar fill={ascent.progress} />
        {touch && !cue && <p>拖曳畫面看風景</p>}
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
        <span className="keys"><b>下車囉</b>{engine.touch ? <button {...tapped(engine.skipLift)}>直接出發</button> : <span><kbd>空白鍵</kbd> 直接出發</span>}</span>
      </div>}
    </>
  )
}

/** 按 Enter 會做什麼 */
const ACTIONS = { sit: '坐下', lie: '躺下', sleep: '睡覺', soak: '泡溫泉' }
/** 正在休息時，按方向鍵會做什麼 */
const RISES = { sit: '站起來', lie: '起床', asleep: '起床', soak: '起來' }

/** 在飯店裡走路和休息。 */
function LobbyHud({ engine, lobby: { hotel, room, action, resting } }: { engine: Engine; lobby: Indoors }) {
  const { name } = ROOMS[room], { touch } = engine
  const text = !action ? '' : action.do !== 'door' ? ACTIONS[action.do] : action.to === 'outside' ? '穿上雪板出去' : action.to === 'lobby' ? '回大廳' : `走進${ROOMS[action.to].name}`
  const color = ROOMS[action?.do === 'door' && action.to !== 'outside' ? action.to : room].color
  return (
    <>
      <div className="sign"><div className="run-name" key={room} style={{ background: ROOMS[room].color }}>{room === 'lobby' ? hotel : name}<small>{room === 'lobby' ? name : resting === 'asleep' ? '晚安，做個好夢' : hotel}</small></div></div>
      {action && <button className="card tip board" {...tapped(engine.visit)} style={{ background: color }}><kbd>Enter</kbd> {text}</button>}
      {(resting || !touch) && (
        <div className="card strolling">
          <span>{engine.grip === 'thumb' ? '按住往旁邊滑，' : <><kbd>←</kbd> <kbd>↑</kbd> <kbd>↓</kbd> <kbd>→</kbd> </>}{resting ? RISES[resting] : '走路'}</span>
          {!resting && <><span><kbd>空白鍵</kbd> 跳一下</span><span><kbd>C</kbd> 看自己</span></>}
        </div>
      )}
    </>
  )
}

/** 這裡有哪些雪道可以滑：只是提示，亮著的是現在要去的那條，點別的就轉過去。 */
function Fork({ engine, fork: { ways, at } }: { engine: Engine; fork: NonNullable<RideState['fork']> }) {
  return (
    <div className="fork" role="group" aria-label="選雪道">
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
    <span>到</span>{runs.slice(0, 2).map((r) => <em key={r.name} className={r.level}>{r.name}・{LEVEL_NAMES[r.level]}</em>)}
    <span>{runs.length > 2 && `等 ${runs.length} 條，`}落差 {number(drop)} 公尺</span>
  </small>
)

const WHY: Record<Onward['why'], string> = { again: '再滑一次', higher: '去更高的地方', other: '換個地方滑' }

/** 滑完一趟，接下來去哪裡：搭最近的纜車、去別的地方，或看地圖自己選。選了就直接帶過去；想自己在山腳滑就收起來。 */
function Next({ engine, onward, hotel, stamped, promised, beginner }: { engine: Engine; onward: Onward[]; hotel?: string; stamped: Stamped | null; promised: GameState['promised']; beginner: boolean }) {
  const next = beginner ? null : stamped?.next
  return (
    <div className="card onward" role="group" aria-label="接下來去哪裡">
      <h2>接下來去哪裡？</h2>
      <button className="shut" tabIndex={-1} aria-label="收起來" title="收起來（0）" {...tapped(() => engine.fold(true))}><Icon name="close" /></button>
      {promised && <button className="promised" tabIndex={-1} {...tapped(engine.keepPromise)}><b>學會了，去和{promised.name}對戰</b></button>}
      {stamped && (
        <section className="stamped" role="status">
          <i>{stamped.done === stamped.total ? '全滑過' : '蓋章'}</i>
          <span><b>{stamped.name}</b><small>{stamped.resort} {stamped.done}／{stamped.total}</small></span>
          {next && <button tabIndex={-1} aria-label={`蓋下一個章，${next.place}`} title={next.place} {...tapped(() => engine.rideFrom(next.resort, next.start))}>下一個章</button>}
        </section>
      )}
      <div>
        {onward.map((to, i) => (
          <button key={i} tabIndex={-1} {...tapped(() => engine.board(i))} style={{ background: LIFT_COLORS[to.kind] }}>
            <b><kbd>{i + 1}</kbd>{WHY[to.why]}</b>
            <span>搭{to.name}</span>
            <Leads to={to} />
          </button>
        ))}
        <div className="others">
          <button className="browse" tabIndex={-1} {...tapped(engine.openMap)}><b><kbd>{onward.length + 1}</kbd>{engine.canShare ? '看地圖選' : '看地圖自己選'}</b></button>
          {engine.canShare && <button className="dare" tabIndex={-1} {...tapped(engine.share)}><b>向朋友挑戰</b></button>}
        </div>
      </div>
      {hotel && <p>也可以滑去橘色箭頭的{hotel}</p>}
    </div>
  )
}

/** 饅頭道的節奏：接下來換哪一邊，以及連續幾顆。 */
function Beat({ moguls: { streak, next }, grip }: { moguls: NonNullable<RideState['moguls']>; grip: Engine['grip'] }) {
  return (
    <div className="card lesson beat" role="status">
      <b className={next < 0 ? 'on' : ''}>←</b>
      <span>{streak > 1 ? `連續 ${streak} 顆` : grip === 'thumb' ? '左右滑，繞過雪包' : '左右換邊，繞過雪包'}</span>
      <b className={next > 0 ? 'on' : ''}>→</b>
    </div>
  )
}

/** 旁邊的纜車；卡住或離滑道太遠時，改成回去的辦法。 */
function Nearby({ engine, ride: { dock, hint, finished } }: { engine: Engine; ride: RideState }) {
  if (dock) return (
    <button className="card tip board" {...tapped(() => engine.board())} style={{ background: LIFT_COLORS[dock.kind] }}>
      <kbd>Enter</kbd> 搭{dock.name}{dock.rise < 0 ? '下山' : '上山'}
      <Leads to={dock} />
    </button>
  )
  if (!hint) return null
  const why = hint === 'stuck' ? '卡住了嗎？' : '有點遠了', way = finished ? '到最近的車站' : '回到滑道'
  return engine.touch ? <button className="card tip board back" {...tapped(engine.backToRun)}>{why}{hint === 'far' && '，'}{way}</button>
    : <div className="card tip">{why}按 <kbd>R</kbd> {way}</div>
}

/** 正在滑行。pro 多了坡度、海拔尺、前方路況和快慢比較；用手指玩時畫面小，儀表只留時速，加速能量畫在按鈕上；直拿單手滑的 pro 換成 Dial 和海拔。 */
function SkiHud({ engine, ride, pro, jumpMode, stamped, promised }: { engine: Engine; ride: RideState; pro: boolean; jumpMode: JumpMode; stamped: Stamped | null; promised: GameState['promised'] }) {
  const { dock, hotel, air, board } = ride, { touch } = engine, full = pro && !touch
  return (
    <>
      <GhostTag engine={engine} />
      <Sign engine={engine} ride={ride} next={ride.ahead.junctions[0]} />
      <Timer ride={ride} compare={pro} />
      {touch ? <Speed speed={ride.speed} /> : <Gauge ride={ride} pro={pro} label={board ? '蹲低 ↑' : undefined} />}
      {full && <Tape altitude={ride.altitude} drop={ride.drop} />}
      {full && <Slope degrees={ride.slope} />}
      {/* 山腳要看的是搭車的提示，不再需要前方路況和抓地力 */}
      {!ride.finished && !dock && !hotel && (
        <div className="dash">
          {board && !ride.moguls && !ride.weave && <Grip engine={engine} />}
          {full && <Ahead ahead={ride.ahead} />}
        </div>
      )}
      {pro && touch && !ride.finished && !dock && !hotel && <><Altitude engine={engine} ride={ride} /><Dial engine={engine} ride={ride} race={!!board && !ride.moguls && !ride.weave} /></>}
      {ride.lesson && <LessonTip lesson={ride.lesson} jumpMode={jumpMode} grip={engine.grip} />}
      {ride.moguls && !ride.lesson && <Beat moguls={ride.moguls} grip={engine.grip} />}
      {ride.weave && ride.weave.streak > 1 && !ride.lesson && <div className={ride.weave.neat ? 'card lesson beat gaps neat' : 'card lesson beat gaps'} role="status"><span>連續 {ride.weave.streak} 道縫</span></div>}
      {engine.coaching && !ride.moguls && !ride.weave && <Coach ride={engine.carver!} tricks thumb={engine.grip === 'thumb'} />}
      {full && air && (
        <div className="panel-dark air" aria-hidden="true">
          <b>{air.height.toFixed(1)}<small>公尺</small></b><span>離地高度</span>
          <b>{air.seconds.toFixed(1)}<small>秒</small></b><span>騰空時間</span>
        </div>
      )}
      <Angle engine={engine} />
      <Toasts toasts={ride.toasts} />
      {ride.cheering && <div className="shout arrived">抵達山腳！</div>}
      {hotel ? (
        <button className="card tip board" {...tapped(engine.visit)} style={{ background: HOTEL_COLOR }}><kbd>Enter</kbd> 走進{hotel}</button>
      ) : ride.onward && !ride.folded ? <Next engine={engine} onward={ride.onward} hotel={engine.place!.hotel?.name} stamped={stamped} promised={promised} beginner={ride.beginner} /> : ride.onward ? (
        <div className="folded">
          <button className="card reopen" tabIndex={-1} {...tapped(() => engine.fold(false))}><kbd>0</kbd> 接下來去哪裡？</button>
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
        // 第一趟先用簡潔的畫面，不要一次給太多數字
        : <SkiHud engine={engine} ride={ride} pro={style === 'pro' && !ride.beginner} jumpMode={jumpMode} stamped={stamped} promised={promised} />}
      {arriving?.hint && !engine.touch && <div className="keys-hint" role="img" aria-label="左右鍵轉彎"><kbd>←</kbd><kbd>→</kbd></div>}
      {arriving?.shown === 0 && <Credits />}
      {!lobby && ride.fork && <Fork engine={engine} fork={ride.fork} />}
      {!lobby && <Minimap engine={engine} next={ascent ? undefined : ride.ahead.junctions.find((j) => j.side)} />}
    </div>
  )
}
