import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
const dir=new URL('./latency/results/phase-10b/',import.meta.url);
const data=JSON.parse(await readFile(new URL('raw.json',dir),'utf8'));
const byLevel=level=>data.runs[level]?.trials??[];
const sec=ms=>Number.isFinite(ms)?(ms/1000).toFixed(2):'未知';
const median=values=>{const a=values.filter(Number.isFinite).sort((x,y)=>x-y);return a.length?(a[(a.length-1)>>1]+a[a.length>>1])/2:null;};
const ms=(ts,k)=>sec(median(ts.map(t=>t.local?.[k])));
const slow=ts=>ts.filter(t=>t.local?.firstMs>data.threshold_ms);
const slot=(id,level)=>byLevel(level).find(t=>t.id===id);
const quote=s=>{const f='~'.repeat(Math.max(4,...[...s.matchAll(/~+/g)].map(m=>m[0].length+1)));return f+'text\n'+s+'\n'+f;};
const full=['# Phase 10B｜逐題完整問答','每題依序列出 Phase 9、重新執行的 Low、Medium。原始 delta 正文逐字保存，計時及評語在文字區塊外。'];
const issues=['# Phase 10B｜客觀錯誤與嚴重偏離','逐題對照數值、畫面及程式。來源主張另列，有待核實的引文不計作已反證錯誤。Phase 9 的問題是歷史觀察。'];
const summary=['# Phase 10B｜GPT-OSS 120B Low／Medium','正式側欄單輪獨立提問。逐題檢查畫面快照與完整本地 Prompt 是否等於 Phase 9；研究室的模板化輸入另以原生遙測記錄。','| 組別 | 有終止紀錄 | 首段中位秒 | 完整中位秒 | 首段 >15 秒 | 截斷／錯誤 |\n|---|---:|---:|---:|---|---|'];
for(const [label,ts] of [['Phase 9 歷史參照',data.phase9.trials],['Low 重測',byLevel('low')],['Medium',byLevel('medium')]]){
 const done=ts.filter(t=>t.local);summary[summary.length-1]+='\n| '+[label,done.length+'/11',done.length?ms(done,'firstMs'):'未測',done.length?ms(done,'totalMs'):'未測',done.length?(slow(done).map(t=>t.id+' '+sec(t.local.firstMs)+' 秒').join('、')||'0 筆'):'未測',done.length?done.filter(t=>t.finish==='length').length+'／'+done.filter(t=>t.error).length:'未測'].join(' | ')+' |';
}
summary.push('設定強度採研究室管理端確認；網站遙測回報模型、階段及非空白 Thinking 字元數，後者並非 token 數。兩組各以一個 Session 序列執行，結束後正常關閉客戶端 WebSocket，模型駐留由研究室管理。','## 逐題結果','| 題目 | Low 首段／完整秒 | Medium 首段／完整秒 | Low：歷史錯誤 | Medium：歷史錯誤 |\n|---|---|---|---|---|');
for(const b of data.phase9.trials){
 const pair=['low','medium'].map(level=>slot(b.id,level));
 summary[summary.length-1]+='\n| '+[b.id,...pair.map(t=>t?.local?sec(t.local.firstMs)+'／'+sec(t.local.totalMs):'未測'),...pair.map(t=>t?.review?.repair??(t?'待審':'未測'))].join(' | ')+' |';
 full.push('## '+b.id+'　'+b.question,b.screen.title+'（'+b.demo+'／'+b.policy+'／步驟 '+b.step+'）。'+b.initial+'。','當步記錄：'+b.screen.step);
 for(const [label,t] of [['Phase 9 原始回答',b],['Low 重測',pair[0]],['Medium',pair[1]]]){
  full.push('### '+label);
  if(!t){full.push('未測。');continue;}
  full.push(quote(t.answer), '首段 '+sec(t.local?.firstMs)+' 秒，總計 '+sec(t.local?.totalMs)+' 秒，Prefill／Decode '+sec(t.stats?.prefill_ms)+'／'+sec(t.stats?.decode_ms)+' 秒。輸入／生成 '+(t.stats?.input_tokens??'未知')+'／'+(t.stats?.generated_tokens??'未知')+' tokens，Thinking／可見非空白字元 '+(t.stats?.thinking_chars??'未知')+'／'+(t.stats?.visible_chars??'未知')+'，終止 '+(t.finish??'未知')+'。'+(t.error?'錯誤：'+t.error:''));
  if(t===b){full.push('Phase 9 已核對事項：'+b.review.reason);continue;}
  if(t.review){const r=t.review;full.push(['- 原有錯誤：'+r.repair+'。'+r.previous,'- 新的客觀錯誤：'+r.new_error,'- 核心對題程度：'+r.core,'- 分析價值：'+r.value,'- 來源界限：'+r.source].join('\n'));}
 }
 issues.push('## '+b.id+'　'+b.question,'Phase 9 可回查的問題：'+b.review.reason);
 for(const [i,t] of pair.entries()){
  const level=i?'Medium':'Low';
  if(!t?.review){issues.push(level+'：'+(t?'待審。':'未測。'));continue;}
  const r=t.review;issues.push('**'+level+'**　'+r.repair+'。'+r.previous+'\n\n新增可反證事項：'+r.new_error+'\n\n核心回應：'+r.core+'\n\n來源待核實情況：'+r.source);
 }
}
const medium=byLevel('medium');
for(const level of ['low','medium']){
 const ts=byLevel(level).filter(t=>t.review);
 if(!ts.length)continue;
 const counts=new Map();for(const {review:r} of ts)counts.set(r.repair,(counts.get(r.repair)??0)+1);
 summary.push('**'+level+' 原有問題**　'+[...counts].map(([label,n])=>label+' '+n+' 題').join('、')+'。',ts.map(t=>'- '+t.id+'　'+t.review.previous+(t.review.new_error==='未見。'?'':' 新增：'+t.review.new_error)).join('\n'));
}
for(const level of ['low','medium']){
 const run=data.runs[level];if(!run)continue;
 const timed=run.trials.filter(t=>Number.isFinite(t.local?.firstMs));
 summary.push('**'+level+' 連線與載入**　連線 '+sec(run.connection?.durations?.CONNECTING)+' 秒，LOADING 至 READY '+sec(run.connection?.durations?.LOADING)+' 秒。'+(timed.length?'單題首段範圍 '+sec(Math.min(...timed.map(t=>t.local.firstMs)))+'–'+sec(Math.max(...timed.map(t=>t.local.firstMs)))+' 秒。':'')+(run.stop_reason?' 停排原因：'+run.stop_reason+'。':''));
}
if(medium.length){
 const common=byLevel('low').filter(t=>t.local&&slot(t.id,'medium')?.local);
 const partners=common.map(t=>slot(t.id,'medium'));
 const pairedRows=[['Low',common],['Medium',partners]].map(([label,ts])=>{
  const stat=k=>median(ts.map(t=>t.stats?.[k]));
  return '| '+[label,ts.length,ms(ts,'firstMs'),ms(ts,'totalMs'),sec(stat('prefill_ms')),sec(stat('decode_ms')),stat('thinking_chars')??'未知',stat('visible_chars')??'未知'].join(' | ')+' |';
 });
 summary.push('## 共同已測題比較','僅納入兩組皆有終止紀錄的 '+common.map(t=>t.id).join('、')+'。各欄為逐題測值的中位數，瀏覽器與研究室分別計時。','| 組別 | 題數 | 本機首段秒 | 本機完整秒 | 引擎 Prefill 秒 | 引擎 Decode 秒 | Thinking 非空白字元 | 可見非空白字元 |\n|---|---:|---:|---:|---:|---:|---:|---:|\n'+pairedRows.join('\n'));
 const untested=data.case_ids.filter(id=>!slot(id,'medium'));
 if(untested.length)summary.push('Medium 未測：'+untested.join('、')+'。');
}
summary.push('## 判讀與限制',data.conclusion??'Medium 尚未測試，目前維持既有 Low，無法判定提高 Thinking 是否改善品質。','單次配對觀察，Medium 在第二次首段超過 15 秒的該題正常終止後停止排下一題。首段由瀏覽器送出到非空白文字首次寫入 DOM；連線及載入時間不計入單題。研究室選文 ID／原文若未提供則保留未知，回答自引標記不足以確認實際檢索結果。','[完整問答](thinking-full-qa.md) · [問題整理](thinking-issues.md) · [原始資料](raw.json)');
const qaDoc=full.join('\n\n')+'\n';for(const t of [...data.phase9.trials,...byLevel('low'),...medium])assert.ok(qaDoc.includes(quote(t.answer)),t.id);
await Promise.all([['thinking-full-qa.md',qaDoc],['thinking-issues.md',issues.join('\n\n')+'\n'],['thinking-summary.md',summary.join('\n\n')+'\n']].map(([n,s])=>writeFile(new URL(n,dir),s)));
