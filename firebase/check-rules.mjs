// 檢查 database.rules.json：該寫的寫得進去，別人的東西改不了。
// 用 npm run test:rules 執行，會開 Firebase 的模擬器（要有 Java），不會連到真的專案。
import { deleteApp, initializeApp } from 'firebase/app'
import { connectAuthEmulator, getAuth, GoogleAuthProvider, signInAnonymously, signInWithCredential } from 'firebase/auth'
import { connectDatabaseEmulator, get, getDatabase, ref, set, update } from 'firebase/database'

const CODE = 'Abcdef_-12', GOOGLE = ['winter', 'summer'], apps = []
async function join(name) {
  const app = initializeApp({ apiKey: 'demo', projectId: 'demo-snow', databaseURL: 'http://127.0.0.1:9000/?ns=demo-snow-default-rtdb' }, name), auth = getAuth(app), db = getDatabase(app)
  apps.push(app)
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
  connectDatabaseEmulator(db, '127.0.0.1', 9000)
  const me = name === 'nobody' ? 'nobody' : (await (GOOGLE.includes(name) ? signInWithCredential(auth, GoogleAuthProvider.credential(JSON.stringify({ sub: name, email: `${name}@example.com`, email_verified: true }))) : signInAnonymously(auth))).user.uid
  const at = (path, code = CODE) => ref(db, `rooms/${code}${path && `/${path}`}`)
  return { me, put: (path, v, code) => set(at(path, code), v), change: (values, code) => update(at('', code), values), read: (path) => get(at(path)), all: () => get(ref(db, 'rooms')), keep: (who, v) => set(ref(db, `saves/${who.me}`), v), look: (who) => get(ref(db, `saves/${who.me}`)), saves: () => get(ref(db, 'saves')), dare: (v, id = 'K7Q4MX2P') => set(ref(db, `dares/${id}`), v), dared: (id = 'K7Q4MX2P') => get(ref(db, `dares/${id}`)), dares: () => get(ref(db, 'dares')) }
}
let failed = 0
async function check(name, allowed, act) {
  const ok = await act().then(() => true, () => false)
  if (ok !== allowed) failed++
  console.log(`${ok === allowed ? '✓' : '✗ 不對'} ${name}：${ok ? '可以' : '被擋下'}`)
}

const [host, guest, third, nobody] = await Promise.all(['host', 'guest', 'third', 'nobody'].map(join))
const info = (who, made = Date.now()) => ({ version: 1, edition: 4, event: 'gs', host: who.me, made })
const player = { name: '安娜', outfit: 'courier', board: 'gs', stance: null, ready: 0 }
const open = (who, made) => ({ info: info(who, made), [`players/${who.me}`]: player })
const enter = (who) => ({ guest: who.me, [`players/${who.me}`]: player })

await check('沒有登入的人開房間', false, () => nobody.change(open(host)))
await check('冒用別人的代號開房間', false, () => third.change(open(host)))
await check('奇怪的房間代號', false, () => host.change(open(host), 'short'))
await check('假裝是以前開的房間', false, () => host.change(open(host, 5)))
await check('開房間', true, () => host.change(open(host)))
await check('蓋掉別人的房間', false, () => third.change(open(third)))
await check('列出所有房間', false, () => third.all())
await check('沒有登入的人看房間', false, () => nobody.read(''))
await check('還沒進來就寫玩家資料', false, () => guest.put(`players/${guest.me}`, player))
await check('進房間', true, () => guest.change(enter(guest)))
await check('第三個人進房間', false, () => third.change(enter(third)))
await check('第三個人關掉房間', false, () => third.put('', null))
await check('客人關掉房間', false, () => guest.put('', null))
await check('改賽道', false, () => host.put('info/event', 'other'))
await check('按準備好', true, () => guest.put(`players/${guest.me}/ready`, 1))
await check('幫別人按準備好', false, () => guest.put(`players/${host.me}/ready`, 1))
await check('名字太長', false, () => guest.put(`players/${guest.me}/name`, 'x'.repeat(60)))
await check('多寫別的東西', false, () => guest.put(`players/${guest.me}/junk`, 'x'))
await check('客人叫出發', false, () => guest.put('heat', { n: 1, at: Date.now() }))
await check('房主叫出發', true, () => host.put('heat', { n: 1, at: Date.now() + 3500 }))
await check('同一場叫兩次', false, () => host.put('heat', { n: 1, at: Date.now() + 3500 }))
await check('開始滑', true, () => guest.change({ [`runs/${guest.me}`]: { heat: 1 }, [`players/${guest.me}/ready`]: 0 }))
await check('傳位置和過門時間', true, () => guest.change({ [`runs/${guest.me}/spot`]: { t: 0.2, x: 1, z: -2.5, lift: 0 }, [`runs/${guest.me}/splits`]: [310, 620] }))
await check('傳成績', true, () => guest.put(`runs/${guest.me}/end`, { missed: 0, marks: 'cs', splits: [310, 620, 900] }))
await check('改別人的成績', false, () => guest.put(`runs/${host.me}`, { heat: 1 }))
await check('外人說誰棄權', false, () => third.put('heat/out', host.me))
await check('棄權寫成外人', false, () => host.put('heat/out', third.me))
await check('說誰棄權', true, () => guest.put('heat/out', host.me))
await check('棄權改成另一個人', false, () => host.put('heat/out', guest.me))
await check('下一場', true, () => host.put('heat', { n: 2, at: Date.now() }))
await check('客人離開', true, () => guest.change({ guest: null, [`players/${guest.me}`]: null, [`runs/${guest.me}`]: null }))
await check('空出來以後換別人進來', true, () => third.change(enter(third)))
await check('房主關掉房間', true, () => host.put('', null))
await check('關掉以後還在傳', false, () => third.put(`runs/${third.me}/spot`, { t: 1, x: 1, z: 1, lift: 0 }))

const [winter, summer] = await Promise.all(GOOGLE.map(join))
await check('用 Google 登入的人存進度', true, () => winter.keep(winter, '{"best":5}'))
await check('讀自己的進度', true, () => winter.look(winter))
await check('讀別人的進度', false, () => summer.look(winter))
await check('改別人的進度', false, () => summer.keep(winter, '{}'))
await check('刪別人的進度', false, () => summer.keep(winter, null))
await check('列出所有人的進度', false, () => winter.saves())
await check('匿名的人存進度', false, () => host.keep(host, '{}'))
await check('沒有登入的人讀進度', false, () => nobody.look(winter))
await check('進度寫成別的東西', false, () => winter.keep(winter, { best: 5 }))
await check('進度太大', false, () => winter.keep(winter, 'x'.repeat(2000001)))
await check('刪掉自己的進度', true, () => winter.keep(winter, null))

const dare = 'DFMDFm4C_-'.repeat(40)
await check('沒有登入的人存挑戰', false, () => nobody.dare(dare))
await check('奇怪的挑戰代號', false, () => host.dare(dare, 'K7Q4MX20'))
await check('挑戰寫成別的東西', false, () => host.dare({ code: dare }))
await check('挑戰裡有奇怪的字', false, () => host.dare(`${dare}<b>`))
await check('挑戰太短', false, () => host.dare('abc'))
await check('挑戰太長', false, () => host.dare('x'.repeat(4001)))
await check('存挑戰', true, () => host.dare(dare))
await check('沒有登入的人打開挑戰', true, () => nobody.dared())
await check('蓋掉別人的挑戰', false, () => guest.dare(dare))
await check('改自己的挑戰', false, () => host.dare(`${dare}a`))
await check('刪掉挑戰', false, () => host.dare(null))
await check('列出所有挑戰', false, () => host.dares())

await Promise.all(apps.map(deleteApp))
console.log(failed ? `${failed} 項不對` : '全部正確')
process.exit(failed ? 1 : 0)
