# 遠端模型端到端延遲實驗

在專案根目錄執行。使用與正式報告相同的私人 `.env`、Node.js 22 以上與已安裝的 Edge。首次執行先執行 `npm ci`。若 Edge 安裝位置不同，可用 `EDGE_PATH` 指向執行檔。

```powershell
node experiments/latency/run.mjs --prepare
node experiments/latency/run.mjs gpt-oss:120b
```

第一行只開正式報告、確認情境並列出案例。第二行啟動獨立的本地報告後端與單一遠端 Session。執行前先關閉其他占用該 Session 的報告後端。等研究室完成模型切換後再執行：

```powershell
node experiments/latency/run.mjs qwen3.8-flash-next
```

模型名稱參數用於核對伺服器回報的名稱。模型選擇及推論參數由研究室控制。每輪使用新的時間戳資料夾，逐筆寫入 `results/<模型>-<UTC>/raw.json` 與 `report.md`。只比較完成相同案例順序的輪次；無法取得連線時保留失敗原因。

**讀取資料。** `trials[].backend` 含本地測試 ID、Node 單調時間與送出的完整 prompt；`frontend` 含相同 ID、頁面的時間原點、單調時間、原始答案、終止原因與錯誤。瀏覽器重載會重設頁面時鐘。跨程序以 ID 對應，每筆的 `latencyMs` 只在各自時鐘內計算。字元採 Unicode code point，bytes 採 UTF-8。`success` 表示收到正常終止事件，`complete` 表示自然終止；沒有非空白模型文字時，首段延遲是 null。

**比較時。** B1、B2、B3 各三次，第一次和兩次重複值可從試次尾碼辨識。C1–C3 各一次，依序保留該輪實際對話歷史。快取命中、實際 token 數、tokens/s 以及模型端獨立推論耗時皆無伺服器遙測，資料不作推估。
