# 雪場資料

從 CLAUDE.md 拆出來；改雪場資料、滑道、樹林、公園、雪包、粉雪、橋、燈，或新增雪場時先讀。

`src/game/resorts/*.json` 是產生出來的單行大檔（400–1500 KB），不要手動改，也不要整份讀進來。要改滑道名稱、寬度、聯絡道或範圍，改 `tools/resorts/<id>.mjs` 再執行 `npm run resort -- <id>`。纜車的 `key` 決定起點 id，玩家的紀錄、影子和挑戰碼都靠它，定了就不能改；重新產生時少了原本的起點，工具會停下來，不會寫檔。改 `tools/build-resort.mjs` 之後每座都要重新產生，並確認不想動的沒有改變。下載的原始圖資壓縮後存在 `tools/resorts/source/<id>/`，要一起 commit，重新產生時才不會抓到改過的地圖；真的要更新圖資才加 `-- <id> --refresh`，並改設定檔的 `osmDate`（OpenStreetMap 的時間點）或 `overture`（Overture Maps 的版本；內容同樣來自 OpenStreetMap，連不上 Overpass 時用，舊版本約兩個月後下架）。`tools/*.mjs` 不在 lint 和型別檢查的範圍內。

打包網頁版時，`tools/web-build.ts` 的 `tightResorts` 把高度換成壓縮後比較小的寫法（`resorts/tight.ts`），`Resort` 兩種都讀得懂；雪場檔和工具維持原本的寫法，`web/data/` 給人下載的也是原檔。

`trace` 是照空拍圖重描的一段路線（國土地理院 `seamlessphoto`），可以在每個點指定半寬。滑道不一定整條一樣寬：讀寬度用 `resort.widthAt(run, along)` 或 `Nearby.width`，不要直接用 `run.width`（旗門例外，它要固定的寬度）。連不上 OpenStreetMap 時用 `-- <id> --keep-map`：滑道、纜車、建築沿用現在的雪場檔，只套用 `trace`、`width`、`slopes`、`stages`，重描附近以外的地形一律不變；已經重描過又沒改的滑道不會再動。

`slopes` 是整片壓過的大雪坡（苗場飯店前、男子和女子大迴轉、大斜面中段、筍平、挑戰滑道下段、筍平聯絡道下段、第 4 快速南側下段、火打）：`outline` 是照空拍圖描的邊界，`trees` 是中間留著的樹叢，`lone` 是單獨的樹（產生時會自動離纜繩 6.5 公尺以上；`treeAt` 直接回傳，不看 `clearance`，要認出來用 `isLone`）。它只決定哪裡是壓過的雪、哪裡不長樹，地形不另外整平；路線、旗門和放開方向鍵時跟著誰，還是看滑道。人潮也跟著滑道的長度走，但會散開到兩側的雪坡：能用多寬由 `Resort.shoulders` 量，`Person.open` 是 `false` 的只待在滑道裡，選左右位置時用 `Crowd.free` 避開沿路的樹和柱子。放開方向鍵時 `Resort.skirt` 會繞過單獨的樹，不在滑道上時也繞過樹叢、柱子和房子；在大雪坡加東西要讓 `findBulky` 找得到。`Resort.clearance` 把大雪坡算進去，`offRun` 只看滑道（纜車柱子、站房、名牌和動物用它，才會留在雪坡上）。`FreeRide.run` 在大雪坡上可能是 `null`。`links` 也可以寫 `trace`，描出整條聯絡道；加上 `ja` 就算官網有的雪道，會計入雪道數（Kiroro 的中央 C）。太平的雪坡（火打）光看地形會停在中間，用 `flow` 描幾條線，附近沒有滑道時 `Resort.leadIn` 會順著最近的一條滑。一長排的樹要切成幾小塊寫進 `trees`，不然 `skirt` 會當成一個大圓繞。空拍圖上樹的影子朝北，描邊界時不要把影子當成樹。`slope.test.ts` 和 `meadow.test.ts` 會檢查。

`stages` 是官方地圖分段上色的雪道（貓魔的祖奈 1、黑谷 2、山頂 3、深雪貓 2），寫從幾公尺開始是什麼難度。`run.level` 還是官網雪道表的整條難度，人潮、起點、分享和推薦纜車看它；地圖的線、路邊桿子、滑行中的名牌和成績單看 `Resort.levelAt`，要分段畫就用 `stagesOf`。改雪道的 `ja` 時把舊的寫進 `was`，舊的分享連結才認得。`--keep-map` 會套用名稱和難度，也會把設定檔新描的聯絡道接在最後面。聯絡道的 `bench` 是沿著山腰挖平的窄路（黑谷 2 繞道），別的滑道附近不動；髮夾彎要描得夠急，放開方向鍵才會先慢下來（`detour.test.ts`）。

`groves` 是樹林區（貓魔的霧冰樹林 A 到 E，A 一定排第一；Kiroro 官方地圖上的 1 到 5）：形狀和滑道一樣是有寬度的路線（`Grove extends Run`），但放在 `resort.groves`，不在 `resort.runs`，所以沒有整地、沒有人潮，`near`、`clearance` 也不管它；要用 `resort.groveAt`。樹的疏密在 `treeAt` 裡決定，規則和畫面自然一致。`FreeRide.grove` 有值代表人在裡面，放開方向鍵順著彎彎的小路滑（`Resort.laneAt`，兩側 `GROVE_LANE` 不長樹）。這裡的樹又瘦又高（`Tree.tall`），算高度要乘上它；**設計是鑽兩棵樹中間的縫，不要獎勵貼著樹**：太靠近容易撞、不靠近沒感覺，使用者試過不好玩。所以碰到樹枝只慢一點，正面撞上樹幹才頓一下（`FreeRide.thread`）。鏡頭由 `MountainRider.peek` 找看得到人的位置，樹變密或變大時要重看。`find` 是裡面的小發現，不一定有（只有 A 有）。`grove.test.ts` 和 `grove-rides.test.ts`（B 到 E）、`grove-kiroro-*.test.ts`（檢查的內容寫在 `grove-check.ts`，新的樹林加一行就好）會檢查每塊雪板都滑得出來、順著滑道的人不會被帶進去。測試裡反應慢 0.25 秒的假人平均一趟撞不到一次。這裡和外圍 `FROST_REACH` 公尺內的樹是霧冰樹（`Tree.frosted`，形狀在 `view/frost.ts`，近中遠三種細緻度），頭尾混著松樹。雪沒有壓過：`Resort.driftAt` 是起伏（`drift.ts`），和雪包一樣 `heightAt` 包含、`slopeHeight` 不包含，所以不影響速度和舊紀錄；畫面另外用細格子畫（`MountainView.addDrift`），底下的地形往下沉，兩邊要一起改。鬆雪很花時間，所以載入時不做：`MountainView.fill` 從最近的開始，滑行時每一幀只做幾毫秒，鏡頭跳過去才一次補齊近的（`DRIFT_NOW`）。之後加又多又細、只有近處才看得到的東西，也照這樣做，不要放進 `grow()`。`relief`（目前只有 B，`relief.ts`）是真的高低差：`Resort` 建立時加進高度格子，`slopeHeight` 也包含，所以坡度、速度、身體和鏡頭都跟著變；靠近滑道的格子不加，滑道和舊紀錄才不會變。速度的變化由 `FreeRide.surge` 決定，`relief.test.ts` 會檢查。`Resort.wildAt` 是有多像沒壓過的 0..1，起伏、深溝和薄霧（`Rider.mist` 交給 `Atmosphere.mist`）都照它慢慢變，壓過的滑道上一定是 0，不要做成突然切換。連續穿過幾道縫由 `weave.ts` 的 `Weave` 數，是 `gap` 事件，不給加速也不影響成績。貼著樹滑過是 `tree` 事件，落雪和風聲都只是畫面。選起點時可以直接挑一片樹林：`GameState.wood` 是它的 `ja`（不存檔，`chooseWood`），從哪一站的哪條雪道過去由 `Resort.wayInto` 算，出發時是有 `into` 的 `Entry`（`midway` 是 `false`，照常記成績；從哪一站直直滑都不會經過的，例如閃光樹林 4，直接站在入口前面的雪道上，`midway` 是 `true`），`FreeRide.bound` 有值時放開左右會自己轉進去；沒有挑的人還是不能被帶進樹林。`grove-bound.test.ts` 會檢查每片樹林、每塊雪板。地圖上的樹林由介面畫，選起點、大地圖和小地圖共用 `ui/wood-map.ts`（外框、標記放哪裡）和 `ui/Woods.tsx`，要長得一樣；標記讓開編號，放不下就先收起來。加新的雪場樹林時，名字最後一個字就是標記上的代號。加新的小發現時，也要寫進 `resorts/finds.ts`（護照用，id 定了不能改），找到過的存在 `save.finds`。

`parks` 是擺了跳台、箱子、鐵桿、波浪、小雪牆和彎道雪牆的雪道路段（貓魔的達托、魔鬼貓 3、巴托 1、深雪貓 1、祖奈 2 下段）：形狀在 `park.ts`，每個道具是 `[種類, 滑道上的長度, 中線右邊幾公尺]`，`flat` 那一側留 `LANE_WIDE` 公尺平的。彎道雪牆（`bankL`、`bankR`）左右輪流，放開方向鍵時 `line` 會換過去，其他道具只對準同一排。擺道具時避開別條雪道穿過去的地方，最後一個要在終點線前面（終點線常在雪道結束前幾十公尺）。`Resort.slopeHeight` 和 `heightAt` 都包含道具，不含道具的高度是 `bareHeight`；速度大多照沒有道具的坡度算（`CLIMB`），上坡才不會一直變慢。`FreeRide.playing` 代表人選了有道具的那一邊，這時放開方向鍵由 `line` 對準道具，不然一定留在平的那條、不碰道具。`FreeRide.grind` 有值代表在箱子或鐵桿上。直接滑過去就要好玩，不按任何鍵也不能摔。競速（`CarveRide`）的 `playground` 是 `false`，建立時把 `Resort.parkOpen` 關掉，借這條雪道的每日賽道才和以前一樣。PARK 不放人。苗場的雪地公園是自己一條雪道（`links` 描的，`ja` 是「苗場スノーパーク」），不算進官網的雪道數；名字用 `parkTitle`，才不會寫成「公園 PARK」。選起點時和樹林共用 `GameState.wood`，用 `Resort.special` 找，出發時設 `FreeRide.toPark`。畫面在 `view/park.ts`，地圖上的標記在 `ui/park-map.ts`、`ui/Parks.tsx`，三種地圖要長得一樣。`park.test.ts`（達托）和 `parks.test.ts`（每一條）會檢查。

`moguls` 是鋪雪包的路段（苗場的世界盃饅頭道，Kiroro 的朝里 2-B、2-C）：`moguls.ts` 沿著一條直線排雪包，`Resort.heightAt` 包含雪包，`slopeHeight` 不包含。算坡度、速度和起跳都用不含雪包的（`gradeAlong`、`slopeAt`、`fallLine`），貼著雪面的樣子用 `tiltAt`。`FreeRide.rhythm` 有值代表人在雪包上，怎麼滑由 `rhythm.ts` 決定。畫面上雪包另外用細格子畫（`MountainView.addMoguls`），底下的地形往下沉，兩邊要一起改。鋪了雪包的滑道不放人。`moguls.test.ts` 會檢查：放開方向鍵不會彈起來、跟上節奏最快、直直衝不會摔。

黃昏的橘燈（`Resort.lanterns`）不寫在設定檔，每座雪場都由程式算：纜車柱子頂上一盞，房子角落外面立路燈（會擋人，離滑道 8 公尺以上）。畫面在 `view/lanterns.ts`，一樣不加真的燈：光暈是面向鏡頭的圓，雪上是疊上去的亮色，人靠近時由 `SkierView.warm` 變暖。多亮看 `themes.ts` 的 `lanterns`，只有黃昏不是 0。`lanterns.test.ts` 會檢查。

`powder` 是沒壓過的鬆雪路段（留壽都的天堂峽谷）：`Resort.powderAt` 的 `depth` 是雪多鬆，`flat` 那一側留一條壓平的（`PACKED`），滑道和高度都不變，只影響速度和抓地。`FreeRide.powder` 有值代表在這段路上；壓平的那條上放開方向鍵由 `lane` 留在上面。人陷進雪裡、深溝（`PowderTrail`）和雪霧（`SnowSpray.mist`）都只是畫面。陷多深、怎麼浮沉和雪霧寫在 `view/deep-snow.ts`，玩家和一起滑的朋友（`GhostView.join`）共用，要一起看。好幾條靠在一起時看最近的那條，滑出去到了別條壓過的雪道上就是實的。苗場的 6 條和旗門同一條雪道，所以 `GateRide` 的 `ungroomed` 是 `false`，建立時把 `Resort.powderOpen` 關掉，賽道照樣是壓過的。壓平的那條要和以前一樣快，舊紀錄才比得下去；粉雪板要最快。鋪了鬆雪的滑道不放人；太平的路段不要鋪，會慢到快停住。`powder-check.ts` 寫了每一段要檢查什麼，由 `powder*.test.ts` 分開跑。Kiroro 的粉雪滑道中間有單獨的樹（`slopes` 的 `lone`），要離壓平的那條夠遠。

`bridges` 是小橋（Kiroro 的長峰 1）：`over` 從上面過，`under` 從底下的隧道鑽過去，同一個地方有上下兩層雪面，形狀在 `bridge.ts`。問高度的都一樣呼叫 `heightAt`，拿到哪一層看 `Resort.below`；它跟著正在滑的人（`FreeRide.below`，只有從隧道口滑進去才是 `true`），所以別人、動物、影子要自己用 `Resort.level` 指定是哪一層。`groundAt` 是沒有橋的原本的山。放開方向鍵一定走橋上，靠右才進隧道；牆和網子只會讓人順著滑，不會摔。飄雪和鏡頭在隧道裡另外處理（`MountainRider.duck`）。畫面在 `view/bridge.ts`。`bridge.test.ts` 會檢查。

`lights` 是晚上開燈的雪道（Kiroro 的中央 A、中央 B、家庭滑道，苗場的第 2、3、5 雪道和第 4 雪道南北側）：燈桿的位置由 `Resort.lampsOn` 算，也會擋人，都在滑道外面；在大雪坡上只立在比較窄的那一側（暗太久才換邊），把寬的那側留給散開來滑的人，也要離單獨的樹和柱子 `LAMP_ROOM` 公尺。`view/lamps.ts` 不加真的燈（會讓著色器重編），雪面上的光是疊上去的一層亮色，強弱跟著 `atmosphere.lamps`。纜椅的 `seats` 和 `hood` 寫在設定檔的 `lifts`，樣子在 `models.ts` 的 `chairGeometry`、`chairHoodGeometry`；`cafe` 是山腰的木屋餐廳（`view/cafe.ts`），佔地由 `resort.ts` 的 `footprint` 決定，只有外觀。`kiroro-extras.test.ts` 會檢查。

雪場檔是動態 `import`，去那座時才下載，所以遊戲裡只能用 `fetchResort`（非同步）。測試和假人用 `resorts/local.ts` 的 `loadResort`，不用等；遊戲的程式不要 import 它，不然每座都會被包進去。

苗場王子每一棟的位置、高度和窗戶寫在 `view/prince.ts` 的 `WINGS`，只有畫面；碰撞還是看雪場檔的建築外圍，所以每一棟都不能超出外圍（`prince.test.ts` 會檢查）。

新增雪場：加 `tools/resorts/<id>.mjs`（當起點的纜車都要寫 `key`），產生 JSON 後把起點 id 登記在 `start-ids.test.ts`、起點名稱寫進 `resorts/starts.ts`，並在 `src/game/resorts/index.ts` 的 `ResortId`、`DATA`、`RESORTS` 各加一筆，再執行 `npm run portraits -- <id>` 拍縮圖。存檔檢查、雪場列表和 `resorts.test.ts` 的通用檢查都會自動涵蓋。常見的缺口是有車站照滑道到不了，用設定檔的 `links` 補聯絡道，並實際滑滑看：太平或轉太急的聯絡道，地圖上連得起來也滑不到。

一座雪場可以有好幾條終點線（`finishes`），所以算落差和剩餘距離要用 `toFinish(x, z, run)`，不能取直線最近的。可以走進去的飯店（設定檔的 `hotel`）每座最多一間，沒有就是 `null`。雙向纜椅（設定檔的 `both`）兩端各有一個搭車處，往下的那條 `lift.reverse` 指向原本的纜椅。設定檔的 `share` 是到站後從旁邊那條纜車的起點出發，`apart` 是離旁邊的起點很近還是自己一個，`pass` 是搭車處在半路上，離終點線再近也不會把人停下來（Kiroro 的家庭纜椅）。

轉乘（設定檔的 `transfers`，留壽都的東山 1 號纜車、Kiroro 的 Gateway 纜車）是兩頭都在山腳的纜車，到站沒有雪道可滑，所以接著坐另一條：第一條的 `Dock.then` 指向第二條，`start` 是最後到的地方。`Ascent.dock` 在換車時會變，要看還有多遠用 `Ascent.left`。超過 `VAST` 塊的大雪場，`MountainView` 遠處的樹只畫一半。

地圖資料來源的標示（`About.tsx` 的 `Credits`、`About` 與 README）是授權要求，不能拿掉；首頁、選起點和選雪板的畫面都要顯示。
