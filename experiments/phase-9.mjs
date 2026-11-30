import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdir,writeFile,rename} from 'node:fs/promises';
import {setTimeout as delay} from 'node:timers/promises';
import {fileURLToPath} from 'node:url';
import {createApp} from '../ai/server.mjs';
import {RemoteModelClient} from '../ai/remote-client.mjs';
import {openEdge} from './latency/edge.mjs';
import {cases} from './phase-9-cases.mjs';

const output=new URL('./latency/results/phase-9-'+new Date().toISOString().replace(/[:.]/g,'-')+'/',import.meta.url);
await mkdir(output,{recursive:true});
console.log(fileURLToPath(output));
const stability=[
 ['S01','觀察單一連線、序列執行及正常關閉。'],['S02','核對 T43–45 歷史與模板輸入、額度及終止。'],
 ['S03','以本機測試檢查大輸入與生成限制，不向研究室灌入超長輸入。'],
 ['S04','本機替身檢查生成中切換展示、答案歸屬。'],['S05','本機替身檢查進行中斷線、清除會話與拒絕後續請求。'],
 ['S06','正式側欄提問，見問答案例。'],['S07','本機測試空白、無效問題。'],['S08','檢查零文件證據或本機零文件事件；未觀察到時保留未知。']
];
const spec='# Phase 9 測試案例與驗收依據\n\n每筆獨立問答重新載入網站以清空前端對話。多輪組各自從乾淨頁面開始。T45 在同一頁切換政策。步驟編號從 0 起算。T43.3 的新增七席桌視為可用，送出的問題保留使用者原句。\n\n展示與數值依據為 dist/restaurant.js、app.js、buffet-model.js、fastfood-model.js、factory-model.js、resource-model.js、extensions.js 及六份 dist/references 原設計 PDF。課堂題採標準 OS 定義。驗收採語意判斷，錯選資源、錯算、混淆實務與示意、杜撰來源均須記錄。\n\n'+cases.map(c=>'## '+c.id+'　'+c.category+'\n\n展示 '+c.demo+'，政策 '+c.policy+'，步驟 '+c.step+'。'+c.initial+'。\n\n提問：'+c.question+'\n\n驗收條件：'+c.expected).join('\n\n')+'\n\n## 系統穩定性\n\n'+stability.map(s=>'- '+s.join('　')).join('\n')+'\n';
await writeFile(new URL('coverage-cases.md',output),spec);
const report={startedUTC:new Date().toISOString(),requestedModel:'gpt-oss:120b',trials:[]};
async function save(){const tmp=new URL('raw.tmp',output);await writeFile(tmp,JSON.stringify(report,null,2)+'\n');await rename(tmp,new URL('raw.json',output));}
let edge,server,current,client,address;
const observation={
 get status(){return client.status;},checkReady(){client.checkReady();},
 async *infer(prompt,signal,timing){
  assert.equal(current.prompt,null);current.prompt=prompt;await save();
  for await(const p of client.infer(prompt,signal,timing)){
   if(p.event==='delta'){current.answer+=p.text;current.delta_count++;}
   else current.events.push({...p,backend_elapsed_ms:performance.now()-timing.receivedMs});
   yield p;
  }
 }
};
async function fresh(){
 await edge.send('Page.navigate',{url:address+'/?coverage='+Math.random()});
 for(let i=0;i<150;i++){if(await edge.evaluate('document.readyState==="complete" && !!document.querySelector("#ai-sidebar") && !window.phase9PageUsed')){await edge.evaluate('window.phase9PageUsed=true');return;}await delay(75);}
 throw Error('正式側欄載入逾時');
}
function selectFrame(c,mode){
 const [world,key]=c.demo.split('.');
 const panel=document.querySelector('#'+world+'Panel');
 const extra=c.demo==='fastfood.fifo'||c.demo==='restaurant.fit';
 const attr={restaurant:'scene',buffet:'buffet',fastfood:'fast',factory:'fx',warehouse:'topic',irrigation:'topic'}[world];
 if(mode==='fresh'){
  document.querySelector('#'+world+'Tab').click();
  panel.querySelector(extra?'.extra-tab':'[data-'+attr+'="'+key+'"]').click();
 }
 const area=()=>panel.querySelector('.workspace:not([hidden]),.extra-lab:not([hidden])');
 if(mode!=='keep'){
  const selector=extra?'[data-extra=policy]':{restaurant:'#policy',buffet:'#bfPolicy',fastfood:'#ffPolicy',warehouse:'[data-control=rule]',irrigation:'[data-control=rule]'}[world];
  if(selector){const select=area().querySelector(selector);if(select.value!==c.policy){select.value=c.policy;select.dispatchEvent(new Event('change'));}}
  const next=extra?'[data-extra=next]':{restaurant:'#step',buffet:'#bfNext',fastfood:'#ffNext',factory:'#fxNext',warehouse:'[data-control=next]',irrigation:'[data-control=next]'}[world];
  for(let i=0;i<c.step;i++)area().querySelector(next).click();
 }
 if(document.querySelector('#ai-sidebar').hidden)area().querySelector('.ask-ai').click();
 return reportAiContext(world,area());
}
async function setup(c,mode){
 if(mode==='fresh')await fresh();
 const state=await edge.evaluate('('+selectFrame.toString()+')('+JSON.stringify(c)+','+JSON.stringify(mode)+')');
 assert.deepEqual([state.demonstration_id,state.policy,state.step_index],[c.demo,c.policy,c.step],c.id);
 return state;
}
function mode(c){return c.id==='T45.2'?'switch':!c.id.includes('.')||c.id.endsWith('.1')?'fresh':'keep';}
async function capture(c){const {data}=await edge.send('Page.captureScreenshot',{format:'png'});await writeFile(new URL(c.id+'.png',output),Buffer.from(data,'base64'));c.screenshot=c.id+'.png';}
try{
 process.loadEnvFile(fileURLToPath(new URL('../.env',import.meta.url)));
 client=new RemoteModelClient({url:process.env.MODEL_SERVER_URL,key:process.env.MODEL_API_KEY});
 edge=await openEdge(); server=createApp({client:observation,measureRequest:()=>({})});
 server.listen(0,'127.0.0.1');await once(server,'listening');address='http://127.0.0.1:'+server.address().port;
 // Exercise every distinct UI setup before taking the exclusive research session.
 for(const c of cases.slice(0,23))await setup(c,'fresh');
 await setup(cases[49],'fresh');await setup(cases[50],'switch');
 console.log('UI preflight OK');
 client.connect();while(['CONNECTING','LOADING'].includes(client.state))await delay(300);
 report.connection=client.status;assert.equal(client.state,'READY','未取得 READY');assert.equal(client.status.model,report.requestedModel);
 await save();
 for(const c of cases){
  const screen=await setup(c,mode(c));current={...c,screen,prompt:null,answer:'',events:[],delta_count:0,retrieved_source_ids:null};report.trials.push(current);
  await edge.evaluate('window.phase9End=null;window.reportAiTiming=(event,timing)=>{window.phase9End={event,timing}};document.querySelector("#ai-question").value='+JSON.stringify(c.question)+';document.querySelector("#ai-sidebar form").requestSubmit()');
  console.log('Submitted '+c.id);
  while(!await edge.evaluate('!!window.phase9End'))await delay(300);
  const {event,timing}=await edge.evaluate('window.phase9End');
  current.local=timing;current.stats=event.stats??null;current.finish=event.finish??event.stats?.finish??null;
  current.error=event.error??null;if(event.event==='error')current.events.push({event:'error',error:current.error});
  if(['T01','T16','T45.2'].includes(c.id)||current.error)await capture(current);
  await save();console.log('Finished '+c.id+' '+(current.finish??current.error));
  if(client.state!=='READY')throw Error('研究室連線已中斷');
 }
}catch(e){report.failure=e.message.split('\n')[0];console.error(report.failure);process.exitCode=1;}
finally{
 client?.close();report.closed=client?.status; if(server){server.closeAllConnections();await new Promise(r=>server.close(r));}
 await edge?.close();report.finishedUTC=new Date().toISOString();await save();
}
