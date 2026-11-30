import assert from 'node:assert/strict';
import {readFile,writeFile,rename} from 'node:fs/promises';

const root=new URL('./latency/results/',import.meta.url);
const out=new URL('phase-10c/',root);
const read=async url=>JSON.parse(await readFile(url,'utf8'));
const raw=await read(new URL('raw.json',out));
const p9=(await read(new URL('phase-9-2026-11-29T17-59-13-188Z/raw.json',root))).trials;
const low=(await read(new URL('phase-10b/raw.json',root))).runs.low.trials;
const {trials}=raw;
assert.equal(trials.length,16);
assert.ok(trials.every(t=>t.review));
const paired=trials.filter(t=>t.baseline==='Phase 10B Low');
const extra=trials.find(t=>t.id==='T36');
const variants=trials.filter(t=>t.id.startsWith('V'));
const original=(list,id)=>list.find(t=>t.id===id);
const sec=value=>value==null?'未取得':(value/1000).toFixed(2);
const ids=list=>list.map(t=>t.id).join('、')||'無';
const group=t=>t.baseline==='Phase 10B Low'?'11 題原題':t.id==='T36'?'營運證據界線':'變形題';
const quality=t=>{
 const r=t.review;
 return ['判定｜'+r.result,'原有問題／變形題規則｜'+r.comparison,'本輪客觀錯誤｜'+r.errors,
  '相對主要基準的新增錯誤｜'+r.new_error,'核心回答與分析價值｜'+r.value,'證據界線｜'+r.evidence].join('\n\n');
};
const performance=(list,key)=>{
 const values=list.map(t=>t.local?.[key]).filter(Number.isFinite).sort((a,b)=>a-b);
 if(!values.length)return '未取得';
 const i=Math.floor(values.length/2);
 return [values[0],(values[i]+values[Math.floor((values.length-1)/2)])/2,values.at(-1)].map(sec).join(' / ');
};
const statRow=(label,list)=>'| '+[label,list.length,performance(list,'firstMs'),performance(list,'totalMs')].join(' | ')+' |';
const blocks=[];
for(const t of trials){
 const alternatives=t.id.startsWith('T')?[['Phase 9',original(p9,t.id)],['Phase 10B Low（主要基準）',original(low,t.id)]].filter(x=>x[1]):[];
 blocks.push('## '+t.id+'　'+t.screen.title,'',group(t)+' · '+t.screen.demonstration_id+' · 政策 '+t.screen.policy+' · 步驟索引 '+t.screen.step_index,'','**使用者問題**','','~~~text',t.question,'~~~','',
 ...[...alternatives,['Phase 10C-2 補強後 Low',t]].flatMap(([name,row])=>['### '+name,'','~~~text',row.answer,'~~~','',
 '首段 '+sec(row.local?.firstMs)+' 秒 · 總耗時 '+sec(row.local?.totalMs)+' 秒 · 輸入／生成 '+(row.stats?.input_tokens??'未知')+'／'+(row.stats?.generated_tokens??'未知')+' tokens · '+(row.finish??row.error??'未知'),'']),
 quality(t),'');
}
const intro=['# Phase 10C-2 知識庫補強驗證','',
 '2026-11-30，研究室管理端於台灣時間 04:16 確認 GPT-OSS 120B 使用 Thinking Low，部署版本為 '+raw.knowledge_version+'。管理端逐檔核對 114 份文件的 SHA-256，其中 13 份有變更。網站收到的模型與 Context 遙測分別為 '+raw.model+' 及 4096。','',
 '每題在新的網站頁面送出，歷史為空。11 題與 Phase 10B Low 的本地 Prompt 完全相同，T36 與 Phase 9 完全相同。四題變形僅在各自對照畫面的正式提問流程中換題。每題各一次，沒有重送。','',
 '## 品質結果',''];
const tails=['','## 使用者實際等待','',
 '| 組別 | 題數 | 首段秒（最小 / 中位 / 最大） | 總耗時秒（最小 / 中位 / 最大） |','|---|---:|---|---|',
 statRow('Phase 10B Low 相同 11 題',paired.map(t=>original(low,t.id))),statRow('補強後相同 11 題',paired),
 statRow('T36（Phase 9）',[original(p9,'T36')]),statRow('T36（補強後）',[extra]),statRow('補強後變形題',variants),statRow('補強後全組',trials),'',
 '同一 Session 的連線等待 '+sec(raw.connection.durations.CONNECTING)+' 秒，載入／就緒等待 '+sec(raw.connection.durations.LOADING)+' 秒。管理端回報模型原已駐留。單題時間來自瀏覽器送出到首段非空白文字寫入、送出到收到終止事件。','',
 '自然完成 '+trials.filter(t=>t.finish==='stop').length+' 題，生成截斷 '+trials.filter(t=>t.finish==='length').length+' 題，錯誤 '+trials.filter(t=>t.error).length+' 題。測試後用正常 WebSocket 關閉流程釋放 Session，客戶端終態 '+raw.closed.state+'。服務端駐留由研究室管理。','',
 '每題單次觀察；實際模型輸入含研究室組裝內容，與本地 Prompt 的逐字比較屬於不同層次。知識文件或查詢命中造成哪一項改變，仍需用 task-ids.json 與研究室實際選文診斷交叉核對。','',
 '逐題對照見 [完整問答](knowledge-full-qa.md)，問題與證據見 [問題清單](knowledge-issues.md)。[原始 Prompt、回答與遙測](raw.json) · [任務 ID](task-ids.json)。'];
const summary=[...intro,...[...new Set(paired.map(t=>t.review.result))].map(k=>'- '+k+'（'+paired.filter(t=>t.review.result===k).length+'／11）　'+ids(paired.filter(t=>t.review.result===k))),
 '', '此處「修正」指主要基準中列出的舊問題；新發現的錯誤另列。若模型捨去錯誤的次要細節並仍回答核心問題，記為本次未重現。','',
 'T36 單獨比較 Phase 9。'+extra.review.comparison,'','四題變形獨立審查。','',
 ...variants.map(t=>'- '+t.id+' '+t.review.result+'。'+t.review.comparison),
 '','## 怎麼解讀這次改善','',
 'T12 能準確說出 12:03 選 A，T17 也正確還原 A 暫放、B 回爐與當步工位。兩題都保留了教學價值；延伸到其他久候單的保證、糖站的後續製程時則又出錯。T06、T10、T11 的主要舊錯均可用既有畫面數值或可執行條件直接反證。T33 仍須對照實際 DFS，T35 與 T36 則需要核對來源及其能支持的結論。','',
 'T08／V02 與 T11／V03 對相近概念得出不同品質的判斷。明示寫入次序或缺料條件時能答對主問題，但尚未在開放式解說中穩定運用相同規則。每個版本每題只有一次，資料只能說明此次部署後觀察到的改變。','',
 '共取得 '+new Set(trials.map(t=>t.task_id).filter(Boolean)).size+' 個獨立 SSE task_id。客戶端記錄同一個 POST 的事件，只保存任務識別與正式遙測，不另開推論。每題實際選文 ID 尚待研究室提供；文件筆數與引用標記均無法識別選入哪一份補強文件。','',
 '## 逐題判讀','','| 題號 | 基準 | 判定 | 本輪客觀錯誤或實質偏離 |','|---|---|---|---|',
 ...trials.map(t=>'| '+[t.id,t.baseline,t.review.result,t.review.errors].join(' | ')+' |'),...tails];
const issues=['# Phase 10C-2 問題與證據界線','',
 '依本站畫面、演算法轉移與題設驗算。對企業內規或研究文件的主張，模型引文標記不能證明實際選文。以下保留發現的具體問題及待核實項目。','',
 ...trials.filter(t=>t.review.flag).flatMap(t=>['## '+t.id+'　'+t.question,'',t.screen.demonstration_id+' · '+t.screen.policy+' · 步驟索引 '+t.screen.step_index,'',
  ...(t.review.excerpt?['回答原文節錄','','~~~text',t.review.excerpt,'~~~','']:[]),quality(t),'']),
 '## 判讀依據','','- 補菜與排程依據 dist/buffet-model.js、dist/fastfood-model.js 與 raw.json 的當步資源值。','- 工廠依據 dist/factory-model.js 的 simulate 與 findSafeOrder；查驗每一步的工位、路線與下一步可行性。','- 倉庫容量依據當步 free_spaces、整批集中存放的限制與題目另給的假設。','- 設備手冊、企業部署證據、實際檢索命中是三種不同證據，企業內規與研究室選文須分別核實。'];
for(const [name,lines] of [['knowledge-summary.md',summary],['knowledge-full-qa.md',['# Phase 10C-2 完整問答','','每段回答依原始 delta 或相應基準檔逐字保存。步驟為網站的零起算索引。','',...blocks]],['knowledge-issues.md',issues]]){
 const file=new URL(name,out);const tmp=new URL(name+'.tmp',out);await writeFile(tmp,lines.join('\n')+'\n');await rename(tmp,file);
}
