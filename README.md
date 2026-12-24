# 五境大冒險

一款以 **C17、WebAssembly 和 Canvas** 製作的平台遊戲。冒險、挑戰各五關，兩條路線分開記錄解鎖進度與最高分，共用金幣和九件商店裝備。

[主程式](01_程式開發/main.c) · [C 架構導讀](01_程式開發/架構.md) · [三人協作紀錄](00_企劃與分工/分工表.md#三人協作紀錄) · [驗收結果](05_測試與文件/PR2組長驗收.md) · [自動測試](https://github.com/Ting-Pin-Chau/mario/actions/workflows/game.yml)

## 開始遊戲

下載本分支並解壓縮。已附編譯成果，遊玩只需 Python 3 和支援 WebAssembly 的瀏覽器。

- **Windows** 雙擊 `01_程式開發/Play.bat`，遊玩時保留命令視窗。
- **其他系統** 在專案根目錄執行 `python3 01_程式開發/serve.py`。停止時按 Ctrl+C。
- 若未自動開啟，請使用終端機印出的網址。預設為 http://127.0.0.1:8000/index.html 。直接開 HTML 也能玩，瀏覽器可能阻擋音效。若網址或連接埠改變，存檔會分開。

| 操作 | 按鍵 |
|---|---|
| 開始、確認 | Enter |
| 選關、移動 | A、D 或左右方向鍵 |
| 切換路線、加速下落 | S 或 ↓ |
| 跳躍、蹬牆跳 | W、↑ 或空白鍵 |
| 使用技能 | J，亦可把空白鍵切換為技能鍵 |
| 暫停、返回選單 | P、Esc |

[操作及攻略](05_測試與文件/使用說明.md) · [關卡設計](04_關卡設計/關卡設計文件.md) · [版本比對](C版說明.md)

## 從原始碼重建

在根目錄使用 PowerShell，將 Zig 0.13.0 加入 PATH 後執行以下指令。Zig 提供 C 編譯器與 wasm-ld。若未加入 PATH，可在指令後加上 `-Zig 'C:\工具\zig.exe'`。

~~~powershell
& ./01_程式開發/build.ps1
~~~

建置會更新 `game.wasm` 和 `js/binary.js`。修改 C 後請一起提交這兩個檔案。若想從一次跳躍了解程式，請先看[輸入與碰撞的執行順序](01_程式開發/架構.md)。

## 驗收

在根目錄使用 Node.js 22 或 24 執行下列指令，不需額外安裝 npm 套件。

~~~sh
node tests/wasm-check.cjs
node --test tests/game.test.cjs tests/core.test.cjs
node "05_測試與文件/smoke_test.js"
~~~

| 檢查 | 如何判讀 |
|---|---|
| 成品一致性 | 確認內嵌程式與 game.wasm 相同，檢查十關地圖、記憶體邊界與固定時間步進。 |
| 52 項測試 | [44 項遊戲測試](tests/game.test.cjs) 涵蓋操作、通關與場景。[8 項核心測試](tests/core.test.cjs) 直接呼叫編譯後的 C 函式。預期 pass 52、fail 0。 |
| 煙霧測試 | 檢查語法、素材路徑、音效和商品價格。 |

只想驗證 C 規則時，可執行 `node --test tests/core.test.cjs`。例如旗桿測試會把角色往右移一個像素，確認剛好貼邊時不會提前過關。詳見[架構導讀](01_程式開發/架構.md#從旗桿碰撞追到過關計分)。

GitHub Actions 另在 Windows 重建 C，確認產物與提交的檔案一致。瀏覽器畫面與音效的比對方法見 [C 版說明](C版說明.md)。

## 協作

開發請從獨立分支提交，測試通過後開啟 PR，交由組長審查。分工與實際提交可在[分工表](00_企劃與分工/分工表.md)對照。[PR #2](https://github.com/Ting-Pin-Chau/mario/pull/2) 保存本次審查紀錄。
