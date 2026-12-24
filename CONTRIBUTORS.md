# 五境大冒險團隊成員

本表依團隊確認的身分整理。Git 的原始署名、GitHub 帳號及推送者可能不同。詳細數字與核對方法見[協作報告](CONTRIBUTION_REPORT.md)。

| 成員 | 歷史作者名稱 | 工作與可查證紀錄 |
|---|---|---|
| [Ting-Pin-Chau](https://github.com/Ting-Pin-Chau)（組長） | 41571215h、Ting-Pin-Chau | [初期分工](https://github.com/Ting-Pin-Chau/mario/commit/50644f7)、[核心驗收與文件](https://github.com/Ting-Pin-Chau/mario/commit/d910fa9)、[複核](https://github.com/Ting-Pin-Chau/mario/pull/2#pullrequestreview-6498247791)及[整合](https://github.com/Ting-Pin-Chau/mario/pull/2) |
| [woodywu9872](https://github.com/woodywu9872) | woodywu | [角色與碰撞](https://github.com/Ting-Pin-Chau/mario/commit/84a68a5)、[音量和暫停](https://github.com/Ting-Pin-Chau/mario/commit/8a4408f)、[煙霧測試](https://github.com/Ting-Pin-Chau/mario/commit/084e95e) |
| [eason-class](https://github.com/eason-class) | eason-class | [角色動畫](https://github.com/Ting-Pin-Chau/mario/commit/8cc1b5d)、[C 移植](https://github.com/Ting-Pin-Chau/mario/commit/d98dd16)、[自動化驗收](https://github.com/Ting-Pin-Chau/mario/commit/165d8e4) |

## 在 VS Code 看統一署名

請用 VS Code 開啟存放庫根目錄。工作區已啟用 Git Graph 的 Use Mailmap。請選擇所有分支並包含遠端分支，重新整理圖表。這只影響支援 mailmap 的工具，無法改動 GitHub 帳號歸屬。

公開的 [.mailmap](.mailmap) 以舊姓名和非私人地址同時比對 woodywu 的四種署名。組長舊信箱與 eason-class 的信箱僅在本機轉成 GitHub noreply 地址。舊提交仍保有原始資料，分享截圖前請避免顯示原始信箱。

### 其他電腦的選用設定

只看人數可直接使用[協作報告](CONTRIBUTION_REPORT.md)的唯讀統計。若需要 Git Graph 也合併舊署名，可在本專案一般完整 clone 的根目錄用 PowerShell 執行下列指令。它只從已核對的提交讀取原始資料，不顯示信箱。若已有自訂設定，請先自行核對，避免覆蓋。

~~~powershell
if (git config --get mailmap.file) { throw "已有 mailmap.file" }
$path = git rev-parse --git-path info/team.mailmap
if (!$path -or (Test-Path -LiteralPath $path)) { throw "請檢查本機對照檔路徑" }
$leader = git show -s --format="%an <%ae>" 50644f7
$member = git show -s --format="%an <%ae>" d98dd16
if ($leader -notlike '41571215h <*>' -or $member -notlike 'eason-class <*>') { throw "請核對來源提交" }
@(
  "Ting-Pin-Chau <356589408+Ting-Pin-Chau@users.noreply.github.com> $leader"
  "eason-class <354786822+eason-class@users.noreply.github.com> $member"
) | Set-Content -LiteralPath $path -Encoding ascii
git config --local mailmap.file (Resolve-Path -LiteralPath $path).Path
~~~

本機對照檔含私人資料，請勿分享或複製到工作目錄。新增設定不會修改歷史提交，也不會改變未來提交的作者設定。
