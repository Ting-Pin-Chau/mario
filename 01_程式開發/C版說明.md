# 五境大冒險 C 版驗收

比對基準為原版 10fde2a。遊戲以 C17 編譯為 WebAssembly，在瀏覽器內執行。

## 開始遊玩

在 Windows 解壓縮後，雙擊遊戲目錄的 Play.bat。需要 Python 3。遊戲只在本機 127.0.0.1 開放，按 Ctrl+C 或關閉命令視窗即可停止。預設使用連接埠 8000，若被占用會改用其他可用連接埠，瀏覽器存檔依網址分開。

需要重複測試存檔時，在遊戲目錄執行 python -m http.server 8000 --bind 127.0.0.1，固定以 http://127.0.0.1:8000/ 進入。直接雙擊 index.html 可以玩，但瀏覽器可能阻擋本機 WAV 讀取。

## 原始碼位置

| 檔案 | 負責功能 |
|---|---|
| main.c | 計算固定 60 Hz 物理步進、補間、依序執行關卡事件 |
| c/state.c、input.c、shop.c | 暫停、重試、選單、按鍵、手把、交易與裝備 |
| c/player.c、collision.c、blocks.c | 移動、重力、蹬牆、冰面、飛行、地塊碰撞 |
| c/adventure.c、challenge.c、map.c | 兩條路線十關的地圖、出生點與地塊解析 |
| c/enemy.c、shell.c、combat.c | 巡邏、冰凍、龜殼、踩踏、技能與傷害判定 |
| c/items.c、projectile.c | 道具出現、蘑菇移動、火球與冰球反彈 |
| c/score.c、progress.c、pipe.c | 加分、獎勵、鏡頭、旗桿、復活、傳送 |
| c/motion.c | 步態、轉身、落地預測 |
| js/bridge.js | JS 與 C 間的資料交換及瀏覽器回呼 |

JS 仍負責 Canvas、造景、音效、瀏覽器儲存、輸入事件、物件管理及部分效果與規則，例如實際套用道具、生成怪物、更新介面和存檔。地圖由原版生成結果轉成 C 常數，後續直接修改兩份關卡檔。舊版未被 HTML 引用的 render.js 與 shop.js 已留在第一階段備份，實際繪圖由 game.js 等檔案執行。

遊戲目錄中有 19 個 .c、3 個 .h、14 個 .js。按檔案實體行數含註解與空白計算，C 加標頭共 1,077 行，JS 共 5,393 行，包含編譯包裝檔 binary.js。完整專案另含美術與音效產生器及測試工具，合計 39 個 .js，還有 .cjs 測試。這些數字無法直接推算 GitHub 的語言百分比。

## 重建

使用 Zig 0.13.0 內附的 C 編譯器和 wasm-ld。在遊戲目錄的 PowerShell 執行 ./build.ps1，或執行 ./build.ps1 -Zig 'C:\工具\zig.exe'。建置會更新 game.wasm 和 js/binary.js。為了支援直接開啟 HTML，後者封裝相同的位元組。只改 C 原始碼不會自動更新遊戲。

## 與原版的比對

| 驗證項目 | 結果 |
|---|---|
| Node 原有測試 | 44 項通過，0 失敗 |
| 煙霧測試 | JS 語法、地圖、素材、音效和九件商品價格通過 |
| 完整通關 | 兩條路線共 21,219 步，逐步比對玩家、敵人、道具、分數、存檔及音效事件一致 |
| Chrome 畫面 | 固定亂數與時鐘，使用軟體繪圖。十關共 1,800 筆狀態及 51 張 Canvas 畫面一致 |
| Chrome 效能 | 無頭模式第一關按住 D 五秒，兩版回呼頻率皆 259.8 次／秒。第 95 百分位間隔原版 3.9 ms，新版 4.0 ms |
| 本機 HTTP | 15 個音檔全數解碼、背景音樂來源已建立、動作預覽 8 個畫布載入 |

上述只代表本機抽測。回呼頻率並非螢幕實際顯示幀率。五秒即時測試受按鍵觸發時點影響，兩次終點相差約 3 像素，固定時間步逐步回放沒有位置差異。未逐一實聽音效或驗證所有硬體。

### 飛行帽計分修正

飛行帽上升撞敵時，舊版分數會變成 NaN。新版獎勵表與畫面提示均讀取 CONFIG.FLY.FLY_KILL_SCORE，每次加 200 分。測試確認連續撞敵可累加，同一隻已擊倒的敵人不會重複給分。

## 重跑測試

在完整專案根目錄執行下列指令。瀏覽器測試需要 Playwright 與 Chrome，音效測試另需 Python。原版路徑應指向包含 01_程式開發 的原專案。

~~~powershell
node --test tests/game.test.cjs
node "05_測試與文件/smoke_test.js"
node tests/replay-compare.cjs "原版路徑"
node tests/compare.cjs "原版路徑"
node tests/fps.cjs "原版路徑"
node tests/audio.cjs
~~~
