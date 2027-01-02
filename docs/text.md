# 文字和語言：程式怎麼放

從 CLAUDE.md 拆出來；加文字、雪道名稱、語言或分享頁時先讀。三種語言的設計原則在 [CLAUDE.md](../CLAUDE.md)。

## 文字放在哪裡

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
