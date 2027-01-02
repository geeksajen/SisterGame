# 分享和朋友的流程

從 CLAUDE.md 拆出來；改分享雪道、揪朋友一起滑、分享成績和賽道、朋友的挑戰時先讀。各情境傳什麼文字和圖見 [share.md](share.md)。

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
