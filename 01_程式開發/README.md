# 五境大冒險｜開發說明

直接開啟 `index.html`，無需編譯或安裝套件。鍵盤、觸控、手把與商店說明見 [使用說明](../05_測試與文件/使用說明.md)。

## 路線與存檔

`CAMPAIGNS` 包含兩套地圖。選單切換時 `SAVE.switchCampaign()` 交換目前與備用進度，並呼叫 `LEVEL.selectCampaign()` 設定目前關卡清單。`data.unlocked`、`best`、`finished` 屬於目前路線，另一條路線存在 `data.alternate`。`owned`、`equipped`、`coins`、音量和空白鍵設定共用。

兩套舊存檔都用 `mario_save_v1`。含 `owned.penguin` 或 `owned.fly` 的舊資料沿用挑戰路線，`star` 指無敵星星。冒險版舊資料的 `star` 轉為 `charm`，保留原本的護符與裝備狀態。新存檔用 `campaign` 識別，避免重複轉換。只讀取目前瀏覽器提供的同一份存檔。

## 畫質與幀率

物理更新固定每秒 60 次。繪圖依螢幕刷新率，在前後兩次更新之間計算人物、敵人、投射物與鏡頭的位置。變身和傳送後直接使用新位置。遊戲座標固定為 960 × 512。依顯示大小與裝置像素比，畫布最高可達 1920 × 1024。

`pixel-art.js` 沿用動作圖並以雙倍像素格繪製表情、服裝和光影，依姿勢與能力快取結果。`scenery.js` 快取當前天空、雲和兩層遠景。地形每 16 欄合成一張圖，只保留畫面附近的區塊。可頂起、破壞或傳送的方塊另外繪製。

## 驗證

使用 Node.js 22 或以上版本，從儲存庫根目錄執行 `node --test tests/game.test.cjs`。測試依照 HTML 載入順序解析腳本並檢查資源，使用獨立記憶體存檔。`tests/routes.json`（冒險）與 `tests/challenge.json`（挑戰）每關一串按鍵，每位代表連續 10 幀，0 為向右跑，1 為向右跑並按跳，D 為向右跑並按下方向鍵進入水管。變更地圖或物理時請重新確認過關路線。

執行 `node 04_關卡設計/export.cjs` 會從關卡資料重建兩條路線共十張 SVG 及十份文字地圖。執行 `node 03_音效音樂/產生器/generate_finale.js` 可重建後半段音樂。上述工具只用於開發。

## 檔案結構

```
01_程式開發/
├── index.html          # 入口（載入 css/js/assets）
├── css/
│   └── style.css       # 畫版/版面樣式
├── js/
│   ├── config.js       # 全域數值設定（重力、速度、價格、分數…）
│   ├── input.js        # 鍵盤、觸控、手把輸入與緩衝（空白鍵＝跳躍、J＝技能）
│   ├── assets.js       # 素材載入與管理
│   ├── sound.js        # HTML Audio 音效／BGM
│   ├── save.js         # localStorage 存檔（金幣/解鎖/購買/裝備）
│   ├── level.js        # 關卡資料（LEVELS，兩條路線，每關 16 列，寬度按地圖判定，含 items 道具設定）
│   ├── player.js       # 玩家：移動、跳躍、蹬牆、形態、受傷
│   ├── enemies.js      # 敵人：蘑菇怪、烏龜、龜殼、冰凍狀態
│   ├── projectile.js   # 投射物：火球、冰球、彈跳、生命；花朵、長大菇
│   └── game.js         # 主迴圈、狀態機、主選單/商店 UI、HUD、碰撞整合
└── assets/
    ├── 角色/           # 瑪利歐、栗寶、烏龜（含 spritesheet）
    ├── 地塊/           # 地面、磚塊、問號塊、已用過、水管、tileset
    ├── 背景/           # 天空、山、雲、灌木、平鋪背景
    ├── 道具/           # 金幣四格、蘑菇、花朵、星星、items_spritesheet
    ├── UI/             # 按鈕、金幣/愛心圖示、ui_spritesheet
    └── 音效/           # bgm_main、finale、jump、coin、stomp、powerup、gameover（wav）
```
