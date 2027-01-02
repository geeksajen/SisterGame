# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

《雪崩快遞》：低多邊形 3D 滑雪遊戲，Three.js + React 19 + TypeScript，用 Electron 包成桌面程式。四種玩法（`Mode`）：`solo` 雪崩山路、`duo` 兩人分割畫面比賽、`resort` 雪場自由滑（苗場、貓魔、留壽都、Kiroro）、`gates` 競速練習（旗門賽道：每日賽道，以及固定的男子大迴轉）。打開遊戲的首頁就是雪場：人站在起點，按「開始滑」直接出發；其他玩法是首頁上的小按鈕。

玩法規則、按鍵、每個檔案的用途，以及「想調整手感要改哪裡」的對照表都在 [README.md](README.md)，改數值前先查那張表。

## 和設計有關的任務

只要會動到玩家看得到的畫面，就**先讀 [docs/design.md](docs/design.md)**，再想設計或寫程式：新頁面、按鈕、圖示、卡片、提示、動畫、顏色、版面、介面文字、示意圖，小改也算。提案和做完檢查時都照它對一遍，特別是「看得出哪裡能點」。使用者改了想法，或定了新的原則，同一個 commit 更新那份文件。

## 指令

```bash
npm run dev                 # 開桌面視窗（Vite + Electron）
npm run dev:web             # 只開瀏覽器版
npm run build               # tsc -b 後打包到 dist/ 與 dist-electron/
npm start                   # 執行打包後的桌面版，要先 build
npm run build:play          # 打包獨立的試玩版到 play/；使用者可能正開著它玩，沒被要求就不要執行
npm run play                # 開啟上次打包的試玩版，存檔和開發版分開
npm run build:web           # 打包網頁版到 web/（靜態檔案，可以放在子目錄）
npm run preview:web         # 在瀏覽器看打包好的網頁版
npm run test:rules          # 檢查雙人對戰和短網址的資料庫權限（要有 Java），改 firebase/database.rules.json 後要跑
npm run lint
npx tsc -b                  # 只做型別檢查
npm test                    # 全部測試，約 40–80 秒
npx vitest run src/game/sim.test.ts                      # 單一檔案
npx vitest run src/game/sim.test.ts -t "同一個種子"       # 單一測試，用名稱比對
npm run resort -- naeba     # 重新產生 src/game/resorts/naeba.json（會連網，見 docs/resort-data.md）；貓魔是 nekoma，留壽都是 rusutsu，Kiroro 是 kiroro
npm run portraits           # 重拍雪場列表的縮圖、載入畫面的圖和分享預覽圖 public/share.jpg（開隱藏的 Electron 視窗，約 10 秒）；只拍一種就加 -- climb 或 -- share（日文和英文是 share-ja、share-en）；六種分享的小圖是 -- scenes；滑完的票是 -- tickets
```

Vitest 以檔案為單位平行執行，所以跑很久的模擬測試各自放一個檔案（例如 `dodge-rides.test.ts`、`dodge-room.test.ts`），新增長測試時照做。

開發模式下主控台有 `window.engine`：`engine.sim` 是玩家 1 在雪崩山路的狀態，`engine.freeRide` 是雪場裡的狀態，`engine.gateRide` 是競速練習的狀態，`engine.place` 是雪場資料，`engine.advance(dt)` 可以手動推進時間。

## 架構

### 規則與畫面分開

- **規則**（`terrain`、`course`、`skater`、`sim`、`race`、`resort`、`moguls`、`powder`、`rhythm`、`weave`、`drift`、`relief`、`park`、`bridge`、`freeride`、`crowd`、`knock`、`wildlife`、`ascent`、`alight`、`terminal`、`lobby`、`rooms`、`ride-log`、`bits`、`ghost`、`live`、`challenge`、`records`、`run-link`、`short-link`、`glide-in`、`stretch`、`company`、`host`、`course-link`、`nudge`、`duel`、`league`、`league-link`、`banter`、`report`、`podium`、`finale`、`tickets`、`carve`、`carve-ride`、`aerial`、`flow`、`turns`、`gates`、`gate-ride`、`lesson`、`entrance`、`touch`、`quality`、`save`、`passport`、`medals`、`progress`、`parcel`、`moving`、`keeper`、`outfits`、`wages`）不能 import `three` 或碰 DOM，測試直接在 Node 裡跑。`save.ts` 的 `localStorage` 只在 `loadSave`／`writeSave` 用到，測試的是 `parseSave`。
- **畫面**在 `src/game/view/`，只讀規則的狀態。`rider.ts` 與子類別是兩者的橋樑：鏡頭、音效、雪屑、提示。
- **看到的地形就是碰得到的地形**：規則與畫面共用同一個高度函式。山路是 `terrain.ts` 的 `groundHeight`，雪場是 `Resort.heightAt`。不要在畫面另外算高度。
- **規則裡的亂數要可重現**：用 `createRandom(seed)` 或 `hash2`，不要用 `Math.random()`。種子由 `engine.ts`／`resort-mode.ts` 產生後傳入；`Math.random()` 只用在特效和聲音。

### 兩個平行的場地

| | 雪崩山路（solo、duo） | 雪場（resort） |
| :-- | :-- | :-- |
| 規則 | `Sim extends Skater`；比賽由 `Race` 包住兩個 `Sim` | `FreeRide extends Skater`，掛上 `Crowd`、`Wildlife`；競速借用雪場，見下面 |
| 玩家畫面 | `RoadRider extends Rider` | `MountainRider extends Rider` |
| 世界畫面 | `WorldView`，隨距離產生與回收區塊 | `MountainView`，依距離切換細節 |
| 流程 | `Engine` 直接控制 | `ResortMode`（地圖、滑行、搭纜車、飯店） |

`Skater` 放兩邊共用的起跳、特技、落地。改它會同時影響所有玩法和兩種跳法（`instant`、`charge`），兩種跳法都要維持可玩，測試也兩種都跑。

兩個場地共用同一個 `Scene`、材質、`Atmosphere` 和 `SnowSpray`。`Engine.away` 代表人在雪場；切換時要 `bench()`／`hide()` 另一邊、呼叫 `atmosphere.enter()`，並換掉 `spray.ground`。兩人比賽時每位玩家各有一份 `WorldView`，畫誰的畫面前才切換 `visible`。

### 滑行只有兩套：放鬆和競速

使用者定的大原則，之後改滑行都照這個：

| | 哪些玩法 | 規則 |
| :-- | :-- | :-- |
| **放鬆** | 雪場自由滑、雪崩山路（1 人、2 人） | `FreeRide`、`Sim`，共用的在 `Skater` |
| **競速** | 競速練習、即時對戰（過旗門） | `GateRide`，物理在 `carve.ts` |

- **要改就一起改**：同一套裡的每個玩法滑起來要一樣，不能只改雪場。兩套都有的東西（身體的重量感、速度感、雪的聲音、空中動作、專業儀表）要兩套一起改。加新的手感時，三個 `Rider`（`MountainRider`、`RoadRider`、`GateRider`）都要看過。
- **玩家不能選操控**：玩哪一種就決定是哪一套，雪場自由滑沒有競速，不要加回選項。
- 遊戲還在開發，改手感時不用顧慮舊紀錄、分數和對戰公不公平；好滑優先。
- 只有放鬆或競速才有的：轉彎的輕重（`Skater.weighted`）和加速條是放鬆的；立刃、抓地力和蹲低是競速的。

改滑行手感、雪板、空中動作或旗門賽道之前，先讀 [docs/skiing.md](docs/skiing.md)。硬性規則：改單板時，雙板的算式要一個數字都不變；換板一律用 `engine.setSport`、`setStance`、`chooseBoard`；改每日賽道的 `VENUES` 或 `RULES` 要把 `EDITION` 加一；規則裡不要自己呼叫 `new Date()`。

### 影子與挑戰碼

- `RideLog.recorder` 每 0.2 秒記一次位置，得到 `Route`；`Ghost`（`ghost.ts`）重播它，朝向、速度和傾斜都從路線的彎度算，不另外存。
- `GhostView` 只有一個，放在 `Stage.ghost`，所有玩法共用：`begin(影子或 null)` 換人，出發後每幀 `update`。離開那個畫面時要 `begin(null)`。半透明的著色器由 `ResortMode.compile` 一起先編譯。
- 一趟的成績和路線用 `challenge.ts` 寫成一串字（挑戰碼，約 300–1600 字）。存檔的 `ghosts` 也是這種字串。
- 挑戰碼裡的賽道、雪場、起點、雪板和造型，寫的都是 id 的記號（`markOf`）。所以這些 id 不能改名；改寫法時把 `VERSION` 加一，而且舊的要照樣讀得出來（版本 1 沒有寫哪隻腳在前，都是雙板；版本 2 沒有每一門過得怎樣，`marks` 是空字串）。內容可能來自別人，`readChallenge` 要逐項檢查，不能相信；名字只能當文字顯示，不能插進 HTML。
- `main.ts` 會 import `challenge.ts`（要先知道去哪座雪場、是誰挑戰），所以它和 `gates.ts` 不要 import 滑行規則，不然第一次打開要下載的東西會變多。

### 連線功能

短網址、群組每週排名、雙人即時對戰、帳號和雲端進度，改之前先讀 [docs/online.md](docs/online.md)。硬性規則：Firebase 的檔案（`line.ts`、`account.ts`）只能動態 `import`；改房間或資料庫的欄位要一起改 `firebase/database.rules.json` 並跑 `npm run test:rules`；別人寫的內容一律逐項檢查；金幣用 `earn` 和 `pay`。

### 分享和朋友的流程

分享雪道、揪朋友一起滑、分享成績和賽道、朋友的挑戰，改之前先讀 [docs/share-flows.md](docs/share-flows.md)。硬性規則：連結的 id 記號不能改名，改寫法要加版本並讀得出舊的；打開分享、LINE 的按下去前面不能有 `await`；別人的內容只能當文字顯示。

### 玩家紀錄

加新的玩法、出發方式或分享，或改 `src/track.ts` 之前，先讀 [docs/analytics.md](docs/analytics.md)。硬性規則：紀錄的名稱不能改；名字、帳號和挑戰碼不能送出去；紀錄失敗時遊戲要照常玩。

### 手機和平板

改觸控、單手滑、手機排版前，先讀 [docs/touch.md](docs/touch.md)。硬性規則：螢幕按鈕和鍵盤走同一條路（`engine.press`／`lift`），不寫觸控專用的規則；滑行中要點的按鈕用 `tapped`；用手指玩時畫面上不能出現按鍵名稱；改滑行畫面要看 402×700 和 874×340。

### 座標與單位

公尺、秒。`heading` 0 朝 -z，正值往 +x 轉。
- 山路：下坡是 -z，`distance = -z`。
- 雪場：x 向東、z 向南，原點在範圍中心；`y` 是高於 `resort.base` 的高度，海拔要用 `base + y`。

### 事件

規則不直接播音效或顯示提示，而是把 `SimEvent` 推進 `sim.events`，由 `Rider.handleEvents()` 每幀取出。新增一種事件：在 `skater.ts` 的 `SimEvent` 加型別 → 規則裡 `events.push` → 在 `RoadRider` 或 `MountainRider` 的 `handle` 處理（兩邊共通的放 `handleMotion`）。

`Skater.update` 會把每幀切成最多 1/90 秒的小步呼叫 `step`，避免穿過障礙物。`Crowd` 和 `Wildlife` 則在 `FreeRide.update` 每幀只更新一次。

### Engine 與 React

`Engine`（`engine.ts`）在 React 之外，只有一個，負責主迴圈、輸入、存檔與畫面切換。React 用 `useSyncExternalStore` 訂閱 `getState()`，按鈕呼叫 `engine` 的方法，不自己保存遊戲狀態。

首頁、更衣室、「滑雪護照」、設定、搭車和下車、滑完的畫面、飯店、載入畫面的細節在 [docs/screens.md](docs/screens.md)，改那些畫面之前先讀。硬性規則：不要在更衣室加燈，飯店裡燈的數量不要變（著色器會重編）；飯店的家具寫在 `rooms.ts`，不要只加在畫面上。

- `Screen` 狀態：`menu`（首頁）、`road`（雪崩山路入口，選 1 人或 2 人）、`closet`（更衣室）、`profile`（「滑雪護照」）、`resorts`（雪場列表）、`loading`（準備雪場）、`map`（選起點）、`boards`（競速練習選雪板）、`sport`（第一次從分享的雪道進來，選雙板或單板）、`playing`、`paused`、`atlas`（滑到一半打開大地圖，遊戲停住）、`over`。
- 換場的聲音由 `set` 看到 `screen` 變了自動播（`announce` → `audio.visit`、`push`），按鈕不用自己播；進新畫面前要花時間準備的地方（`toRoad`、`openBoards` 等）先呼叫 `announce` 再準備，不然聲音會慢半拍；加新的畫面時，要有聲音就寫進 `audio.ts` 的 `PLACES`。面板用 `engine.sheet`。
- 給介面的資料是 `snapshot()` 做出的 `PlayerState`／`RideState`，約每 0.08 秒更新一次。需要每幀更新的（例如 `Minimap`）自己用 `requestAnimationFrame` 讀 `engine.whereabouts`。
- 首頁是雪場的一部分，所以 `Engine.away` 是 `true`：`goHome` 用 `ResortShelf` 準備 `engine.home` 那座，準備好由 `stageHome` 呼叫 `depart` 和 `ResortMode.wait()`，人站在起點、`FreeRide` 不前進，人和動物照常活動。`scenic` 是 `false` 時用坐纜椅的畫面蓋著、也不畫。`go` 只是 `setOff()`，不重建任何東西，所以沒有載入也不閃白。
- 進雪場的其他流程：首頁的 `openStarts`，或 `openResorts` → `chooseResort`，都是 `travel` → 還沒準備好就進 `loading` → `openMap`。競速練習是 `practise`：不經過列表，直接 `travel` 再 `openBoards`。`openMap` 和 `openBoards` 只能用在已經準備好的雪場。
- 雪場一趟的流程：`openMap` → `ride` → `depart` → `ResortMode.begin` → 過終點線由 `settle` 結算、`recordRide` 存檔 → `board` 搭纜車（`Ascent`）→ 到站後再 `depart`，同一批人和動物會留著 → `dismount` 下車。
- 選了哪座雪場存在 `save.resort`。`ResortShelf` 負責準備 `ResortMode`：先用 `fetchResort` 下載資料，再每一幀做一小段，下載不到時 `GameState.stranded` 是 `true`。看列表時先準備上次那座，最多留兩座，再舊的 `dispose()`。`MountainView` 的建構子只建空殼，山在 `grow()` 裡蓋；要加新東西就放進 `grow()`，每段只花幾毫秒，並且要能被 `view/discard.ts` 清掉。
- `quality.ts` 的 `Pace` 看每一幀花多久，太慢就降一級畫質（`Engine.applyQuality`）；在首頁就開始量。`measure()` 要在畫面跳接時呼叫，才不會把準備的時間算進去。降畫質不能動到會讓著色器重編的設定（例如關掉 `shadowMap`），所以陰影是縮小範圍。
- 著色器會依場景裡的燈數編譯。`ResortShelf` 預先編譯時會收起山路，因為小屋有燈；在場景加燈時，要確認進雪場不會又重編（`renderer.info.programs` 的數量幾乎不變）。

### 第一趟的教學

`save.taught` 是 `false` 時，首頁固定是 `LESSON` 的雪場和起點，而且清場，不改玩家的設定。`ResortMode.lesson` 只看按鍵和有沒有跳起來，不停下遊戲。滑到山腳、自己從地圖選起點，或按「跳過教學」都會設成 `true`；`RideState.beginner` 是正在上教學，纜車上顯示 `Welcome` 而不是成績單。

### 徽章、造型和金幣

改之前先讀 [docs/rewards.md](docs/rewards.md)。硬性規則：徽章和造型的 id 定了不能改；造型只改樣子，不能讓人滑得比較快；原本免費的不改成要買；不做抽獎；不做鼓勵撞人或貼著樹滑的徽章。

### 存檔

`SaveData` 存在 `localStorage` 的 `avalanche-express/v1`。玩家已經有舊存檔，所以加欄位時要改三處：型別、`DEFAULTS`、`parseSave` 的逐欄檢查，並更新 `save.test.ts`。

金幣不要直接改 `coins`，用 `earn` 和 `pay`：`purses` 記每台裝置各自賺了和花了多少，合併才不會重複算。

雪場成績以起點 id 為鍵，有人潮時加上 `+people`（`recordKey`），這個鍵不能變，不然舊紀錄會不見。以前雪場可以選競速，舊存檔裡有再加上雪板的（例如 `+people+gs`），留著但不再顯示。`traces` 是每下降 `MARK_DROP` 公尺記一次的時間，改這個常數或起點 id，舊紀錄就對不上。

`ghosts` 的鍵和 `times`、`races` 一樣，留的是最快那一趟的路線；加入影子以前的紀錄沒有路線，所以可能比最佳成績慢。

競速練習的最佳成績在 `races`，以賽道 id 加雪板為鍵（`raceKey`），`splits` 是過每一門的時間，`marks` 是每一門乾淨、打滑或漏門。每日賽道的 id 是 `daily-天數`，一個月以前的在啟動時清掉（`forget`）。移動旗門或改物理以後舊成績就不公平了，這時換一個賽道 id。

### 雪場資料

改滑道、樹林、公園、雪包、粉雪、橋、燈，或新增雪場前，先讀 [docs/resort-data.md](docs/resort-data.md)。硬性規則：`src/game/resorts/*.json` 是產生出來的大檔，不要手動改，也不要整份讀進來；要改就改 `tools/resorts/<id>.mjs` 再執行 `npm run resort -- <id>`。遊戲的程式只能用 `fetchResort`，不要 import `resorts/local.ts`。

## 測試守住的設計原則

改雪場的人和動物時，這些是刻意的設計，測試會檢查：

- 撞到人看兩個人的速度差分三級（`knock.ts` 的 `Blow`：碰到、撞倒、噴飛），兩個人都帶著衝力往前滑再爬起來，沒有人受傷。撞得愈快損失的時間一定要愈多，不能給獎勵，不然會變成故意去撞（`knock.test.ts` 會檢查）；獎勵保持距離繞過，不獎勵貼近。
- 撞到樹不翻、不閃爍，也不跳到別的方向（使用者選的）：`FreeRide.struck` 有值就是正順著樹幹滑開，慢的頓一下，很快又正面才坐進雪裡；之後 `BRUISED` 秒內碰到樹只會被推開，不會穿過去。`tree-bump.test.ts` 會檢查。撞到柱子和房子還是翻滾。
- 玩家的 `FreeRide.tumble` 和對方的 `Person.thrown` 是同一種 `Tumble`；飛掉的雪板和雪杖（`view/loose.ts`）只是畫面。滑著摔的時候會停在樹、房子和終點線前面，不會穿過去。
- 滑道上永遠留著一條過得去的路；有在看路的假人（`dodge-bot.ts` 的 `careful`）幾乎不會撞到人。
- 動物永遠撞不到，也不影響滑行成績。
- 從每個起點放開方向鍵，都會順著滑道到山腳。
- 自己按著左右滑出滑道是去探索（`FreeRide.roaming`，使用者要的）：放開不拉回滑道，照原本的方向慢慢偏向下坡，滑回滑道上才恢復；沒按或只超出一點點照舊帶回來。教學和競速的 `roams` 是 `false`。`woods` 是探索時在密林裡，轉彎、避樹和鏡頭跟樹林區一樣（`roam.test.ts`）。
- 人和動物不會在玩家眼前憑空出現。
- 之字滑道、雀躍滑道的上段、筍山天際線和挑戰滑道的林間（`zigzag.test.ts`）又窄又彎；放鬆和每塊競速的雪板，放開方向鍵都滑得完，不會衝出去。`FreeRide.hairpin` 只對窄路有作用，寬的滑道手感不變。半寬不到 7 公尺的路段不放人（`Crowd.topOf`）。

滑行、單板和競速練習的測試守住什麼，寫在 [docs/skiing.md](docs/skiing.md)。

第一趟的教學（`lesson.test.ts`）守住這些：

- 教學的起點是正對著苗場王子的中級道（使用者選的，畫面最讓人熟悉）；放著不動也會在一分鐘內滑到山腳，不會摔倒，也不會滑到高級道。
- 沒照著做就一直提醒，不會自己跳過；兩種跳法照著提示按，都在山腳前學完。
- 以前玩過的存檔不會被帶進教學。

### 文字和語言

遊戲有中文、日文、英文三種語言，已經公開。畫面上的文字都放在 `src/text/`，不要寫在元件或規則裡（`words.test.ts` 會檢查）。

#### 三種語言的設計原則

加新功能、改文字或改版面時都照這個：

- **三種語言一起做，一起上線**：不能先寫中文、之後再補，也不能讓玩家看到半翻譯的畫面。滑行、分數、對戰和存檔不管哪種語言都一樣。
- **中文是原稿**：先把中文寫短寫好，日文和英文照意思寫，不逐字翻。中文的排法不為了別的語言改。
- **字要少，每種語言都一樣**：放不下時先換短的說法（`Join the duel` → `Join duel`），還放不下才縮小字或分行，不能切掉、蓋住別的東西或超出按鈕。英文通常最長，先看英文；手機直拿時，遊戲名稱分兩行。
- **語氣像朋友**：
  - 中文是台灣的說法。
  - 日文的說明用「です・ます」，按鈕用短的動詞或名詞（`滑る`、`もう一戦`），嗆聲用朋友之間的口氣。
  - 英文用簡單的字和短句，按鈕只有第一個字大寫（`Copy invite link`），雪道和遊戲名稱每個字大寫。
- **固定的說法**：同一個東西在整個遊戲裡只有一種叫法，先找現有的文字再寫新的。

  | | 中文 | 日文 | 英文 |
  | :-- | :-- | :-- | :-- |
  | 遊戲名稱 | 雪崩快遞 | 雪崩エクスプレス | Avalanche Express |
  | 難度 | 初級、中級、高級 | 初級、中級、上級 | Easy、Medium、Hard |
  | 時速 | 公里／時 | km/h | km/h |

- **雪道名稱用當地的**：日文用現場的日文名，英文先照雪場官網的英文，官網沒有才自己照日文寫。山上的牌子大字是玩家的語言，小字是日文；兩個一樣時只寫一次。
- **每個人看自己的語言**：打開時照手機的語言，中文和日文以外都是英文，在設定選過的優先。傳出去的訊息和預覽圖是傳的人的語言，朋友打開後是朋友自己的語言；對戰的兩個人也各看各的。
- **地圖資料來源**的說明可以翻，來源的名稱和連結照原本的寫，不能拿掉。
- **做完三種語言都要看過**：照 [docs/design.md](docs/design.md) 的大小截圖，每種語言都看。日文和英文用 `LANGUAGES=1 npm run dev:web` 打開，在設定換。

#### 程式怎麼放

加文字、雪道名稱或分享頁之前，先讀 [docs/text.md](docs/text.md)。硬性規則：句子裡夾著數字或名字就寫成函式，不要在外面拼；雪道的中文名也是程式裡的代號，不能翻譯；加雪道、起點或纜車時 `places-ja.ts` 和 `places-en.ts` 都要加；清掉網址的 `#` 一律用 `putLink`。

## 慣例

- **功能細節寫進對應的 `docs/`，這份文件只放每次都要知道的事**。判斷的方法：沒在改這個功能的人，不知道這件事會不會做錯？會，才寫在這裡；不會，就寫進該功能的文件。新增一份文件，或搬動、改名程式檔時，`.claude/rules/` 裡對應的路徑也要改。
- 註解、介面文字、測試名稱、README 和 commit 訊息都用繁體中文；commit 用 `feat:` 這類前綴。
- 玩家看得到的規則、按鍵、可調常數或檔案結構有變時，同一個 commit 更新 README。
- `tsconfig` 開了 `erasableSyntaxOnly` 和 `verbatimModuleSyntax`：不能用 `enum`、建構子參數屬性（`constructor(private x)`），只當型別用的要寫 `import type` 或 `import { type X }`。
- 分享有哪些情境、每一種傳什麼文字和圖，整理在 [docs/share.md](docs/share.md)；加了分享，或改了分享的文字和圖時一起更新。
- 電腦的視窗最小是 720×480，介面在這個大小也要放得下。視窗矮的時候，`index.css` 最後面的 `@media` 會一級一級收起說明、規格這些次要的東西；面板裡加了新內容，每一級都要看過。
- 模型、貼圖、音效都由程式產生，不加外部美術或音檔；雪場縮圖和分享預覽圖也是遊戲自己拍的。
- 打包時的字型只留 `src/` 和 `index.html` 裡出現過的字（`tools/web-build.ts` 的 `slimFonts`）。畫面上的字要直接寫在程式裡，不要用 `Intl` 之類的方式拼出程式裡沒有的字。
- `main.ts` 要保持很小：它先跑起來寫上要去哪裡，並讓遊戲（`play.tsx`）和雪場資料同時下載。
- 網頁版自動更新在 `src/update.ts`：打包時 `stampVersion` 在 `index.html` 寫下時間當版本，遊戲重新抓 `index.html` 比對。能不能重新載入看 `Engine.interruptible`；加新畫面時，會打斷玩家的不要放進去。桌面版和開發時沒有版本，不會動作。
- 要用到完整網址的地方（分享預覽圖、桌面版和被放在框裡時的挑戰連結）都讀 `src/site.ts` 的 `SITE`（現在是 `powshi.com`；`MOVED` 不要改回 `false`，那是已經不再發布的 GitHub Pages）；清空也要能運作。
- 搬家在 `src/move.ts`：`MOVED` 是 `true` 時，舊網址把整份存檔寫成 `#m=`（`game/moving.ts`）帶到 `powshi.com`，後面接著原本的 `#`。它在 `main.ts` 讀存檔以前跑，只有真的從舊網址過來（看 `document.referrer`）才直接收下，其他的走 `GameState.parcel` 先問玩家。存檔在兩個網址是分開的，舊的不能刪；舊網址不再發布新版，取消發布以後就不會再有人從那裡過來。
- `.github/workflows/pages.yml` 會把網頁版公開到 `powshi.com`：master 有新的 commit 就自動執行，測試通過才發布，所以推送或合併到 master 等於公開發布，沒被要求就不要做。也可以手動觸發，但沒被要求就不要自己觸發。
- 人物、松樹（`view/pine.ts`）和霧冰樹（`view/frost.ts`）是同一種風格，使用者選的：大塊面、不規則、積著厚雪；不要改成針狀的細枝或整齊的錐體。山上有好幾萬棵樹，`trees.test.ts` 會檢查每種細緻度畫幾片。
- 主角叫小甯（英文 Taylor，稱號「快遞」），在遊戲裡是造型 `ning`，首頁和第一趟帶路的都是她；紅外套 `courier` 是玩家的預設造型。她的樣子、顏色、個性和素材都在 [docs/kuaidi/README.md](docs/kuaidi/README.md)，做圖示、宣傳圖或寫到她的文字以前先讀。她的故事還沒定，不要自己編。
- 角色平常背小背包，才看得到身體怎麼傾斜；大紙箱只有雪崩山路送貨時背（`SkierView.delivering`）。
- 畫很多個相同形狀時用 `InstancedMesh`；人和動物共用 `view/batch.ts` 的 `Batch`。
