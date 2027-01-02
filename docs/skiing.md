# 滑行、單板和競速練習

從 CLAUDE.md 拆出來；改滑行手感、雪板、空中動作、旗門賽道時先讀。放鬆和競速的大原則在 [CLAUDE.md](../CLAUDE.md)。

## 程式怎麼分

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

## 單板

- 每種玩法都能滑單板。放鬆的單板只有樣子不同，以及空中轉半圈也站得穩；速度和轉向和雙板完全一樣。
- `Skater.stance` 是現在哪隻腳在前，`null` 就是雙板；習慣的那隻存在 `save.stance`。空中轉半圈落地會換腳，`switched` 變成 `true`（倒著滑），`natural` 是習慣的那隻。重新站好用 `faceForward()`。
- 競速的單板和雙板用同一套 `glide`，不同的地方只有：後刃抓得少一點（`heel`）、平路推得慢（`SPORTS`）、鬆雪裡看 `float`，以及煞車是整塊板橫過來（`sweep`，和 `slip` 分開算，才不會影響接下來的刻滑）。**改單板時，雙板的算式要一個數字都不變。**
- `Skater.toe` 是前刃在哪一邊（1 右、-1 左、雙板 0）。畫競速的雪板方向用 `pointing`，不要自己加 `heading + slip`。
- 畫面：`view/snowboard.ts` 的 `DECKS` 是六塊板的樣子和兩隻腳站的位置。`SkierView` 看 `Pose.board`：有值是側身站（`sideways`），沒有就是雙板和走路（`forwards`）。`Rider.stand()` 做出站姿；轉身面對鏡頭要多轉的角度用 `turnBy()`。放鬆沒有選是哪一塊，畫 `Rider.deck` 那一塊；煞車時板子橫過來（`swing`）只是樣子，規則裡沒有變。
- 煞車往哪邊橫，放鬆和競速都看 `carve.ts` 的 `braceTo`：正往哪邊轉就往哪邊（前刃煞車背對山下、後刃面向山下），直直滑時用後刃；不能固定往後刃，不然往前刃那邊轉時板頭會反過來甩。`broadside` 讓放鬆的板頭最多橫過山坡；競速記在 `facing`，從甩尾接著煞車時用 `across` 少橫一點，才不會轉過頭。
- 介面：換板一律呼叫 `engine.setSport`、`setStance`、`chooseBoard`，畫面上的角色由 `Engine.equip` 換好；在首頁換的時候留著同一批人和動物（`stageHome(false)`）。每塊板的說明寫在 `src/text/zh.ts` 的 `guide`，每一項要一行放得下。要把「用什麼滑」寫成文字時用 `format.ts` 的 `gear` 和 `rig`，光寫板名看不出是單板。

## 競速練習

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

## 測試守住的設計原則

`CarveRide` 在整座雪場滑（`carve-ride`、`carve-hands`、`board-hands`、`carve-dodge`；玩家滑不到，留著是因為 `GateRide` 靠它）守住這些：

- 每個起點、每塊雪板，放開方向鍵都會到山腳，而且不撞到東西。
- 剛放開左右時不會被拉走，連續換邊才不會被干涉。
- 人潮和放鬆用同一套；知道雪板轉不急的假人（`carve-bot.ts` 的 `careful`）幾乎不會撞到人。
- 過了終點線放著不管，會停在搭車的地方。

單板（`snowboard`、`carve`、`board-rides`）守住這些：

- 放鬆的單板和雙板，同樣的按法滑到同樣的地方。
- 空中轉半圈站得穩、換腳在前；整塊板橫著落地會側滑著慢下來，不會摔。爬起來、回到滑道時重新站好。
- 六塊單板各有擅長；每一種項目的競速板都比全能板快，但差不到兩成。

競速練習的測試（`carve`、`gates`、`gate-ride`、`gate-falls`、`gate-rides`、`daily`、`daily-rides`、`board-rides`）守住這些：

- 極限前放開是乾淨的刻滑，一直按住會打滑、掉更多速度；放開就回正。
- 雪板各有擅長：短的小彎轉得急，長的高速時抓得牢、直線快。每種項目最拿手的板寫在 `gates.ts` 的 `NATURAL`，選雪板時有星星的也是它。
- 假人（`gate-bot.ts`，只能按左右、上、下）用任何一塊雪板都滑得完，新手的按法也過得了門。
- 往後兩年的每日賽道，每一天的旗門都插在滑道上、沿路沒有東西擋著；三種項目各有拿手的雪板（雙板在 `daily-rides.test.ts`，單板在 `board-rides.test.ts`）。
- 沒按跳躍就不會一直飛起來；被地形彈起來時按方向鍵不會變成特技，自己跳起來才會。
- 摔倒是「撐太久」，不是「按錯一下」：摔之前一定先晃，看到再放開都來得及；慢速、煞車、放著不按都不會摔。假人的正常滑法也不會摔，調 `forgive` 時照這個標準。
- 過終點後會自己停下來，不再聽按鍵。
