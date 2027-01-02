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

- **規則**（`terrain`、`course`、`skater`、`sim`、`race`、`resort`、`moguls`、`powder`、`rhythm`、`weave`、`drift`、`relief`、`park`、`bridge`、`freeride`、`crowd`、`knock`、`wildlife`、`ascent`、`alight`、`terminal`、`lobby`、`rooms`、`ride-log`、`bits`、`ghost`、`live`、`challenge`、`records`、`run-link`、`short-link`、`glide-in`、`stretch`、`company`、`course-link`、`nudge`、`duel`、`league`、`league-link`、`banter`、`report`、`podium`、`finale`、`tickets`、`carve`、`carve-ride`、`aerial`、`flow`、`turns`、`gates`、`gate-ride`、`lesson`、`touch`、`quality`、`save`、`passport`、`medals`、`progress`、`parcel`、`moving`、`keeper`、`outfits`、`wages`）不能 import `three` 或碰 DOM，測試直接在 Node 裡跑。`save.ts` 的 `localStorage` 只在 `loadSave`／`writeSave` 用到，測試的是 `parseSave`。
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

程式怎麼分：

- `body.ts` 的 `Body` 是三個 `Rider` 共用的樣子：身體慢一拍、落地下沉、愈快鏡頭愈低愈近、雪粒、鬆雪浮沉，以及腳下是什麼聲音（`underfoot`）。只有畫面，不影響規則。放鬆和競速差在 `BODY` 的 `easy`、`race`；雪崩山路比較快，多快才算快另外寫在 `ROAD`。新的樣子加在這裡，不要寫進某一個 `Rider`。
- 換邊的節奏和落地的好壞在 `flow.ts` 的 `Flow`、`judge`，由 `Skater.stream`、`settle` 呼叫，每種玩法共用，三套數值是 `EASY`、`ROAD`、`RACE`。漂亮的換邊和落地是同一串 `streak`；放著不按的人速度要和以前一樣，原地一直跳不能愈來愈快（`flow.test.ts`）。換了地方或摔倒時呼叫 `unsettle()`。
- 連續次數分五級（`tier`，使用者定的 2、3、5、7、10，愈多愈誇張）。圖案是 `ui/Streak.tsx`，每一幀直接改；升級的聲音、雪尾和煞停的雪牆在 `Body.stoke`。圖案放在卡片下面一層，不能蓋住人和按鈕。
- 轉彎的輕重（剛按下去淺，按愈久愈深）、空中動作和斜著落地都在 `Skater`。`weighted` 是 `false` 的地方（雪包、樹林、過了終點線、競速）照原本的轉法。
- 空中動作（使用者選的手感）在 `aerial.ts`：手指滑多遠就轉幾度然後停住，按鈕和鍵盤一次 45 度，什麼角度都落得了地（`Skater.slant` 側滑著慢下來，`straighten` 把方向帶過去）。每種玩法都用 `Skater.flair` 這一套；競速只有自己跳起來（`leapt`）才有值，被地形彈起來時方向鍵是先擺刃。山路和旗門都是往下滑的，所以斜著落地最多偏 `SIDEWAYS`，不會轉到往回滑。手指的位置由 `Touch` 經過 `engine.slide` 放進 `Input.slide`。`air.test.ts`、`sim.test.ts` 和 `gate-ride.test.ts` 會檢查。
- `carve.ts` 是競速的物理（`glide`、`soar`）和九塊雪板 `BOARDS`：雙板三塊、單板六塊，`sportOf(id)` 知道是哪一種。
- `CarveRide extends FreeRide` 是競速的底：起跳、落地、碰撞和地形沿用雪場的，把 `stepRiding` 換成 `carve.ts`。它可以在整座雪場滑，但現在只有測試這樣用，玩家玩到的是 `GateRide`。
- `GateRide extends CarveRide` 再加上倒數、過門、漏門和打滑太久摔倒（`wobble` 到 1，`CrashKind` 是 `slip`；其他玩法的 `wobble` 一直是 0）；它的 `homing` 只在快滑出滑道時幫忙。
- `CarveLook` 是立刃、傾斜、雪痕和雪屑。
- 雪板 `save.board` 決定滑雙板還是單板，每種玩法都看它；哪一塊只有競速有差別。`save.spare` 是另一種運動上次用的板，換板一律用 `takeBoard`，兩個才不會變成同一種運動。
- 介面要讀刻滑的狀態用 `engine.carver`（沒有在競速時是 `null`）。

### 單板

- 每種玩法都能滑單板。放鬆的單板只有樣子不同，以及空中轉半圈也站得穩；速度和轉向和雙板完全一樣。
- `Skater.stance` 是現在哪隻腳在前，`null` 就是雙板；習慣的那隻存在 `save.stance`。空中轉半圈落地會換腳，`switched` 變成 `true`（倒著滑），`natural` 是習慣的那隻。重新站好用 `faceForward()`。
- 競速的單板和雙板用同一套 `glide`，不同的地方只有：後刃抓得少一點（`heel`）、平路推得慢（`SPORTS`）、鬆雪裡看 `float`，以及煞車是整塊板橫過來（`sweep`，和 `slip` 分開算，才不會影響接下來的刻滑）。**改單板時，雙板的算式要一個數字都不變。**
- `Skater.toe` 是前刃在哪一邊（1 右、-1 左、雙板 0）。畫競速的雪板方向用 `pointing`，不要自己加 `heading + slip`。
- 畫面：`view/snowboard.ts` 的 `DECKS` 是六塊板的樣子和兩隻腳站的位置。`SkierView` 看 `Pose.board`：有值是側身站（`sideways`），沒有就是雙板和走路（`forwards`）。`Rider.stand()` 做出站姿；轉身面對鏡頭要多轉的角度用 `turnBy()`。放鬆沒有選是哪一塊，畫 `Rider.deck` 那一塊；煞車時板子橫過來（`swing`）只是樣子，規則裡沒有變。
- 介面：換板一律呼叫 `engine.setSport`、`setStance`、`chooseBoard`，畫面上的角色由 `Engine.equip` 換好；在首頁換的時候留著同一批人和動物（`stageHome(false)`）。每塊板的說明寫在 `src/text/zh.ts` 的 `guide`，每一項要一行放得下。要把「用什麼滑」寫成文字時用 `format.ts` 的 `gear` 和 `rig`，光寫板名看不出是單板。

### 競速練習

競速練習借用雪場的山：

- `gates.ts` 的 `EVENTS` 是固定的賽道，`layTrack` 算出旗門位置，規則和畫面共用。每一門離中線多遠看 `Gate.offset`，不要用 `event.offset`（有 `seed` 的賽道每一門都不同）。
- 每日賽道是 `daily.ts` 的 `dailyEvent(day)`，只靠日期算出來，不能用到雪場資料；`findEvent` 連每日賽道一起找。`day` 是從 2000 年算起的天數，由 `Engine.today` 用玩家當地的日期取得，規則裡不要自己呼叫 `new Date()`。改 `VENUES` 或 `RULES` 會讓同一天變成不同的賽道，要把 `EDITION` 加一（挑戰碼裡有寫）。
- `Engine.event` 是現在選的賽道；選雪板時換賽道是 `chooseCourse`，可能要換到另一座雪場。
- `GateMode` 是流程，`GateRider extends Rider` 是玩家畫面，`view/gates.ts` 是旗門和拱門。`GateMode` 透過 `ResortMode.lend()` 清場、`shoot()` 畫山；`Engine.gates` 有值代表正在競速練習，這時 `Engine.away` 也是 `true`，離開時會 `dispose()`。
- 選雪板的畫面（`Boards.tsx`，樣式是 `index.css` 的 `.pit`；雪崩山路入口 `Road.tsx` 和更衣室 `Closet.tsx`、「滑雪護照」`Profile.tsx` 用同一套，共用的元件在 `ui/pit.tsx`、`ui/use-pit.ts`）沒有大面板，雪山和角色是主角，**字要少**：說明一律收在 i 裡（`CourseCard`、`BoardCard`），不要加回畫面上。`usePit` 量好按鈕和雪板架佔掉的地方，用 `engine.framePit` 交給 `GateRider` 或 `RoadRider`，由 `view/pit.ts` 的 `fitPit` 移動和放大鏡頭，讓拱門貼著上緣、人站在剩下的地方；上面不要留白。直拿、橫拿、720×480 和對戰房間都要看過。
- 雪板架的單板用 `deckArt` 照角色腳下那塊畫；賽道小地圖是 `course-line.ts`，沒去過的雪場沒有資料，先用 `sketch` 畫成直的。
- 首頁的按鈕是「即時對戰」，進去後主要的按鈕是「找朋友對戰」（`openDuel`），「練習」（`launch`）是旁邊的小按鈕；`engine.duels` 是 `false` 時沒有對戰，才變回「競速練習」和「出發」。連不上或房間關了時，`Boards` 的 `stuck` 會換成重試和「練習」，不會沒有按鈕。
- 還沒滑完過競速的人，`practise` 會讓 `GameState.brief` 是 `true`：`Boards` 只留怎麼玩、推薦的雪板、「找朋友對戰」和「練習」，其他選項按「更多」（`showChoices`）才出現；加新選項時放在 `brief` 以外。
- 流程：`openBoards`（站在起點選雪板）→ `launch`（倒數 3 秒；滑到一半或滑完再呼叫就是重來，只數 1.5 秒）→ 過終點線由 `settle` 結算 → 停下來歡呼後才進 `over`。
- 漏門只加時間（`MISS_PENALTY`），所以要罰得比認真過門花的時間多，不然直直滑到底反而划算；`gate-ride.test.ts` 會檢查。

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

- `Screen` 狀態：`menu`（首頁）、`road`（雪崩山路入口，選 1 人或 2 人）、`closet`（更衣室）、`profile`（「滑雪護照」）、`resorts`（雪場列表）、`loading`（準備雪場）、`map`（選起點）、`boards`（競速練習選雪板）、`sport`（第一次從分享的雪道進來，選雙板或單板）、`playing`、`paused`、`atlas`（滑到一半打開大地圖，遊戲停住）、`over`。
- 換場的聲音由 `set` 看到 `screen` 變了自動播（`announce` → `audio.visit`、`push`），按鈕不用自己播；進新畫面前要花時間準備的地方（`toRoad`、`openBoards` 等）先呼叫 `announce` 再準備，不然聲音會慢半拍；加新的畫面時，要有聲音就寫進 `audio.ts` 的 `PLACES`。面板用 `engine.sheet`。
- 給介面的資料是 `snapshot()` 做出的 `PlayerState`／`RideState`，約每 0.08 秒更新一次。需要每幀更新的（例如 `Minimap`）自己用 `requestAnimationFrame` 讀 `engine.whereabouts`。
- 首頁是雪場的一部分，所以 `Engine.away` 是 `true`：`goHome` 用 `ResortShelf` 準備 `engine.home` 那座，準備好由 `stageHome` 呼叫 `depart` 和 `ResortMode.wait()`，人站在起點、`FreeRide` 不前進，人和動物照常活動。`scenic` 是 `false` 時用坐纜椅的畫面蓋著、也不畫。`go` 只是 `setOff()`，不重建任何東西，所以沒有載入也不閃白。
- 首頁的鏡頭平常看坡下；`mountain-rider.ts` 的 `VISTAS` 是例外的起點（苗場第 8 快速纜椅，改看苗場王子），直的和橫的畫面各有一種構圖，改了要照 `docs/design.md` 的大小看過。還沒選過起點的人站在 `LESSON` 的起點，別座雪場才用 `gentlest`。
- `road`、`closet` 和 `profile` 的背景是雪崩山路（`toRoad` 會離開雪場），拱門和鏡頭寫在 `road-rider.ts` 的 `SCENES`，`Engine.staged` 有值代表還站在那裡；入口的雪崩畫得比規則裡近（`looming`），出發後才退回去。更衣室試穿中的造型是 `GameState.fitting`，不存檔，離開就清掉；`setMode` 只在 `road` 有用，`start` 只給山路用。
- 更衣室是木屋（`view/closet.ts` 的 `ClosetView`），由 `RoadRider.pose` 建、`leaveRoom` 拆，這時 `RoadRider.room` 有值，山路、飄雪都不畫；沒有放燈，不要加（會重編著色器）。卡片的照片是 `photographFaces` 拍的一整排（`engine.faces`），只拍一次。後面站哪兩套由 `onDisplay` 決定。
- 首頁的入口是人旁邊的雪地衣架（使用者選的，`view/rack.ts` 的 `RackView`），掛著三套還沒穿的造型，下面的橫桿上掛著白色的「換造型」按鈕；它以前是木牌，和雪道的路牌分不出來，使用者看不出能按，不要改回去；使用者要的是容易找到，點人也可以。衣架只有畫面，`MountainRider` 在 `wait` 時擺好（教學那一趟沒有），鏡頭讓人往左一點；`Home.tsx` 的 `Change` 用 `engine.hangRack` 擺出或收起，並把按鈕蓋在 `engine.stall` 和 `engine.figure` 上。卡片和「開始滑」之間放不下時 `<main>` 有 `cramped`，改用下面那排的按鈕。衣服用自己的材質發亮，不要加燈。有沒有新的看 `unseen(save)`，看過的記在 `save.viewed`（每台裝置自己的）。
- 「滑雪護照」（`Profile.tsx`）的護照由 `passport.ts` 從 `save.times` 算出來，不另外存。起點的名稱寫在 `resorts/starts.ts`，才不用下載每座雪場；雪場檔的起點改了要一起改，`start-ids.test.ts` 會檢查。`rideFrom` 從那裡直接去滑一個起點；從「滑雪護照」打開的更衣室，`leaveCloset` 會回到「滑雪護照」；滑完雪崩山路打開的，會回到雪崩山路入口（`closetFrom`）。雪場列表從地圖打開時，`leaveResorts` 會回到地圖。
- 設定（`Settings.tsx`）首頁、「滑雪護照」和暫停時共用，一個選項一行，說明按 i 才出現；人潮、天色這些每趟的選擇放在 `Kit`，不要加回來。首頁的齒輪固定在右上角（`.home-gear`），和「滑雪護照」、暫停時同一個位置；還在教學或正要對戰時沒有「滑雪護照」，因為離開首頁會中斷。
- 直拿手機時，首頁的按鈕左右一定要對齊（使用者要的）：玩法一排，「滑雪護照」自己一整排（`.hub`）；多了「保存進度」就兩顆一樣寬，還沒比的挑戰自己一整排。加按鈕時每種情況都要看過。
- 進雪場的其他流程：首頁的 `openStarts`，或 `openResorts` → `chooseResort`，都是 `travel` → 還沒準備好就進 `loading` → `openMap`。競速練習是 `practise`：不經過列表，直接 `travel` 再 `openBoards`。`openMap` 和 `openBoards` 只能用在已經準備好的雪場。
- 雪場一趟的流程：`openMap` → `ride` → `depart` → `ResortMode.begin` → 過終點線由 `settle` 結算、`recordRide` 存檔 → `board` 搭纜車（`Ascent`）→ 到站後再 `depart`，同一批人和動物會留著 → `dismount` 下車。
- 下車（`Alight`）是在新的一趟開始以後：`ResortMode.alight` 有值時 `FreeRide` 不前進，由 `MountainRider.follow` 照著它移動，滑到入口就直接出發，不停下來。全部自己動，不能讓人摔倒；`Ascent.timed` 只決定出發快一點（`SPRING`）。入口在看得到之前就要讓開（`makeRoom`），不然人會在眼前不見。
- 纜車兩頭的車站是 `terminal.ts` 的 `Terminal`（`lift.ends`），`Resort.string` 用 `setBack` 沿著纜繩挪到柱子不擋雪道的地方，所以 `lift.supports` 的頭尾和地圖資料不一樣；找起點、搭車處要用 `tip`。開進大房子裡的那一頭是 `null`，改從 `dock.door` 走出來。`lift.side` 是上來的車廂走哪一側，由雪道入口在哪一側決定。車廂的位置用 `onLoop`，會繞過轉輪；其他人下車的位置只從纜繩走了多遠算出來，不另外記。`alight.test.ts` 會檢查每一站。
- 起點有兩條以上的雪道時，`RideState.fork` 有值，畫面下方有牌子（`Fork`），但只是提示，**遊戲不會停下來等玩家選**。快到站時由 `ResortMode.show` 打開；坐車和下車的路上換一條是改 `Alight` 的路（`turnTo`），滑出去後幾秒內換是 `FreeRide.turnTo` 原地轉過去，離得太遠才跳接；都由 `choose` 分辨。沒選時滑哪一條由 `usual` 決定：朋友挑戰裡滑的、上次滑的，不然就是最簡單的。能選哪些、站在哪裡由 `Resort.waysFrom` 決定，每條都站在自己的入口；`fork.test.ts` 會檢查每座雪場的每個選項都滑得到。教學那一趟不選。
- 滑完一趟（使用者選的）：停好以後 `RideState.onward` 有值，畫面是 `ui/Finish.tsx`，人由 `view/finale.ts` 的 `FinaleView` 畫（`ResortMode.finale`，站在哪裡是 `finale.ts` 的 `finaleOf`），這時自己的角色、人潮和動物先不畫，離開或收起時由 `dropFinale` 換回來。`engine.board()` 搭最近的纜車（`MountainRider.exit`），看地圖是 `openMap`（平常滑到一半不能開，這時可以）。收起來是 `engine.fold`（`RideState.folded`，下一趟自動打開）：點叉、按 `0` 或點空白處。
- 三張票一定是另外三座雪場，去哪條雪道和天色在 `tickets.ts`，`engine.useTicket` 帶過去；照片是 `npm run portraits -- tickets` 拍的，沒有字，每種語言共用。加新雪場時 `TICKETS`、`tools/tickets.mjs` 的 `STOPS` 和三種語言的 `ride.tickets` 都要加，`tickets.test.ts` 會檢查。
- 雪場的「首頁」「設定」（`ui/Edges.tsx`）和雪場名字在每個畫面都是同一個位置，不管是不是跟朋友滑（使用者定的）。直拿單手滑時畫在 `OneHand` 裡，自己不收手指，由 `Thumb.up` 回傳 `home`、`gear`，點一下才算。「設定」是 `engine.adjust`：暫停並直接打開設定（`Engine.tuning`）。競速和雪崩山路沒有這一排。
- 第一次從一個起點滑到山腳，`recordRide` 會設 `GameState.stamped`（下一趟 `depart` 清掉），滑完的那一頁寫在標題下面。
- 進出飯店都是 `ResortMode.visit()`：`lobby` 有值代表人在室內，這時 `FreeRide`、人和動物都停住。`screen` 仍是 `playing`，介面看 `ride.lobby`。
- 飯店裡面（`LobbyView`）是另一個 `Scene`，所以可以自己放燈。大廳、兩間房間和溫泉的大小、門、家具和能坐能躺的位置都寫在 `rooms.ts`，碰撞和畫面共用，不要只加在畫面上；`Lobby.act()` 是按 `Enter`，過門由 `ResortMode.pass` 換房間。家具之間要靠在一起，或留 0.9 公尺以上，不然人會卡住（`rooms.test.ts` 會檢查）。
- 飯店一次只顯示一個房間，燈、角色和窗外的風景共用；房間（`RoomView`）第一次走進去才建。燈的數量不要變，只改顏色和位置，才不會重編著色器。窗外的山是進門時把雪場畫在螢幕上再複製成貼圖；改成畫到 render target 會讓所有著色器重編。
- 等雪山的畫面都是同一個「坐纜椅上山」（使用者選的）：網頁剛打開、首頁還沒準備好、換雪場、競速練習都是。它寫在 `index.html` 的 `#climb`，在 React 外面，由 `climb.ts` 更新、`App` 決定什麼時候出現；進度怎麼算在 `climbing.ts`，只會往前。移動只用 `transform`，準備很忙時才不會卡。背景和人是 `npm run portraits -- climb` 拍的。`MountainView.grow` 加了花時間的東西，要估它的花費（`BLOCK_COST`），進度才走得平均。
- 選了哪座雪場存在 `save.resort`。`ResortShelf` 負責準備 `ResortMode`：先用 `fetchResort` 下載資料，再每一幀做一小段，下載不到時 `GameState.stranded` 是 `true`。看列表時先準備上次那座，最多留兩座，再舊的 `dispose()`。`MountainView` 的建構子只建空殼，山在 `grow()` 裡蓋；要加新東西就放進 `grow()`，每段只花幾毫秒，並且要能被 `view/discard.ts` 清掉。
- `quality.ts` 的 `Pace` 看每一幀花多久，太慢就降一級畫質（`Engine.applyQuality`）；在首頁就開始量。`measure()` 要在畫面跳接時呼叫，才不會把準備的時間算進去。降畫質不能動到會讓著色器重編的設定（例如關掉 `shadowMap`），所以陰影是縮小範圍。
- 著色器會依場景裡的燈數編譯。`ResortShelf` 預先編譯時會收起山路，因為小屋有燈；在場景加燈時，要確認進雪場不會又重編（`renderer.info.programs` 的數量幾乎不變）。

### 第一趟的教學

`save.taught` 是 `false` 時，首頁固定是 `LESSON` 的雪場和起點，而且清場，不改玩家的設定。`ResortMode.lesson` 只看按鍵和有沒有跳起來，不停下遊戲。滑到山腳、自己從地圖選起點，或按「跳過教學」都會設成 `true`；`RideState.beginner` 是正在上教學，纜車上顯示 `Welcome` 而不是成績單。

### 徽章

- 有哪些、怎樣算拿到都在 `medals.ts` 的 `MEDALS`，只看存檔：能從 `times`、`races`、`finds` 算的就不另外記；算不出來的才記在 `save.deeds`（留最好的數字，合併時取大的）。
- 所有存檔都經過 `Engine.saveWith`，在那裡檢查有沒有新拿到的，所以加徽章不用到處呼叫；滑行中做到的事用 `achieve` 記，山路、雪場、競速三個地方都要看過。
- 徽章的金幣有自己的一格 `purses.medals`，每次從 `save.medals` 重算，兩台裝置合併才不會給兩次。不要用 `earn`。
- 加一枚：`MEDALS`、`ui/medal-art.ts` 的圖案、三種語言的 `medals.names` 和 `hows`、`Engine.goFor` 去哪裡拿、README 的表。id 存在存檔裡，定了不能改；玩家已經做得到的會由 `backfill` 安靜補發。
- 不做鼓勵撞人或貼著樹滑的徽章。

### 造型和金幣

- 造型只改樣子，不能讓人滑得比較快；原本免費的東西不要改成要買。不做抽獎。
- 整套的造型（`Outfit.set`）形狀寫在 `view/costumes.ts`（`COSTUMES`），第一次穿到才由 `SkierView.dressUp` 做，用原本的顏色欄位（會亮的用 `glow`），晚上發亮、影子半透明和拆掉時才會一起處理。單板、坐著、泡湯、背大紙箱時都要看過。要收起臉、頭髮或圍巾寫在 `hides`。滑過留下的狐火、碎冰、星星是 `Outfit.sparks`，畫在 `SnowSpray.sparks`，玩家由 `Body.stoke`、朋友由 `GhostView` 放。
- 頒獎台的試穿（`tryHere`、`keepHere`）是在台上原地換，不去更衣室，因為離開會中斷對戰的房間；`PodiumView.dress` 讓人從雪裡站起來轉一圈。試穿中是 `GameState.fitting`，離開 `over` 就清掉。
- 造型的 id 寫在存檔和挑戰碼裡，定了不能改。加一套要寫三種語言的名字；新上架的加 `fresh`，下次上新時把舊的拿掉。
- 雪場和競速賺多少在 `wages.ts`，由 `recordRide` 和 `advanceGates` 用 `earn` 入帳；成績裡的 `coins` 只是給畫面看的。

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

`CarveRide` 在整座雪場滑（`carve-ride`、`carve-hands`、`board-hands`、`carve-dodge`；玩家滑不到，留著是因為 `GateRide` 靠它）守住這些：

- 每個起點、每塊雪板，放開方向鍵都會到山腳，而且不撞到東西。
- 剛放開左右時不會被拉走，連續換邊才不會被干涉。
- 人潮和放鬆用同一套；知道雪板轉不急的假人（`carve-bot.ts` 的 `careful`）幾乎不會撞到人。
- 過了終點線放著不管，會停在搭車的地方。

單板（`snowboard`、`carve`、`board-rides`）守住這些：

- 放鬆的單板和雙板，同樣的按法滑到同樣的地方。
- 空中轉半圈站得穩、換腳在前；整塊板橫著落地會側滑著慢下來，不會摔。爬起來、回到滑道時重新站好。
- 六塊單板各有擅長；每一種項目的競速板都比全能板快，但差不到兩成。

第一趟的教學（`lesson.test.ts`）守住這些：

- 教學的起點是正對著苗場王子的中級道（使用者選的，畫面最讓人熟悉）；放著不動也會在一分鐘內滑到山腳，不會摔倒，也不會滑到高級道。
- 沒照著做就一直提醒，不會自己跳過；兩種跳法照著提示按，都在山腳前學完。
- 以前玩過的存檔不會被帶進教學。

競速練習的測試（`carve`、`gates`、`gate-ride`、`gate-falls`、`gate-rides`、`daily`、`daily-rides`、`board-rides`）守住這些：

- 極限前放開是乾淨的刻滑，一直按住會打滑、掉更多速度；放開就回正。
- 雪板各有擅長：短的小彎轉得急，長的高速時抓得牢、直線快。每種項目最拿手的板寫在 `gates.ts` 的 `NATURAL`，選雪板時有星星的也是它。
- 假人（`gate-bot.ts`，只能按左右、上、下）用任何一塊雪板都滑得完，新手的按法也過得了門。
- 往後兩年的每日賽道，每一天的旗門都插在滑道上、沿路沒有東西擋著；三種項目各有拿手的雪板（雙板在 `daily-rides.test.ts`，單板在 `board-rides.test.ts`）。
- 沒按跳躍就不會一直飛起來；被地形彈起來時按方向鍵不會變成特技，自己跳起來才會。
- 摔倒是「撐太久」，不是「按錯一下」：摔之前一定先晃，看到再放開都來得及；慢速、煞車、放著不按都不會摔。假人的正常滑法也不會摔，調 `forgive` 時照這個標準。
- 過終點後會自己停下來，不再聽按鍵。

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


- `zh.ts` 是全部的中文，用 `say.home.go` 這樣拿；其他語言照著 `Words` 的形狀寫，少一句型別檢查就不會過。加新功能時每種語言一起寫。
- 夾著數字或名字的寫成函式，一整句放在一起，不要在外面拼：每種語言的語序不同。句子裡有按鍵、粗體或連結時用 `ui/Rich.tsx`，玩家取的名字從 `with` 放進去，才不會被當成記號。
- 文字先下載好才跑 `play.tsx`，所以它用到的檔案可以在最外層用 `say`。`main.ts` 用到的檔案（`gates`、`daily`、`carve`、`outfits`、`resorts` 等）比較早跑，只能寫在函式或 getter 裡；更早要用的放 `opening.ts`，要保持很小。
- 雪道的中文名也是找雪道的代號（`VENUES`、`EVENTS` 的 `run`，讀進來後是 `Run.key`），不能翻譯；顯示的 `name` 在 `Resort` 裡用 `placeName` 換成玩家的語言。加新的雪道、起點或纜車時，`places-ja.ts` 和 `places-en.ts` 都要加，`words.test.ts` 會檢查。
- 語言寫在 `<html>` 的 `lang`：`tools/language.js` 在網頁一打開時選好（選過的優先，不然看瀏覽器的語言），`language.ts` 只讀它。換語言要重新載入，所以滑到一半不能換。
- 打包或開發時加 `LANGUAGES=1` 才能換語言，沒加就固定是中文、設定裡也沒有選項。公開的網頁版有加（`pages.yml`），桌面版沒有。
- 日文和英文各有一個網址 `ja/`、`en/`，聊天軟體才讀得到那種語言的標題和預覽圖：`scenePages` 打包時照 `index.html` 各做一頁，文字在 `tools/pages.json`，所以改 `index.html` 的標題和說明時三種都要改。傳給朋友的連結是自己的語言的那一頁（`pageIn`），朋友打開看到的是自己手機的語言；直接打開 `ja/` 才是日文。`language.test.ts` 會檢查。
- 六種分享（`page.ts` 的 `PAGES`）各有一頁，例如 `dare/`、`ja/dare/`，小圖、標題和說明才能不同：分享的按鈕用 `address('dare')` 拿網址，文字和圖上的字在 `tools/pages.json` 的 `scenes`，圖由 `tools/share-scenes.mjs` 拍。名字已經傳出去了，不能改；這幾頁不能寫 `og:url`，不然 Facebook 會拿掉 `#` 後面的東西。換掉或清掉網址後面的 `#` 一律用 `putLink`，離開時才會回到首頁的網址。
- 日文版和英文版都用 Noto Sans JP（路牌上有日文），`slimFonts` 分開抽字，每種語言只下載自己的。
- 只有日文或英文要調的版面，寫在 `index.css` 最後面「日文和英文」那一段，用 `:lang`。
- `banter`、`grumbles` 每種語言的句數要一樣，對戰的兩支手機才會說同一句。

## 慣例

- 註解、介面文字、測試名稱、README 和 commit 訊息都用繁體中文；commit 用 `feat:` 這類前綴。
- 玩家看得到的規則、按鍵、可調常數或檔案結構有變時，同一個 commit 更新 README。
- `tsconfig` 開了 `erasableSyntaxOnly` 和 `verbatimModuleSyntax`：不能用 `enum`、建構子參數屬性（`constructor(private x)`），只當型別用的要寫 `import type` 或 `import { type X }`。
- 分享有哪些情境、每一種傳什麼文字和圖，整理在 [docs/share.md](docs/share.md)；加了分享，或改了分享的文字和圖時一起更新。
- 電腦的視窗最小是 720×480，介面在這個大小也要放得下。視窗矮的時候，`index.css` 最後面的 `@media` 會一級一級收起說明、規格這些次要的東西；面板裡加了新內容，每一級都要看過。
- 模型、貼圖、音效都由程式產生，不加外部美術或音檔；雪場縮圖和分享預覽圖也是遊戲自己拍的。
- 打包時的字型只留 `src/` 和 `index.html` 裡出現過的字（`tools/web-build.ts` 的 `slimFonts`）。畫面上的字要直接寫在程式裡，不要用 `Intl` 之類的方式拼出程式裡沒有的字。
- `main.ts` 要保持很小：它先跑起來寫上要去哪裡，並讓遊戲（`play.tsx`）和雪場資料同時下載。
- 網頁版自動更新在 `src/update.ts`：打包時 `stampVersion` 在 `index.html` 寫下時間當版本，遊戲重新抓 `index.html` 比對。能不能重新載入看 `Engine.interruptible`；加新畫面時，會打斷玩家的不要放進去。桌面版和開發時沒有版本，不會動作。
- 要用到完整網址的地方（分享預覽圖、桌面版和被放在框裡時的挑戰連結）都讀 `src/site.ts` 的 `SITE`（現在是 `powshi.com`；`MOVED` 改回 `false` 就是 GitHub Pages）；清空也要能運作。
- 搬家在 `src/move.ts`：`MOVED` 是 `true` 時，舊網址把整份存檔寫成 `#m=`（`game/moving.ts`）帶到 `powshi.com`，後面接著原本的 `#`。它在 `main.ts` 讀存檔以前跑，只有真的從舊網址過來（看 `document.referrer`）才直接收下，其他的走 `GameState.parcel` 先問玩家。存檔在兩個網址是分開的，舊的不能刪；舊網址要一直放著，以前的連結才打得開。
- `.github/workflows/pages.yml` 會把網頁版公開到 `powshi.com` 和 GitHub Pages：master 有新的 commit 就自動執行，測試通過才發布，所以推送或合併到 master 等於公開發布，沒被要求就不要做。也可以手動觸發，但沒被要求就不要自己觸發。
- 人物、松樹（`view/pine.ts`）和霧冰樹（`view/frost.ts`）是同一種風格，使用者選的：大塊面、不規則、積著厚雪；不要改成針狀的細枝或整齊的錐體。山上有好幾萬棵樹，`trees.test.ts` 會檢查每種細緻度畫幾片。
- 主角叫「快遞」，她的樣子、顏色、個性和素材都在 [docs/kuaidi/README.md](docs/kuaidi/README.md)，做圖示、宣傳圖或寫到她的文字以前先讀。她的故事還沒定，不要自己編。
- 角色平常背小背包，才看得到身體怎麼傾斜；大紙箱只有雪崩山路送貨時背（`SkierView.delivering`）。
- 畫很多個相同形狀時用 `InstancedMesh`；人和動物共用 `view/batch.ts` 的 `Batch`。
