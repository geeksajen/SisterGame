# 連線功能

從 CLAUDE.md 拆出來；改短網址、群組每週排名、雙人即時對戰、帳號和雲端進度時先讀。

### 短網址

- 傳出去的挑戰是 `#s=` 加 8 個字的代號（`short-link.ts`），挑戰碼存在 Firebase 的 `dares/代號`，由 `src/depot.ts` 存（`stow`）和拿（`unfold`）。它用 `fetch`，不用 Firebase 的程式，因為 `main.ts` 會 import 它。
- 打開分享畫面時就先存好（`ui/use-short.ts`），按下去才能馬上打開 LINE；存不進去或等太久，就用整串的 `#c=`，**不能因為資料庫有問題就傳不出去**。滑完的畫面和「揪朋友一起滑」出現時（`App` 的 `inviting`）先呼叫 `warm` 登入，打開分享才快；加新的分享入口時也要。
- 打開時 `main.ts` 先把 `#s=` 換成 `#c=`，後面都和長網址一樣；遊戲開著時收到的由 `Engine.fetchDare` 處理。找不到是 `missing`，連不上是 `unreached`，網址留著重新載入再試。
- 存進去的不能改、不能刪，也沒有期限；代號和長度的限制寫在 `short-link.ts` 和 `database.rules.json` 兩個地方，要一起改。
- 匿名登入在 `src/stranger.ts`，和對戰共用同一個人，不要另外登入。

### 群組每週排名

- 使用者要的是「**不同時間滑但有排名**」。規則在 `league.ts`（純函式），連結和每週賽道在 `league-link.ts`（`main.ts` 會 import，要保持很小），資料庫在 `src/ledger.ts`，介面是 `ui/League.tsx`，流程在 `Engine` 的「群組每週排名」那一段。
- 每週賽道就是前一個星期日的每日賽道（`weeklyEvent`），只有名字不同，所以挑戰碼、影子、旗門的檢查都沿用。換週固定是台灣時間星期一 0:00，`DAWN` 和 `database.rules.json` 裡的 `946828800000` 是同一個時刻，要一起改。
- `GameState.league` 是 `LeagueScene`；`Engine.league` 有值代表正在群組裡。要追的人就放進 `rival`，所以影子、嗆聲、頒獎台都和挑戰朋友共用；這時 `settleDuel` 不動 `save.challenge` 和次數。一趟只追一位（`targetOf`），每次出發前由 `chaseNext` 換。
- 滑完先在這台算好名次（`rankRun`），再存、再讀最新的。存不進去是 `saved: 'failed'`，要能再試，不能擋住繼續滑。
- 資料庫裡的成績是別人寫的，`readWeek` 逐筆檢查，讀不出來就跳過那一筆。每個人只能寫自己這一週的。多寫一個欄位要改規則、跑 `npm run test:rules`，並請使用者重新貼上。
- 一週的頒獎是 `GateMode.crown`，三個人的台子在 `PodiumView` 的 `others`；看過哪一週記在 `save.groups` 的 `seen`（每台裝置自己的）。
- 網址的 `#w=` 留到離開才清掉。和其他挑戰一樣不經過首頁、不改 `taught`。

### 雙人即時對戰

- 兩邊各自滑、各自計時，只經過房間交換狀況，輸贏只比兩人的時間。規則在 `duel.ts`，只認得 `Wire` 這個介面；`src/line.ts` 用 Firebase 做出 `Wire`，按下對戰才動態 `import`，不要讓別的檔案靜態 import 它。測試用記憶體裡的 `Hub` 代替。
- `src/firebase.ts` 的 `PROJECT` 是 `null` 時整個功能不出現。設定不是密碼；權限在 `firebase/database.rules.json`，房間多寫一個欄位就要一起改並跑 `npm run test:rules`，而且要請使用者到 Firebase 主控台重新貼上。改房間的寫法或規則時把 `duel.ts` 的 `VERSION` 加一。
- 房間裡的東西是對方寫的，都經過 `readRoom` 檢查。
- `GameState.duel` 是 `DuelScene`；`Engine.duel` 是房間，`Engine.opponent` 有值代表正在比。`Engine.tickDuel` 每一幀都跑（包括載入時）；比賽中由 `advanceDuel` 推進，畫面停住的時間用 `GateRide.fallBehind` 算進成績，所以比賽中 `screen` 一直是 `playing`，選單是 `duel.menu`，不會進 `paused`。
- 超車的表情和嗆聲（`banter.ts`）只用兩邊都有的過門時間和第幾場算出來，所以兩邊會看到同一句，沒有另外傳，也不用改資料庫權限。不能用只有一邊知道的東西決定說什麼。`DuelScene.banter` 有值就是正在說。
- 比完的頒獎台：`report.ts` 的 `storyOf` 決定標題和輸的人的糗樣，和 `banter.ts` 一樣只用兩邊都有的成績和第幾場，兩支手機才會一樣，不能用只有一邊知道的東西。`GateMode.award` 建 `PodiumView`（`view/podium.ts`），這時 `GateRider.offstage` 把自己的角色收起來；重新站上起點就清掉。介面（`ui/Podium.tsx`）量好標題和名牌中間剩下哪裡，用 `engine.frameStage` 交給它。贏的人固定在右邊，平手時是房主在右邊。
- 連戰比分（`DuelState.score`）由 `Duel.count` 從房間裡最後一場的結果算，記在 `Wire.tally`（這台裝置的 `localStorage`），沒有寫進房間，所以不用改資料庫權限。同一場可能先算棄權、後來又收到成績，所以最後一場先留著，下一場才加進去。
- 戰報圖是 `ui/report-card.ts`：`engine.photograph` 把畫布暫時改成圖的大小拍一張，再寫上字。要在按下去的當下同步做好，中間不能有 `await`，不然手機不讓打開分享選單。圖要維持橫的（1200×630），字要大到在聊天室縮成三分之一還看得清楚。
- `GhostView` 也畫對手：`Shade` 有 `live` 就是即時的（`Live`），有 `route` 是重播。
- 匿名的代號存在瀏覽器裡（`browserLocalPersistence`），房主關掉後再點自己的連結才回得去；所以同一個瀏覽器的兩個分頁是同一個人，自己測對戰要開無痕視窗。
- 房主離開後房間留 `HOLD` 秒，兩個人同時在過（`Duel.met`）就只留 `AWAY` 秒。沒有伺服器會準時刪，由看到的人用 `players/*/gone` 的時間判斷：`peek`（打開連結）、客人的 `tick`、連回來的房主 `hear`。`gone` 只能由 `hear` 看過時間後清掉，不要在 `line.ts` 一連線就清。`Wire.memo` 記房主最後開的房間和 `met`，下次開房間時順手刪掉舊的。
- 「傳到 LINE」（`lineShare`）只有手機的 LINE 支援，電腦維持複製。iPhone 和 LINE 裡面直接換網址（iPhone 用 `window.open` 會多留一頁空白的擋住遊戲），其他瀏覽器開新分頁，才不會離開房間。
- `#duel` 是「即時對戰」的專用網址（`lesson.ts` 的 `DUEL_PAGE`）：`openLink` 直接呼叫 `practise`，不經過首頁，也不把 `taught` 設成 `true`。已經貼到外面宣傳了，不能改。`main.ts` 先下載的雪場和 `practise` 都用 `courseOf` 決定，兩邊才會一樣。
- 房間代號留在網址的 `#d=`，手機切出去再回來、網頁重新載入時才回得到房間；離開時由 `hangUp` 清掉。

### 帳號和雲端的進度

- `progress.ts` 決定兩份進度怎麼合（`merge`、`exchange`），`keeper.ts` 是登入、存檔、登出、刪除的流程，只認得 `Vault` 這個介面；`src/account.ts` 用 Firebase 做出 `Vault`，動態 `import`，不要讓別的檔案靜態 import 它。介面是 `ui/Account.tsx`。
- 合併要能重複做、先合哪邊都一樣。存檔加了欄位時，要決定它是跟著帳號（放進 `KEPT` 或 `LOOK`，並在 `merge` 寫怎麼合）還是每台自己的設定（放進 `cleared`）。
- 雲端是一串 JSON，存在 `saves/帳號代號`。看不懂的欄位和造型要原封不動留著，舊版的遊戲才不會弄丟新版存的東西。
- 帳號和對戰是兩個分開的 Firebase 連線：對戰一直是匿名的，朋友才看不到帳號。帳號的連線存完就斷，免費方案的 100 人同時連線留給對戰。
- 登入視窗要在點擊的當下打開（`Vault.signIn` 前面不能有 `await`），不然手機會擋住。
- `worker/index.ts` 在 `powshi.com/__/auth/` 轉接 Firebase 的登入頁，Google 的登入畫面才能寫 `powshi.com`。要用的網址 `https://powshi.com/__/auth/handler` 也要登記在 Google Cloud 的 OAuth 用戶端。
- 從 LINE 打開瀏覽器時，進度寫在網址的 `#p=`（`parcel.ts`）：`Engine.packed` 先準備好網址，`openLink` 讀出來放進 `GameState.parcel`，玩家在首頁按「帶過來」才用 `merge` 合進去，因為連結可能是別人給的。影子和帳號不帶。存檔加了要跟著帳號的欄位時，`CARRIED` 也要加。
- `claim` 時 `owner` 不同就不帶原本的進度，同一台手機換人登入才不會混在一起。
- 登入的人可以改自己的進度，所以金幣不能當真的錢；要收費的東西得由 server 記。
