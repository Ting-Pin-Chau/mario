# 五境大冒險協作報告

統計基準為 [main 的 478ad1b](https://github.com/Ting-Pin-Chau/mario/commit/478ad1b) 及當時可見的全部遠端分支，含 [C 版 d910fa9](https://github.com/Ting-Pin-Chau/mario/commit/d910fa9)。身分對照由團隊確認，詳見[成員與作品](CONTRIBUTORS.md)。數字按主作者統計，同一提交即使出現在多個分支也只算一次。共同作者不重複計分。

## 提交範圍

| 範圍 | eason-class | woodywu9872 | Ting-Pin-Chau | 合計 |
|---|---:|---:|---:|---:|
| 全部遠端分支 | 31 | 22 | 4 | 57 |
| 全部遠端分支，排除多父提交 | 27 | 21 | 4 | 52 |
| 只看 C 版開發分支 | 30 | 22 | 4 | 56 |
| 只看 main | 1 | 0 | 1 | 2 |

[PR #2](https://github.com/Ting-Pin-Chau/mario/pull/2) 採用 Squash and Merge。開發分支保留原始提交，main 另外產生一筆單一父提交，主作者為 eason-class，合併者為 Ting-Pin-Chau。排除多父提交仍會計入這筆壓縮提交。各列是不同檢視範圍，不能相加。

## 協作活動

| GitHub 帳號 | 建立分支 | 推送事件 | 發起 PR | 核准紀錄 | 合併 PR |
|---|---:|---:|---:|---:|---:|
| eason-class | 3 | 9 | 2 | 0 | 0 |
| woodywu9872 | 6 | 13 | 0 | 0 | 0 |
| Ting-Pin-Chau | 2 | 1 | 0 | 2 | 1 |

來源為本次查詢可見的 [GitHub 活動](https://github.com/Ting-Pin-Chau/mario/activity)、[PR #1](https://github.com/Ting-Pin-Chau/mario/pull/1) 與 PR #2。兩次核准分別對應 [d98dd16](https://github.com/Ting-Pin-Chau/mario/pull/2#pullrequestreview-6491476102) 和 [d910fa9](https://github.com/Ting-Pin-Chau/mario/pull/2#pullrequestreview-6498247791)，均屬同一張 PR。活動筆數受查詢期間影響，推送事件也可能包含多筆提交。這些數字無法直接換算工時或評分。

## 不使用私人信箱重現統計

在有完整歷史及遠端分支的 clone 中執行下列 PowerShell。下載 ZIP 不含 Git 歷史。以下指令以原始作者名稱和已確認的提交範圍彙總，不讀取或輸出信箱，也不依賴本機 mailmap 設定。

~~~powershell
$aliases = @{ '41571215h' = 'Ting-Pin-Chau'; 'woodywu' = 'woodywu9872' }
git log 478ad1b d910fa9 --format="%an" |
  ForEach-Object { if ($aliases.ContainsKey($_)) { $aliases[$_] } else { $_ } } |
  Group-Object | Sort-Object Count -Descending | Select-Object Count,Name
~~~

這兩個提交的歷史聯集涵蓋統計時全部 57 筆。日後新增提交時可改用 `git log --remotes=origin --format="%an"` 查看當前數量，並先核對新增的作者身分。

### Git Graph 與 GitHub 的差異

使用[本機對照設定](CONTRIBUTORS.md)後，可用 `git shortlog -sn --remotes=origin` 複核。Git Graph 必須開啟 Use Mailmap。只使用公開 .mailmap 時，舊署名 41571215h 仍有 3 筆，Ting-Pin-Chau 有 1 筆。GitHub 的帳號連結及第三方評分工具可能使用其他統計口徑。
