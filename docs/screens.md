# 各個畫面的細節

從 CLAUDE.md 拆出來；改首頁、更衣室、「滑雪護照」、設定、搭車和下車、滑完的畫面、飯店、載入畫面時先讀。`Screen` 有哪些、主要流程和雪場怎麼準備在 [CLAUDE.md](../CLAUDE.md)。

## 首頁、更衣室、滑雪護照和設定

- 首頁的鏡頭平常看坡下；`mountain-rider.ts` 的 `VISTAS` 是例外的起點（苗場第 8 快速纜椅，改看苗場王子），直的和橫的畫面各有一種構圖，改了要照 `docs/design.md` 的大小看過。還沒選過起點的人站在 `LESSON` 的起點，別座雪場才用 `gentlest`。
- `road`、`closet` 和 `profile` 的背景是雪崩山路（`toRoad` 會離開雪場），拱門和鏡頭寫在 `road-rider.ts` 的 `SCENES`，`Engine.staged` 有值代表還站在那裡；入口的雪崩畫得比規則裡近（`looming`），出發後才退回去。更衣室試穿中的造型是 `GameState.fitting`，不存檔，離開就清掉；`setMode` 只在 `road` 有用，`start` 只給山路用。
- 更衣室是木屋（`view/closet.ts` 的 `ClosetView`），由 `RoadRider.pose` 建、`leaveRoom` 拆，這時 `RoadRider.room` 有值，山路、飄雪都不畫；沒有放燈，不要加（會重編著色器）。卡片的照片是 `photographFaces` 拍的一整排（`engine.faces`），只拍一次。後面站哪兩套由 `onDisplay` 決定。
- 首頁的入口是人旁邊的雪地衣架（使用者選的，`view/rack.ts` 的 `RackView`），掛著三套還沒穿的造型，下面的橫桿上掛著白色的「換造型」按鈕；它以前是木牌，和雪道的路牌分不出來，使用者看不出能按，不要改回去；使用者要的是容易找到，點人也可以。衣架只有畫面，`MountainRider` 在 `wait` 時擺好（教學那一趟沒有），鏡頭讓人往左一點；`Home.tsx` 的 `Change` 用 `engine.hangRack` 擺出或收起，並把按鈕蓋在 `engine.stall` 和 `engine.figure` 上。卡片和「開始滑」之間放不下時 `<main>` 有 `cramped`，改用下面那排的按鈕。衣服用自己的材質發亮，不要加燈。有沒有新的看 `unseen(save)`，看過的記在 `save.viewed`（每台裝置自己的）。
- 「滑雪護照」（`Profile.tsx`）的護照由 `passport.ts` 從 `save.times` 算出來，不另外存。起點的名稱寫在 `resorts/starts.ts`，才不用下載每座雪場；雪場檔的起點改了要一起改，`start-ids.test.ts` 會檢查。`rideFrom` 從那裡直接去滑一個起點；從「滑雪護照」打開的更衣室，`leaveCloset` 會回到「滑雪護照」；滑完雪崩山路打開的，會回到雪崩山路入口（`closetFrom`）。雪場列表從地圖打開時，`leaveResorts` 會回到地圖。
- 設定（`Settings.tsx`）首頁、「滑雪護照」和暫停時共用，一個選項一行，說明按 i 才出現；人潮、天色這些每趟的選擇放在首頁和地圖的 `Kit`，不要加回來。首頁的齒輪固定在右上角（`.home-gear`），和「滑雪護照」、暫停時同一個位置；還在教學或正要對戰時沒有「滑雪護照」，因為離開首頁會中斷。
- 首頁站的是小甯，不是玩家的造型（使用者定的，`MountainRider.hosted`）；朋友在等的時候（邀請、即時對戰）才站自己。她頭上的話是 `ui/Hud.tsx` 的 `Speech`，位置和哪一句看 `Engine.speech`。
- 按「開始滑」時 `MountainRider.setOff` 換回玩家，從鏡頭後面滑進來（`catchUp`），小甯交給 `Stage.host`（第二個 `GhostView`）從原地滑出去。路線是 `host.ts` 的 `leadRoute`，在首頁就先算好；怎麼等人是 `Company` 的 `GUIDE`。教學時一路帶到山腳，玩家換了雪道她會跟過去（`followAlong`），滑完的畫面也站在旁邊；平常只送 `SEND_OFF` 公尺。收起來一律走 `partWays`。跟著換雪道是重新出發一次，所以記在 `led.moved`，不再說「跟我來！」。
- 教學時畫面上只留什麼看 `RideState.teaching`（從出發到 `Lesson.over`），`SkiHud` 照它收起其他東西。第一趟（`beginner`）的徽章先留在 `Engine.won`，有 `onward` 才一次放進 `GameState.prizes`，由 `Finish` 的 `Prizes` 排成一排，金幣加在同一個數字裡。小甯的臉是 `ui/faces/ning.webp`，從大頭照縮小的。
- 首頁的開場（使用者選的）：`stageHome` 第一次準備好時呼叫 `ResortMode.enter`。`entrance.ts` 的 `rehearse` 先讓一個 `FreeRide` 照寫好的左右滑一次，會摔、會飛起來或鏡頭被樹擋住就換另一邊，都不行就不演這段。演的時候 `MountainRider.sim` 暫時換成 `Stunt` 的，鏡頭是 `film`；演完由 `cutToStart` 換回來，再從旁邊滑進起點（`slideIn`）。這時 `entering` 是 `true`，衣架和人身上的按鈕先不出現。有人挑戰、即時對戰和減少動態效果時不演；按「開始滑」就馬上結束。
- 首頁的地點只有一條（`Place`），點了是 `openResorts`，選好雪場再到地圖選起點。
- 首頁直接換板子、天色和人潮（使用者選的）：`engine.swapSport`、`nextSky`、`nextCrowd` 都是點一下換下一種，再由 `comment` 讓小甯說一句（`Engine.speech` 的 `line`）。還沒換上的板子是 `view/stand.ts` 的 `StandView`，和衣架一樣由 `hangRack` 擺出、`Change` 把按鈕蓋上去（`engine.planted`）；`cramped` 時改用右上角的圓按鈕（`.home-sport`）。教學、朋友的挑戰和對戰時都沒有。地圖那頁的「這趟設定」照樣能換。
- 黃昏時人後面多一盞橘色的路燈（`view/lanterns.ts` 的 `HomeLantern`），只有畫面，和衣架一起擺出、一起收；位置照畫面算（`LANTERN`），每種大小都要看得到燈泡，也不能蓋住按鈕。
- 直拿時 `MountainRider.moveCamera` 讓人站正中間，細長的手機會退遠一點，衣架才放得下；橫的畫面人在右邊，因為左邊有標題和按鈕。
- 直拿手機時，首頁的按鈕左右一定要對齊（使用者要的）：「開始滑」下面的按鈕一樣大、排滿一整排（`.hub`）；有群組時四顆，再多一顆「換造型」時上面三顆、下面兩顆；還沒比的挑戰和「保存進度」自己一整排。日文字長，有群組時排成兩排。加按鈕時每種情況都要看過。

## 下車、車站和選雪道

- 下車（`Alight`）是在新的一趟開始以後：`ResortMode.alight` 有值時 `FreeRide` 不前進，由 `MountainRider.follow` 照著它移動，滑到入口就直接出發，不停下來。全部自己動，不能讓人摔倒；`Ascent.timed` 只決定出發快一點（`SPRING`）。入口在看得到之前就要讓開（`makeRoom`），不然人會在眼前不見。
- 纜車兩頭的車站是 `terminal.ts` 的 `Terminal`（`lift.ends`），`Resort.string` 用 `setBack` 沿著纜繩挪到柱子不擋雪道的地方，所以 `lift.supports` 的頭尾和地圖資料不一樣；找起點、搭車處要用 `tip`。開進大房子裡的那一頭是 `null`，改從 `dock.door` 走出來。`lift.side` 是上來的車廂走哪一側，由雪道入口在哪一側決定。車廂的位置用 `onLoop`，會繞過轉輪；其他人下車的位置只從纜繩走了多遠算出來，不另外記。`alight.test.ts` 會檢查每一站。
- 起點有兩條以上的雪道時，`RideState.fork` 有值，畫面下方有牌子（`Fork`），但只是提示，**遊戲不會停下來等玩家選**。快到站時由 `ResortMode.show` 打開；坐車和下車的路上換一條是改 `Alight` 的路（`turnTo`），滑出去後幾秒內換是 `FreeRide.turnTo` 原地轉過去，離得太遠才跳接；都由 `choose` 分辨。沒選時滑哪一條由 `usual` 決定：朋友挑戰裡滑的、上次滑的，不然就是最簡單的。能選哪些、站在哪裡由 `Resort.waysFrom` 決定，每條都站在自己的入口；`fork.test.ts` 會檢查每座雪場的每個選項都滑得到。教學那一趟不選。

## 滑完一趟

- 滑完一趟（使用者選的）：停好以後 `RideState.onward` 有值，畫面是 `ui/Finish.tsx`，人由 `view/finale.ts` 的 `FinaleView` 畫（`ResortMode.finale`，站在哪裡是 `finale.ts` 的 `finaleOf`），這時自己的角色、人潮和動物先不畫，離開或收起時由 `dropFinale` 換回來。`engine.board()` 搭最近的纜車（`MountainRider.exit`），看地圖是 `openMap`（平常滑到一半不能開，這時可以）。收起來是 `engine.fold`（`RideState.folded`，下一趟自動打開）：點叉、按 `0` 或點空白處。
- 三張票一定是另外三座雪場，去哪條雪道和天色在 `tickets.ts`，`engine.useTicket` 帶過去；照片是 `npm run portraits -- tickets` 拍的，沒有字，每種語言共用。加新雪場時 `TICKETS`、`tools/tickets.mjs` 的 `STOPS` 和三種語言的 `ride.tickets` 都要加，`tickets.test.ts` 會檢查。
- 雪場的「首頁」「設定」（`ui/Edges.tsx`）和雪場名字在每個畫面都是同一個位置，不管是不是跟朋友滑（使用者定的）。直拿單手滑時畫在 `OneHand` 裡，自己不收手指，由 `Thumb.up` 回傳 `home`、`gear`，點一下才算。「設定」是 `engine.adjust`：暫停並直接打開設定（`Engine.tuning`）。競速和雪崩山路沒有這一排。
- 第一次從一個起點滑到山腳，`recordRide` 會設 `GameState.stamped`（下一趟 `depart` 清掉），滑完的那一頁寫在標題下面。

## 飯店

- 進出飯店都是 `ResortMode.visit()`：`lobby` 有值代表人在室內，這時 `FreeRide`、人和動物都停住。`screen` 仍是 `playing`，介面看 `ride.lobby`。
- 飯店裡面（`LobbyView`）是另一個 `Scene`，所以可以自己放燈。大廳、兩間房間和溫泉的大小、門、家具和能坐能躺的位置都寫在 `rooms.ts`，碰撞和畫面共用，不要只加在畫面上；`Lobby.act()` 是按 `Enter`，過門由 `ResortMode.pass` 換房間。家具之間要靠在一起，或留 0.9 公尺以上，不然人會卡住（`rooms.test.ts` 會檢查）。
- 飯店一次只顯示一個房間，燈、角色和窗外的風景共用；房間（`RoomView`）第一次走進去才建。燈的數量不要變，只改顏色和位置，才不會重編著色器。窗外的山是進門時把雪場畫在螢幕上再複製成貼圖；改成畫到 render target 會讓所有著色器重編。

## 等雪山的畫面

- 等雪山的畫面都是同一個「坐纜椅上山」（使用者選的）：網頁剛打開、首頁還沒準備好、換雪場、競速練習都是。它寫在 `index.html` 的 `#climb`，在 React 外面，由 `climb.ts` 更新、`App` 決定什麼時候出現；進度怎麼算在 `climbing.ts`，只會往前。移動只用 `transform`，準備很忙時才不會卡。背景和人是 `npm run portraits -- climb` 拍的。`MountainView.grow` 加了花時間的東西，要估它的花費（`BLOCK_COST`），進度才走得平均。
