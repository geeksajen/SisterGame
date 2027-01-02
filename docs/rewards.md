# 徽章、造型和金幣

從 CLAUDE.md 拆出來；改徽章、造型、試穿、金幣時先讀。金幣怎麼存在 [CLAUDE.md](../CLAUDE.md) 的「存檔」。

## 徽章

- 有哪些、怎樣算拿到都在 `medals.ts` 的 `MEDALS`，只看存檔：能從 `times`、`races`、`finds` 算的就不另外記；算不出來的才記在 `save.deeds`（留最好的數字，合併時取大的）。
- 所有存檔都經過 `Engine.saveWith`，在那裡檢查有沒有新拿到的，所以加徽章不用到處呼叫；滑行中做到的事用 `achieve` 記，山路、雪場、競速三個地方都要看過。
- 徽章的金幣有自己的一格 `purses.medals`，每次從 `save.medals` 重算，兩台裝置合併才不會給兩次。不要用 `earn`。
- 加一枚：`MEDALS`、`ui/medal-art.ts` 的圖案、三種語言的 `medals.names` 和 `hows`、`Engine.goFor` 去哪裡拿、README 的表。id 存在存檔裡，定了不能改；玩家已經做得到的會由 `backfill` 安靜補發。
- 不做鼓勵撞人或貼著樹滑的徽章。

## 造型和金幣

- 造型只改樣子，不能讓人滑得比較快；原本免費的東西不要改成要買。不做抽獎。
- 整套的造型（`Outfit.set`）形狀寫在 `view/costumes.ts`（`COSTUMES`），第一次穿到才由 `SkierView.dressUp` 做，用原本的顏色欄位（會亮的用 `glow`），晚上發亮、影子半透明和拆掉時才會一起處理。單板、坐著、泡湯、背大紙箱時都要看過。要收起臉、頭髮或圍巾寫在 `hides`。身材不一樣的（小甯）寫在 `Costume.build`，數字是 `view/skier.ts` 的 `CHILD`；姿勢裡用到長度的地方都讀 `SkierView.build`，不要寫死。滑過留下的狐火、碎冰、星星是 `Outfit.sparks`，畫在 `SnowSpray.sparks`，玩家由 `Body.stoke`、朋友由 `GhostView` 放。
- 頒獎台的試穿（`tryHere`、`keepHere`）是在台上原地換，不去更衣室，因為離開會中斷對戰的房間；`PodiumView.dress` 讓人從雪裡站起來轉一圈。試穿中是 `GameState.fitting`，離開 `over` 就清掉。
- 造型的 id 寫在存檔和挑戰碼裡，定了不能改。加一套要寫三種語言的名字；新上架的加 `fresh`，下次上新時把舊的拿掉。
- 雪場和競速賺多少在 `wages.ts`，由 `recordRide` 和 `advanceGates` 用 `earn` 入帳；成績裡的 `coins` 只是給畫面看的。
