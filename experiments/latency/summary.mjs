const metrics={display:'首次顯示近似',dom:'首次 DOM 更新',prompt:'本地準備',remote:'提交至有效 delta',end:'前端至終止事件'};
export function summarize(rows){
  const result={};
  for(const name of new Set(rows.map(r=>r.case))){
    const group=rows.filter(r=>r.case===name);
    result[name]={};
    for(const key of Object.keys(metrics)){
      const values=group.map(r=>r.latencyMs[key]).filter(Number.isFinite).sort((a,b)=>a-b);
      const n=values.length;
      result[name][key]=n?{n,min:values[0],median:(values[Math.floor((n-1)/2)]+values[Math.floor(n/2)])/2,max:values[n-1]}:{n};
    }
  }
  return result;
}
export function markdown(run){
  const seconds=ms=>Number.isFinite(ms)?(ms/1000).toFixed(3):'—';
  const lines=['# 正式報告介面延遲基準','',`模型 ${run.model??'未就緒'}。執行時間 ${run.startedUTC}（UTC）。`,
    '',`CONNECTING → READY 為 ${seconds(run.session.connectToReadyMs)} 秒。已執行 ${run.trials.length} / 12 筆。`,
    '',`Edge ${run.edge??'—'}，Node ${run.node??'—'}，無頭桌面視窗 1366 × 768。`];
  if(run.runError)lines.push('',run.runError);
  lines.push('','## 固定輸入','','餐廳候位 → 選擇空桌 → Best Fit，第 1／2 步，停止播放。各筆實際送出的完整 prompt（含追問歷史）收錄於同目錄 raw.json。','');
  for(const [name,question] of Object.entries(run.questions))lines.push('- '+name+'　'+question);
  const natural=run.trials.filter(r=>r.complete).length;
  const truncated=run.trials.filter(r=>r.frontend.finish==='length').length;
  const failed=run.trials.filter(r=>!r.success);
  lines.push('','## 結果','',`自然終止 ${natural} 筆，生成上限截斷 ${truncated} 筆，錯誤 ${failed.length} 筆。`);
  if(failed.length)lines.push('');
  for(const row of failed)lines.push('- '+row.id+'　'+(row.backend.remoteError??row.frontend.error)+'；送出到錯誤 '+seconds(row.latencyMs.end)+' 秒。');
  if(failed.some(r=>['C1','C2'].includes(r.case)))lines.push('','C 組保留同一正式對話欄。介面會排除失敗回合，後續題目只承接已成功的對話。各題實際送出的歷史見 raw.json。');
  lines.push('','## 各案例統計','','每格為最小／中位／最大值（毫秒）。每項僅統計有該觀測值的試次；前端終止欄含錯誤返回時間。C 組每題只有一筆。各指標樣本數見 JSON。','',
    '| 案例 | '+Object.values(metrics).join(' | ')+' |','|---|---:|---:|---:|---:|---:|');
  for(const [name,stats] of Object.entries(run.statistics))lines.push('| '+name+' | '+Object.keys(metrics).map(k=>{
    const x=stats[k];return x.n?[x.min,x.median,x.max].map(n=>n.toFixed(2)).join(' / '):'—';
  }).join(' | ')+' |');
  lines.push('','## 首次與重複測值','','| 試次 | 首次顯示（秒） | 完成（秒） | Prompt bytes | 輸出字元 | 結果 |','|---|---:|---:|---:|---:|---|');
  for(const row of run.trials)lines.push(`| ${row.id} | ${seconds(row.latencyMs.display)} | ${seconds(row.latencyMs.end)} | ${row.promptBytes} | ${row.outputChars} | ${row.frontend.error??row.frontend.finish??'—'} |`);
  lines.push('','## 測量界線','',
    '- 送出在正式表單 submit 的 capture 階段記時。MutationObserver 在右欄首次更新、含非空白模型文字後記下 DOM 時間。接著跨兩次 requestAnimationFrame，取第二次回呼時間作為一次繪製機會之後的近似。幀排程與無頭瀏覽器會影響此值；沒有量測投影機或實體螢幕。',
    '- 完成時間取前端解析 done 或 error 時刻，可能早於首次繪製近似。每個程序只用自己的 performance.now() 算差，試次 ID 對應前後端。UTC 僅作執行標籤。遠端欄包含私人網路、排隊、模型處理及本地 SSE 解析。',
    '- 排隊、start、心跳、純空白與介面狀態標記均不算首段。沒有有效文字時首段欄位留空。length 表示傳輸成功且回答截斷。原始回答不含介面附註。token 數與 tokens/s 未取得。',
    '- B 組每次重載正式頁面，重複的 prompt 在同一 Session 內逐字比對。首次指本輪第一次送出該題；伺服器快取狀態未知。C 組保留該模型實際回答，因此兩款模型的 C2、C3 歷史長度可能不同。');
  return lines.join('\n');
}
