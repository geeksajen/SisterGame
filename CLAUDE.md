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
npm run resort -- naeba     # 重新產生 src/game/resorts/naeba.json（會連網，見下方）；貓魔是 nekoma，留壽都是 rusutsu，Kiroro 是 kiroro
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

### 短網址

- 傳出去的挑戰是 `#s=` 加 8 個字的代號（`short-link.ts`），挑戰碼存在 Firebase 的 `dares/代號`，由 `src/depot.ts` 存（`stow`）和拿（`unfold`）。它用 `fetch`，不用 Firebase 的程式，因為 `main.ts` 會 import 它。
- 打開分享畫面時就先存好（`ui/use-short.ts`），按下去才能馬上打開 LINE；存不進去或等太久，就用整串的 `#c=`，**不能因為資料庫有問題就傳不出去**。滑完的畫面和「揪朋友一起滑」出現時（`App` 的 `inviting`）先呼叫 `warm` 登入，打開分享才快；加新的分享入口時也要。
- 打開時 `main.ts` 先把 `#s=` 換成 `#c=`，後面都和長網址一樣；遊戲開著時收到的由 `Engine.fetchDare` 處理。找不到是 `missing`，連不上是 `unreached`，網址留著重新載入再試。
- 存進去的不能改、不能刪，也沒有期限；代號和長度的限制寫在 `short-link.ts` 和 `database.rules.json` 兩個地方，要一起改。
- 匿名登入在 `src/stranger.ts`，和對戰共用同一個人，不要另外登入。

### 分享雪道

- 連結是 `#r=` 加一小串碼（`run-link.ts`），寫的是雪場 id 和雪道 `ja` 的記號，所以雪道的 `ja` 不能隨便改名，改了舊連結會變成 `lost`；改寫法時把版本加一，舊的要照樣讀得出來。內容可能來自別人，名字只能當文字顯示。`main.ts` 會 import 它，不要讓它 import 滑行規則。
- 能分享哪些看 `Resort.shareable`（有 `ja` 的滑道和樹林區，兩種一起找用 `Resort.trails`），選起點時列出哪些看 `sharedFrom`，站在哪裡看 `Resort.entryTo`。不是從起點出發的，`FreeRide.midway` 有值，不記成績、影子和護照。`shared-runs.test.ts` 會檢查每一條放著不管都滑得到山腳或車站。
- 朋友打開不經過首頁：`GameState.invite` 是收到、雪山還在準備的邀請（`Home` 這時和下載中長得一樣，不放按鈕），準備好由 `stageHome` 呼叫 `slideIn` 直接滑出去。網址的 `#r=` 留著，重新載入才回得來，去別的地方（`depart` 沒有 `entry`、`toMenu`）才清掉。
- 還沒選過板子的人（`save.ts` 的 `isUndecided`，以前玩過的也算，每台裝置問一次，記在 `save.picked`）先選雙板或單板，是使用者要的：`slideIn` 停在 `screen` 為 `sport` 的畫面（`ui/FirstSport.tsx`），兩個人由 `MountainRider.line` 排好，按下去 `startWith` → `pick` 直接從原地滑出去，沒有跳接，沒被選到的留在原地。選的時候面板順便換成「專業」。選過的人不問，直接滑。
- 滑進來的那一段是 `glide-in.ts` 的 `GlideIn`：只把時間放慢，滑行的規則和成績不變。`GameState.arriving` 有值代表還在進來，`shown` 是畫面出現了幾樣，`App` 寫成 `<html>` 的 `data-shown`，藏哪些在 `index.css`；滑行畫面加了新東西要一起加。`hint` 是手指影子（電腦是左右鍵），**這一段不用文字教怎麼玩**，是使用者要的，不要加回說明或「出發」按鈕。
- 這時聲音還被瀏覽器擋著，第一次碰到才由 `nudge` 打開；`slideIn` 裡不要呼叫 `unlock`。
- 路邊的牌子是 `MountainView.greet`，下一趟 `begin` 就收掉。
- 路牌什麼時候出現由 `nudge.ts` 的 `ShareSign` 決定（`GameState.sign`）：每一段在這次打開遊戲提醒一次，不存檔；現在能不能提醒看 `Engine.signable`。紅點的次數存在 `save.glances`，每台裝置各自算。小地圖可以點的提醒也在 `nudge.ts`（`MapCue`、`GameState.mapCue`）：坐纜車時出現，次數存在 `save.mapHints`，打開過大地圖就算滿。直拿時路牌畫在 `OneHand` 裡，自己不收手指：點一下由 `Thumb` 回傳 `share`，從那裡開始滑要照樣能轉彎。
- 打開 LINE 要在手指放開的當下（`sendRun` 前面不能有 `await`），不然 iPhone 會擋住。
- 路牌的字是真的文字，框跟著字變長，以後才能換成別的語言，不要改成圖片或寫死寬度。

### 揪朋友一起滑

- 規則只有一個，使用者說的：「剛剛那段好玩，就揪朋友來滑」。滑到一半也能傳，**太長不好玩**，所以最長 3 分鐘。剛剛那一段由 `stretch.ts` 的 `Stretches` 記（`RideLog.stretches`）：一條雪道、一片官方樹林，或自己從雪道鑽樹林到雪道（`wild`，一定從雪道上開始）。`cut` 剪下路線，`Engine.pack` 做成連結並確認朋友站得上去。路牌（`GameState.sign`）是滑完才出現，不是剛進雪道，按下去是 `inviteAlong`，滑到一半的會停在暫停。`stretch.test.ts` 會檢查。
- 只帶到半路的，`Shade.halts` 是 `true`：朋友先滑到前面，停在最後一點揮手（`Company.waving`），不能照速度衝過頭，會進到樹裡。
- 自由滑的分享以這個為主，使用者要的是「不同時間一起探索、人拉人」：**不比快慢**，和「向朋友挑戰」分開，不要加回時間或輸贏。滑完的那一頁只放「揪朋友」，「向朋友挑戰」留在成績單。
- 寫法沿用挑戰碼，`Course.together` 是 `true`（只有這種寫版本 4，其他還是 3），所以短網址和資料庫權限都不用改。`findChallenge` 也會找到它，當成挑戰以前要先看 `isTogether`；`pending` 已經排除了。
- 滑到山腳傳的是剛滑完的那一趟：`recordRide` 留在 `Engine.tour`，下一次 `depart` 就清掉；整趟太長留不下來時，留最後那一段。
- 打開的流程和分享雪道共用：`joinFriend` → `GameState.invite`（`mate` 有值）→ `slideIn`。站在哪裡由 `company.ts` 的 `entryOf` 從路線開頭算。`Engine.company` 記住是哪一個 `Entry`，用同一個 `Entry` 再出發（從頭滑）才還是一起滑；`GameState.mate` 是朋友的名字。
- `Company` 決定朋友滑多快、讓到哪邊，不影響玩家；`GhostView.join` 把他畫成實心的人（`SkierView.solid`）。正前方會被玩家自己的背影擋住，所以一定偏在旁邊。這一趟固定清場，朋友才不會從別人身上穿過去。`company.test.ts` 會檢查。

### 分享練習的成績和賽道

- 滑完的畫面是 `ui/Practice.tsx`：時間寫在天上，細節和建議收在 i，不要加回白色面板。標題由 `report.ts` 的 `feat` 決定。
- 成績圖：`GateRider` 每過一門留一個樣子（`snaps`），打開分享時 `engine.photographRun` 用最好看的那一門拍照（`strike` 擺姿勢和鏡頭，`relax` 換回來），`runCard` 再寫字。照片在打開面板時就拍好，按「傳成績圖」時前面不能有 `await`（`sendPicture`）。鏡頭來回跳很遠，前後都要 `ResortMode.leap()`。
- 滑完最主要的分享是「向朋友挑戰」，傳的是剛滑完那一趟（`engine.thisRun`，有影子）；路線太長沒有留下來時才用下面的 `#g=`。
- 連結是 `#g=` 加一小串碼（`course-link.ts`），寫的是賽道 id 的記號或日期、成績和名字，沒有影子。規矩和分享雪道一樣：改寫法版本加一、舊的要讀得出來、內容不能相信、不要 import 滑行規則。改了 `EDITION`，舊的每日賽道連結會說已經不在了。
- 朋友打開時和 `#duel` 一樣不經過首頁：`receive` → `toFriend` → `toCourse`，直接站上起點，也不把 `taught` 設成 `true`。`GameState.goal` 有值就是要超過的成績；網址留到離開（`toMenu`）或按「換賽道」（`pickCourse`）才清掉，重新載入還在同一條。

### 朋友的挑戰

- `GameState.challenge` 是收到、還沒贏過的挑戰（也存在 `save.challenge`）；`rival` 是這一趟正在和誰比，離開就清掉；`sharing` 有值代表分享視窗開著，這時遊戲停住，引擎不收按鍵。
- 收到：網址的 `#s=`、`#c=`（`openLink`）或在首頁等畫面貼上（`onPaste`）→ `receive` → 首頁顯示 `Invitation` → `accept`。讀不出來時 `GameState.trouble` 說明原因。
- 首頁按「先不要」是 `shelve`：`save.shelved` 變成 `true`，挑戰收成首頁的小按鈕（`engine.shelved`），`unshelve` 再打開；`decline` 才是刪掉。首頁要顯示挑戰時看 `invitation`，不要直接看 `challenge`。
- 競速的挑戰（`#c=` 裡是賽道）和 `#g=` 一樣不經過首頁：`receive` → `toMenu` → `toRival` → `toCourse`，直接站上起點，不改玩家的雪板，也不把 `taught` 設成 `true`；網址留到離開（`toMenu`）、按「不比了」或去開房間才由 `forgetRival` 清掉。
- 使用者要的是「和即時對戰的感覺一樣，只是不同時間」：朋友站在起點旁邊（`GhostView.wait`，位置是 `GateRider.beside`，出發後慢慢靠回錄好的路線、變成半透明），比賽中用同一套嗆聲（`GameState.banter`），比完上同一種頒獎台（`RivalResultPanel`）。改即時對戰的這些畫面時，兩邊要一起看。
- `save.tries` 是對 `save.challenge` 比過幾趟，換一個挑戰就歸零；`GameState.tries` 是剛滑完的是第幾次，以前就贏過是 `null`。每滑完一趟都由 `settleDuel` 算。
- 「我的紀錄」（`ui/Records.tsx`）挑以前滑過的傳給朋友：清單由 `records.ts` 的 `keptRaces` 從 `save.ghosts` 算，不另外存，一條賽道只列最快的一趟。入口在選雪板、「滑雪護照」和等朋友的房間，沒有紀錄就不出現。按一下就要傳出去，所以一選好就先存短網址，`send` 前面不能有 `await`；朋友進了房間，清單自己收起來。再大改競速手感時，`RETUNED` 和「舊手感」的判斷要重看。
- 對戰等不到人、自己又還沒有紀錄時，按「先滑一趟」是 `goAhead`：關掉房間直接出發，`GameState.leaving` 讓滑完最主要的按鈕變成傳給朋友。
- 自由滑的挑戰，`stageHome` 就先站在同一個起點，條件由 `termsOf` 照對方的，不改玩家的設定；從首頁按 `accept` 才開始。
- 沒玩過的人從對戰連結來，`learnFirst` 把房間記在 `GameState.promised`，網址留著 `#d=`；學完按 `keepPromise`，或回到首頁，就再去敲同一間房。
- 分段比較：競速練習用對方的 `splits`；自由滑用 `traceOf` 從對方的路線算。
- 文字和連結都由 `ui/invite.ts` 產生，它不用 React。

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

### 手機和平板

- `GameState.touch` 代表正在用手指玩：手機、平板一打開就是，其他裝置碰到螢幕時打開，按鍵盤就關掉。`App` 把它寫成 `<html>` 的 `touch` 類別。滑行畫面的排法看 `.touch`，選單的排法只看視窗大小（電腦的小視窗也會用到）。
- 螢幕按鈕和鍵盤走同一條路：`engine.press`／`lift` → `Engine.act` → `Rider.held`。規則不知道是哪一種，所以成績和影子可以一起比，不要另外寫觸控專用的規則。
- `Engine.grip` 是現在的操作方式：`keys`、`pads`（按鈕）、`thumb`（直拿的單手滑，`save.oneHand` 可以關掉）；`thumb` 時 `<html>` 另有 `thumb` 類別。說明文字要三種都寫。
- 單手滑的手勢由 `touch.ts` 的 `Thumb` 決定，畫面是 `Touch.tsx` 的 `OneHand`。拇指繞著手掌的一角轉，左右滑時指尖會跟著上下跑，所以斜著滑只算轉彎，比 45 度陡才算加速或煞車（`ignoreSwing`）；在飯店走路不套用。圓圈只在教學時出現（`guide`），之後要靠手感，不要加回來；平常只留加速能量，這次打開遊戲還沒碰過螢幕才提醒一次。要點的按鈕放在最下面，那時這些都先收起來。
- 單手滑的暫停鍵在拇指旁邊（`save.hand` 決定左下或右下，右邊時 `<html>` 有 `righty`）。它只是畫在 `OneHand` 裡，自己不收手指：點一下由 `Thumb.up` 回傳 `pause` 才暫停，從那裡開始滑要照樣能轉彎。下面放東西時用 `--beside-left`／`--beside-right` 讓開它。`OneHand` 不在時（坐纜車、選雪道）才放真的 `PauseButton`。
- 暫停畫面（`PausePanel`，樣式是 `.resting`）每種裝置共用，沒有面板，**按鈕要少**，是使用者要的：雪堆上只有「繼續滑」「從頭滑」「換起點」，不常用的放進「設定」，不要加回來。「回到滑道」只在 `Engine.strayed` 時出現，這時不提分享。按鈕操作時，競速和雪崩山路的「首頁」不能放左上角，暫停鍵在那裡，連點兩下會誤按；雪場的暫停鍵在「首頁」旁邊，所以不會。按「繼續滑」或「從頭滑」就直接滑，不要再停下來等拇指或多一個提示。
- 直拿單手滑、選「專業」時，雪場和競速都有儀表（`ui/Dial.tsx`，每一幀直接改，不經過 React）：小地圖移到暫停鍵的對面；雪場的海拔在弧線左上、時間在右上（都很小，使用者定的），大小和間距是使用者看過才定的。雪場選「簡單」也有儀表，只留時速和加速（`plain`）。小地圖這時也自己不收手指，由 `Thumb` 回傳 `map`。分享的路牌和選雪道的牌子出現時儀表先藏起來。
- 按鈕：手指在哪個按鈕上由 `touch.ts` 的 `Fingers` 決定，`Touch.tsx` 只負責量位置和畫。按鈕亮不亮看 `engine.holding`，不看手指，因為暫停、上車時按著的都不算了。
- 滑行中要點的按鈕用 `taps.ts` 的 `tapped`，不要用 `onClick`：另一隻手指按著時，手機不會送出 `click`。整片拿來拖曳的地方加 `ref={still}`，不然 iPhone 長按會跳出放大鏡。
- 用手指玩時，畫面上不能出現 `Enter`、`R` 這類按鍵名稱，要做的事都要有按鈕；沒有按鈕的提示對手機的人沒有用。
- 選起點的畫面，直拿手機時（`ResortMap.tsx` 的 `SLIM`，寬度和 `index.css` 的一樣）只有清單會捲，其他選項收在 `Kit`（`Kit.tsx`，首頁點那行設定也是打開它）。加新的選項時，`Kit`、`summary` 和寬畫面的面板都要加。難度篩選只決定列出哪些起點，選好的起點一定要在清單裡。
- 選起點的地圖只有用手指玩時（`engine.touch`）會靠近：`engine.aimMap` 讓鏡頭飛到選好的起點，路線由 `Resort.routesFrom` 算（`routes.test.ts` 檢查每個起點都接到終點線）、`ResortMap` 畫；`CROWDED` 決定編號多近就縮成小點。電腦一直看整座山，沒有這些。被面板、瀏海和資料來源蓋住的地方用 `coverMap` 說，鏡頭才會讓開。
- 滑到一半的大地圖（`Atlas`）不管哪種裝置，一打開就靠近看這一趟：`engine.aimPath` 對準滑過的路和 `Resort.wayDown`（從現在的位置滑到山腳），`whole` 才看整座山。要畫什麼都在 `chart` 裡決定。面板只留雪道名稱、到山腳幾公尺和「繼續滑」，不要把海拔、顏色說明加回去。地圖上的 `svg` 不能用 `padding` 讓開瀏海，線會和山對不上。
- 四個邊用 `index.css` 的 `--safe-*` 讓開瀏海，高度用 `dvh`。改滑行畫面時，402×700（直拿）和 874×340（橫拿）都要看過。
- 做好的是雪場；競速練習、飯店和雪崩山路 1 人只排到不會互相擋住。2 人比賽不在手機上提供。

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

### 帳號和雲端的進度

- `progress.ts` 決定兩份進度怎麼合（`merge`、`exchange`），`keeper.ts` 是登入、存檔、登出、刪除的流程，只認得 `Vault` 這個介面；`src/account.ts` 用 Firebase 做出 `Vault`，動態 `import`，不要讓別的檔案靜態 import 它。介面是 `ui/Account.tsx`。
- 合併要能重複做、先合哪邊都一樣。存檔加了欄位時，要決定它是跟著帳號（放進 `KEPT` 或 `LOOK`，並在 `merge` 寫怎麼合）還是每台自己的設定（放進 `cleared`）。
- 雲端是一串 JSON，存在 `saves/帳號代號`。看不懂的欄位和造型要原封不動留著，舊版的遊戲才不會弄丟新版存的東西。
- 帳號和對戰是兩個分開的 Firebase 連線：對戰一直是匿名的，朋友才看不到帳號。帳號的連線存完就斷，免費方案的 100 人同時連線留給對戰。
- 登入視窗要在點擊的當下打開（`Vault.signIn` 前面不能有 `await`），不然手機會擋住。
- 從 LINE 打開瀏覽器時，進度寫在網址的 `#p=`（`parcel.ts`）：`Engine.packed` 先準備好網址，`openLink` 讀出來放進 `GameState.parcel`，玩家在首頁按「帶過來」才用 `merge` 合進去，因為連結可能是別人給的。影子和帳號不帶。存檔加了要跟著帳號的欄位時，`CARRIED` 也要加。
- `claim` 時 `owner` 不同就不帶原本的進度，同一台手機換人登入才不會混在一起。
- 登入的人可以改自己的進度，所以金幣不能當真的錢；要收費的東西得由 server 記。

雪場成績以起點 id 為鍵，有人潮時加上 `+people`（`recordKey`），這個鍵不能變，不然舊紀錄會不見。以前雪場可以選競速，舊存檔裡有再加上雪板的（例如 `+people+gs`），留著但不再顯示。`traces` 是每下降 `MARK_DROP` 公尺記一次的時間，改這個常數或起點 id，舊紀錄就對不上。

`ghosts` 的鍵和 `times`、`races` 一樣，留的是最快那一趟的路線；加入影子以前的紀錄沒有路線，所以可能比最佳成績慢。

競速練習的最佳成績在 `races`，以賽道 id 加雪板為鍵（`raceKey`），`splits` 是過每一門的時間，`marks` 是每一門乾淨、打滑或漏門。每日賽道的 id 是 `daily-天數`，一個月以前的在啟動時清掉（`forget`）。移動旗門或改物理以後舊成績就不公平了，這時換一個賽道 id。

### 雪場資料

`src/game/resorts/*.json` 是產生出來的單行大檔（400–1500 KB），不要手動改，也不要整份讀進來。要改滑道名稱、寬度、聯絡道或範圍，改 `tools/resorts/<id>.mjs` 再執行 `npm run resort -- <id>`。纜車的 `key` 決定起點 id，玩家的紀錄、影子和挑戰碼都靠它，定了就不能改；重新產生時少了原本的起點，工具會停下來，不會寫檔。改 `tools/build-resort.mjs` 之後每座都要重新產生，並確認不想動的沒有改變。下載的原始圖資壓縮後存在 `tools/resorts/source/<id>/`，要一起 commit，重新產生時才不會抓到改過的地圖；真的要更新圖資才加 `-- <id> --refresh`，並改設定檔的 `osmDate`（OpenStreetMap 的時間點）或 `overture`（Overture Maps 的版本；內容同樣來自 OpenStreetMap，連不上 Overpass 時用，舊版本約兩個月後下架）。`tools/*.mjs` 不在 lint 和型別檢查的範圍內。

打包網頁版時，`tools/web-build.ts` 的 `tightResorts` 把高度換成壓縮後比較小的寫法（`resorts/tight.ts`），`Resort` 兩種都讀得懂；雪場檔和工具維持原本的寫法，`web/data/` 給人下載的也是原檔。

`trace` 是照空拍圖重描的一段路線（國土地理院 `seamlessphoto`），可以在每個點指定半寬。滑道不一定整條一樣寬：讀寬度用 `resort.widthAt(run, along)` 或 `Nearby.width`，不要直接用 `run.width`（旗門例外，它要固定的寬度）。連不上 OpenStreetMap 時用 `-- <id> --keep-map`：滑道、纜車、建築沿用現在的雪場檔，只套用 `trace`、`width`、`slopes`、`stages`，重描附近以外的地形一律不變；已經重描過又沒改的滑道不會再動。

`slopes` 是整片壓過的大雪坡（苗場飯店前、男子和女子大迴轉、大斜面中段、筍平、挑戰滑道下段、筍平聯絡道下段、第 4 快速南側下段、火打）：`outline` 是照空拍圖描的邊界，`trees` 是中間留著的樹叢，`lone` 是單獨的樹（產生時會自動離纜繩 6.5 公尺以上；`treeAt` 直接回傳，不看 `clearance`，要認出來用 `isLone`）。它只決定哪裡是壓過的雪、哪裡不長樹，地形不另外整平；路線、旗門和放開方向鍵時跟著誰，還是看滑道。人潮也跟著滑道的長度走，但會散開到兩側的雪坡：能用多寬由 `Resort.shoulders` 量，`Person.open` 是 `false` 的只待在滑道裡，選左右位置時用 `Crowd.free` 避開沿路的樹和柱子。放開方向鍵時 `Resort.skirt` 會繞過單獨的樹，不在滑道上時也繞過樹叢、柱子和房子；在大雪坡加東西要讓 `findBulky` 找得到。`Resort.clearance` 把大雪坡算進去，`offRun` 只看滑道（纜車柱子、站房、名牌和動物用它，才會留在雪坡上）。`FreeRide.run` 在大雪坡上可能是 `null`。`links` 也可以寫 `trace`，描出整條聯絡道；加上 `ja` 就算官網有的雪道，會計入雪道數（Kiroro 的中央 C）。太平的雪坡（火打）光看地形會停在中間，用 `flow` 描幾條線，附近沒有滑道時 `Resort.leadIn` 會順著最近的一條滑。一長排的樹要切成幾小塊寫進 `trees`，不然 `skirt` 會當成一個大圓繞。空拍圖上樹的影子朝北，描邊界時不要把影子當成樹。`slope.test.ts` 和 `meadow.test.ts` 會檢查。

`stages` 是官方地圖分段上色的雪道（貓魔的祖奈 1、黑谷 2、山頂 3、深雪貓 2），寫從幾公尺開始是什麼難度。`run.level` 還是官網雪道表的整條難度，人潮、起點、分享和推薦纜車看它；地圖的線、路邊桿子、滑行中的名牌和成績單看 `Resort.levelAt`，要分段畫就用 `stagesOf`。改雪道的 `ja` 時把舊的寫進 `was`，舊的分享連結才認得。`--keep-map` 會套用名稱和難度，也會把設定檔新描的聯絡道接在最後面。聯絡道的 `bench` 是沿著山腰挖平的窄路（黑谷 2 繞道），別的滑道附近不動；髮夾彎要描得夠急，放開方向鍵才會先慢下來（`detour.test.ts`）。

`groves` 是樹林區（貓魔的霧冰樹林 A 到 E，A 一定排第一；Kiroro 官方地圖上的 1 到 5）：形狀和滑道一樣是有寬度的路線（`Grove extends Run`），但放在 `resort.groves`，不在 `resort.runs`，所以沒有整地、沒有人潮，`near`、`clearance` 也不管它；要用 `resort.groveAt`。樹的疏密在 `treeAt` 裡決定，規則和畫面自然一致。`FreeRide.grove` 有值代表人在裡面，放開方向鍵順著彎彎的小路滑（`Resort.laneAt`，兩側 `GROVE_LANE` 不長樹）。這裡的樹又瘦又高（`Tree.tall`），算高度要乘上它；**設計是鑽兩棵樹中間的縫，不要獎勵貼著樹**：太靠近容易撞、不靠近沒感覺，使用者試過不好玩。所以碰到樹枝只慢一點，正面撞上樹幹才頓一下（`FreeRide.thread`）。鏡頭由 `MountainRider.peek` 找看得到人的位置，樹變密或變大時要重看。`find` 是裡面的小發現，不一定有（只有 A 有）。`grove.test.ts` 和 `grove-rides.test.ts`（B 到 E）、`grove-kiroro-*.test.ts`（檢查的內容寫在 `grove-check.ts`，新的樹林加一行就好）會檢查每塊雪板都滑得出來、順著滑道的人不會被帶進去。測試裡反應慢 0.25 秒的假人平均一趟撞不到一次。這裡和外圍 `FROST_REACH` 公尺內的樹是霧冰樹（`Tree.frosted`，形狀在 `view/frost.ts`，近中遠三種細緻度），頭尾混著松樹。雪沒有壓過：`Resort.driftAt` 是起伏（`drift.ts`），和雪包一樣 `heightAt` 包含、`slopeHeight` 不包含，所以不影響速度和舊紀錄；畫面另外用細格子畫（`MountainView.addDrift`），底下的地形往下沉，兩邊要一起改。鬆雪很花時間，所以載入時不做：`MountainView.fill` 從最近的開始，滑行時每一幀只做幾毫秒，鏡頭跳過去才一次補齊近的（`DRIFT_NOW`）。之後加又多又細、只有近處才看得到的東西，也照這樣做，不要放進 `grow()`。`relief`（目前只有 B，`relief.ts`）是真的高低差：`Resort` 建立時加進高度格子，`slopeHeight` 也包含，所以坡度、速度、身體和鏡頭都跟著變；靠近滑道的格子不加，滑道和舊紀錄才不會變。速度的變化由 `FreeRide.surge` 決定，`relief.test.ts` 會檢查。`Resort.wildAt` 是有多像沒壓過的 0..1，起伏、深溝和薄霧（`Rider.mist` 交給 `Atmosphere.mist`）都照它慢慢變，壓過的滑道上一定是 0，不要做成突然切換。連續穿過幾道縫由 `weave.ts` 的 `Weave` 數，是 `gap` 事件，不給加速也不影響成績。貼著樹滑過是 `tree` 事件，落雪和風聲都只是畫面。選起點時可以直接挑一片樹林：`GameState.wood` 是它的 `ja`（不存檔，`chooseWood`），從哪一站的哪條雪道過去由 `Resort.wayInto` 算，出發時是有 `into` 的 `Entry`（`midway` 是 `false`，照常記成績；從哪一站直直滑都不會經過的，例如閃光樹林 4，直接站在入口前面的雪道上，`midway` 是 `true`），`FreeRide.bound` 有值時放開左右會自己轉進去；沒有挑的人還是不能被帶進樹林。`grove-bound.test.ts` 會檢查每片樹林、每塊雪板。地圖上的樹林由介面畫，選起點、大地圖和小地圖共用 `ui/wood-map.ts`（外框、標記放哪裡）和 `ui/Woods.tsx`，要長得一樣；標記讓開編號，放不下就先收起來。加新的雪場樹林時，名字最後一個字就是標記上的代號。加新的小發現時，也要寫進 `resorts/finds.ts`（護照用，id 定了不能改），找到過的存在 `save.finds`。

`parks` 是擺了跳台、箱子、鐵桿、波浪、小雪牆和彎道雪牆的雪道路段（貓魔的達托、魔鬼貓 3、巴托 1、深雪貓 1、祖奈 2 下段）：形狀在 `park.ts`，每個道具是 `[種類, 滑道上的長度, 中線右邊幾公尺]`，`flat` 那一側留 `LANE_WIDE` 公尺平的。彎道雪牆（`bankL`、`bankR`）左右輪流，放開方向鍵時 `line` 會換過去，其他道具只對準同一排。擺道具時避開別條雪道穿過去的地方，最後一個要在終點線前面（終點線常在雪道結束前幾十公尺）。`Resort.slopeHeight` 和 `heightAt` 都包含道具，不含道具的高度是 `bareHeight`；速度大多照沒有道具的坡度算（`CLIMB`），上坡才不會一直變慢。`FreeRide.playing` 代表人選了有道具的那一邊，這時放開方向鍵由 `line` 對準道具，不然一定留在平的那條、不碰道具。`FreeRide.grind` 有值代表在箱子或鐵桿上。直接滑過去就要好玩，不按任何鍵也不能摔。競速（`CarveRide`）的 `playground` 是 `false`，建立時把 `Resort.parkOpen` 關掉，借這條雪道的每日賽道才和以前一樣。PARK 不放人。苗場的雪地公園是自己一條雪道（`links` 描的，`ja` 是「苗場スノーパーク」），不算進官網的雪道數；名字用 `parkTitle`，才不會寫成「公園 PARK」。選起點時和樹林共用 `GameState.wood`，用 `Resort.special` 找，出發時設 `FreeRide.toPark`。畫面在 `view/park.ts`，地圖上的標記在 `ui/park-map.ts`、`ui/Parks.tsx`，三種地圖要長得一樣。`park.test.ts`（達托）和 `parks.test.ts`（每一條）會檢查。

`moguls` 是鋪雪包的路段（苗場的世界盃饅頭道，Kiroro 的朝里 2-B、2-C）：`moguls.ts` 沿著一條直線排雪包，`Resort.heightAt` 包含雪包，`slopeHeight` 不包含。算坡度、速度和起跳都用不含雪包的（`gradeAlong`、`slopeAt`、`fallLine`），貼著雪面的樣子用 `tiltAt`。`FreeRide.rhythm` 有值代表人在雪包上，怎麼滑由 `rhythm.ts` 決定。畫面上雪包另外用細格子畫（`MountainView.addMoguls`），底下的地形往下沉，兩邊要一起改。鋪了雪包的滑道不放人。`moguls.test.ts` 會檢查：放開方向鍵不會彈起來、跟上節奏最快、直直衝不會摔。

`powder` 是沒壓過的鬆雪路段（留壽都的天堂峽谷）：`Resort.powderAt` 的 `depth` 是雪多鬆，`flat` 那一側留一條壓平的（`PACKED`），滑道和高度都不變，只影響速度和抓地。`FreeRide.powder` 有值代表在這段路上；壓平的那條上放開方向鍵由 `lane` 留在上面。人陷進雪裡、深溝（`PowderTrail`）和雪霧（`SnowSpray.mist`）都只是畫面。陷多深、怎麼浮沉和雪霧寫在 `view/deep-snow.ts`，玩家和一起滑的朋友（`GhostView.join`）共用，要一起看。好幾條靠在一起時看最近的那條，滑出去到了別條壓過的雪道上就是實的。苗場的 6 條和旗門同一條雪道，所以 `GateRide` 的 `ungroomed` 是 `false`，建立時把 `Resort.powderOpen` 關掉，賽道照樣是壓過的。壓平的那條要和以前一樣快，舊紀錄才比得下去；粉雪板要最快。鋪了鬆雪的滑道不放人；太平的路段不要鋪，會慢到快停住。`powder-check.ts` 寫了每一段要檢查什麼，由 `powder*.test.ts` 分開跑。Kiroro 的粉雪滑道中間有單獨的樹（`slopes` 的 `lone`），要離壓平的那條夠遠。

`bridges` 是小橋（Kiroro 的長峰 1）：`over` 從上面過，`under` 從底下的隧道鑽過去，同一個地方有上下兩層雪面，形狀在 `bridge.ts`。問高度的都一樣呼叫 `heightAt`，拿到哪一層看 `Resort.below`；它跟著正在滑的人（`FreeRide.below`，只有從隧道口滑進去才是 `true`），所以別人、動物、影子要自己用 `Resort.level` 指定是哪一層。`groundAt` 是沒有橋的原本的山。放開方向鍵一定走橋上，靠右才進隧道；牆和網子只會讓人順著滑，不會摔。飄雪和鏡頭在隧道裡另外處理（`MountainRider.duck`）。畫面在 `view/bridge.ts`。`bridge.test.ts` 會檢查。

`lights` 是晚上開燈的雪道（Kiroro 的中央 A、中央 B、家庭滑道，苗場的第 2、3、5 雪道和第 4 雪道南北側）：燈桿的位置由 `Resort.lampsOn` 算，也會擋人，都在滑道外面；在大雪坡上只立在比較窄的那一側（暗太久才換邊），把寬的那側留給散開來滑的人，也要離單獨的樹和柱子 `LAMP_ROOM` 公尺。`view/lamps.ts` 不加真的燈（會讓著色器重編），雪面上的光是疊上去的一層亮色，強弱跟著 `atmosphere.lamps`。纜椅的 `seats` 和 `hood` 寫在設定檔的 `lifts`，樣子在 `models.ts` 的 `chairGeometry`、`chairHoodGeometry`；`cafe` 是山腰的木屋餐廳（`view/cafe.ts`），佔地由 `resort.ts` 的 `footprint` 決定，只有外觀。`kiroro-extras.test.ts` 會檢查。

雪場檔是動態 `import`，去那座時才下載，所以遊戲裡只能用 `fetchResort`（非同步）。測試和假人用 `resorts/local.ts` 的 `loadResort`，不用等；遊戲的程式不要 import 它，不然每座都會被包進去。

苗場王子每一棟的位置、高度和窗戶寫在 `view/prince.ts` 的 `WINGS`，只有畫面；碰撞還是看雪場檔的建築外圍，所以每一棟都不能超出外圍（`prince.test.ts` 會檢查）。

新增雪場：加 `tools/resorts/<id>.mjs`（當起點的纜車都要寫 `key`），產生 JSON 後把起點 id 登記在 `start-ids.test.ts`、起點名稱寫進 `resorts/starts.ts`，並在 `src/game/resorts/index.ts` 的 `ResortId`、`DATA`、`RESORTS` 各加一筆，再執行 `npm run portraits -- <id>` 拍縮圖。存檔檢查、雪場列表和 `resorts.test.ts` 的通用檢查都會自動涵蓋。常見的缺口是有車站照滑道到不了，用設定檔的 `links` 補聯絡道，並實際滑滑看：太平或轉太急的聯絡道，地圖上連得起來也滑不到。

一座雪場可以有好幾條終點線（`finishes`），所以算落差和剩餘距離要用 `toFinish(x, z, run)`，不能取直線最近的。可以走進去的飯店（設定檔的 `hotel`）每座最多一間，沒有就是 `null`。雙向纜椅（設定檔的 `both`）兩端各有一個搭車處，往下的那條 `lift.reverse` 指向原本的纜椅。設定檔的 `share` 是到站後從旁邊那條纜車的起點出發，`apart` 是離旁邊的起點很近還是自己一個，`pass` 是搭車處在半路上，離終點線再近也不會把人停下來（Kiroro 的家庭纜椅）。

轉乘（設定檔的 `transfers`，留壽都的東山 1 號纜車、Kiroro 的 Gateway 纜車）是兩頭都在山腳的纜車，到站沒有雪道可滑，所以接著坐另一條：第一條的 `Dock.then` 指向第二條，`start` 是最後到的地方。`Ascent.dock` 在換車時會變，要看還有多遠用 `Ascent.left`。超過 `VAST` 塊的大雪場，`MountainView` 遠處的樹只畫一半。

地圖資料來源的標示（`About.tsx` 的 `Credits`、`About` 與 README）是授權要求，不能拿掉；首頁、選起點和選雪板的畫面都要顯示。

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
