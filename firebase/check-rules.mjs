// 檢查 database.rules.json：該寫的寫得進去，別人的東西改不了。
// 用 npm run test:rules 執行，會開 Firebase 的模擬器（要有 Java），不會連到真的專案。
import { deleteApp, initializeApp } from 'firebase/app'
import { connectAuthEmulator, getAuth, signInAnonymously } from 'firebase/auth'
import { connectDatabaseEmulator, get, getDatabase, ref, set, update } from 'firebase/database'

const CODE = 'Abcdef_-12', apps = []
async function join(name) {
  const app = initializeApp({ apiKey: 'demo', projectId: 'demo-snow', databaseURL: 'http://127.0.0.1:9000/?ns=demo-snow-default-rtdb' }, name), auth = getAuth(app), db = getDatabase(app)
  apps.push(app)
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
  connectDatabaseEmulator(db, '127.0.0.1', 9000)
  const me = name === 'nobody' ? 'nobody' : (await signInAnonymously(auth)).user.uid
  const at = (path, code = CODE) => ref(db, `rooms/${code}${path && `/${path}`}`)
  return { me, put: (path, v, code) => set(at(path, code), v), change: (values, code) => update(at('', code), values), read: (path) => get(at(path)), all: () => get(ref(db, 'rooms')) }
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

await Promise.all(apps.map(deleteApp))
console.log(failed ? `${failed} 項不對` : '全部正確')
process.exit(failed ? 1 : 0)
