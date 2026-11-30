// Run "prepare" offline. Run low/medium only after the lab confirms that level.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdir,readFile,writeFile,rename} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';
import {openEdge} from './latency/edge.mjs';
import {RemoteModelClient} from '../ai/remote-client.mjs';
import {createApp} from '../ai/server.mjs';

const ids='T06 T08 T10 T11 T12 T16 T17 T18 T33 T35 T41'.split(' ');
const model='gpt-oss:120b';
const input=new URL('./latency/results/phase-9-2026-11-29T17-59-13-188Z/',import.meta.url);
const output=new URL('./latency/results/phase-10b/',import.meta.url);
const rawFile=new URL('raw.json',output);
const [archive,spec,qa]=await Promise.all(['raw.json','coverage-cases.md','coverage-full-qa.md'].map(f=>readFile(new URL(f,input),'utf8')));
const phase9=JSON.parse(archive);
const baseline=ids.map(id=>{
 const trial=phase9.trials.find(t=>t.id===id);
 assert.ok(trial&&spec.includes(trial.question)&&qa.includes(trial.answer),id);
 assert.equal(JSON.parse(trial.prompt.split('\n近期對話\n')[1].split('\n本次使用者提問\n')[0]).length,0);
 return trial;
});
const level=process.argv[2];
assert.ok(['prepare','preflight','low','medium'].includes(level));
await mkdir(output,{recursive:true});
let report;
try{report=JSON.parse(await readFile(rawFile,'utf8'));}
catch(error){if(error.code!=='ENOENT')throw error;
 report={model,threshold_ms:15000,case_ids:ids,phase9_source:new URL('raw.json',input).pathname.split('/experiments/').at(-1),
  phase9:{thinking:'low',setting_evidence:'Phase 9 正式配置紀錄',connection:phase9.connection,trials:baseline},runs:{low:null,medium:null}};
 await writeFile(rawFile,JSON.stringify(report,null,2)+'\n',{flag:'wx'});}
for(const [i,t] of report.phase9.trials.entries()){assert.equal(t.answer,baseline[i].answer);assert.equal(t.prompt,baseline[i].prompt);}
async function save(){const tmp=new URL('raw.tmp',output);await writeFile(tmp,JSON.stringify(report,null,2)+'\n');await rename(tmp,rawFile);}
if(level==='prepare'){console.log('11 Phase 9 cases, empty histories and verbatim answers verified.');process.exit(0);}
const offline=level==='preflight';
if(!offline){
 assert.equal(process.argv[3],'--lab-confirmed','記錄研究室確認後才可執行');
 assert.equal(report.runs[level],null,'此組已有紀錄，避免重送');
 if(level==='medium')assert.equal(report.runs.low?.trials.length,11,'須先完成 Low');
}
let client,server,edge,address,current,run;
let mismatch=false;
const observed={
 get status(){return client?.status??{state:'DISCONNECTED',durations:{}};},
 checkReady(){client.checkReady();},
 async *infer(prompt,signal,timing){
  assert.ok(current && current.prompt===null);
  current.prompt=prompt;
  if(prompt!==baseline.find(x=>x.id===current.id).prompt){mismatch=true;throw Error('Prompt differs from Phase 9');}
  for await(const p of client.infer(prompt,signal,timing)){
   if(p.event==='delta'){current.answer+=p.text;current.delta_count++;}
   else current.events.push({...p,backend_elapsed_ms:performance.now()-timing.receivedMs});
   yield p;
  }
 }
};
// Same controls as the Phase 9 acceptance script, with a fresh document per question.
function selectFrame(t){
 const [world,key]=t.demo.split('.');
 document.querySelector('#'+world+'Tab').click();
 const panel=document.querySelector('#'+world+'Panel');
 const extra=t.demo==='fastfood.fifo';
 const attr={buffet:'buffet',fastfood:'fast',factory:'fx',warehouse:'topic'}[world];
 panel.querySelector(extra?'.extra-tab':'[data-'+attr+'="'+key+'"]').click();
 const area=()=>panel.querySelector('.workspace:not([hidden]),.extra-lab:not([hidden])');
 const selector=extra?'[data-extra=policy]':{buffet:'#bfPolicy',fastfood:'#ffPolicy',warehouse:'[data-control=rule]'}[world];
 if(selector){const sel=area().querySelector(selector);if(sel.value!==t.policy){sel.value=t.policy;sel.dispatchEvent(new Event('change'));}}
 const next=extra?'[data-extra=next]':{buffet:'#bfNext',fastfood:'#ffNext',factory:'#fxNext',warehouse:'[data-control=next]'}[world];
 for(let i=0;i<t.step;i++)area().querySelector(next).click();
 area().querySelector('.ask-ai').click();
 return reportAiContext(world,area());
}
async function screenFor(t){
 await edge.send('Page.navigate',{url:address+'/?thinking-case='+t.id});
 let ready=false;
 for(let i=0;i<160&&!ready;i++){ready=await edge.evaluate('location.search==='+JSON.stringify('?thinking-case='+t.id)+' && document.readyState==="complete" && !!document.querySelector("#ai-sidebar")');if(!ready)await delay(75);}
 assert.ok(ready,t.id+' 網頁載入失敗');
 const screen=await edge.evaluate('('+selectFrame.toString()+')('+JSON.stringify({demo:t.demo,policy:t.policy,step:t.step})+')');
 assert.deepEqual(screen,t.screen,t.id+' 實際畫面應與 Phase 9 相符');return screen;
}
try{
 edge=await openEdge();
 server=createApp({client:observed,measureRequest:()=>({})});
 server.listen(0,'127.0.0.1');await once(server,'listening');address='http://127.0.0.1:'+server.address().port;
 if(offline){
  for(const t of baseline)await screenFor(t);
  console.log('11/11 live UI snapshots match Phase 9; no model connection or questions sent.');
 }else{
  process.loadEnvFile(fileURLToPath(new URL('../.env',import.meta.url)));
  run=report.runs[level]={thinking:level,setting_evidence:'研究室管理端經使用者確認',startedUTC:new Date().toISOString(),trials:[]};
  await save();
  client=new RemoteModelClient({url:process.env.MODEL_SERVER_URL,key:process.env.MODEL_API_KEY});
  client.connect();while(['CONNECTING','LOADING'].includes(client.state))await delay(250);
  assert.equal(client.state,'READY');assert.equal(client.status.model,model);run.connection=client.status;await save();
  for(const t of baseline){
   const screen=await screenFor(t);
   current={id:t.id,thinking:level,screen,question:t.question,prompt:null,answer:'',delta_count:0,events:[],retrieved_source_ids:null};
   run.trials.push(current);await save();
   await edge.evaluate('window.experimentEnd=null;window.reportAiTiming=(event,timing)=>{window.experimentEnd={event,timing}};document.querySelector("#ai-question").value='+JSON.stringify(t.question)+';document.querySelector("#ai-sidebar form").requestSubmit()');
   console.log('Submitted '+t.id);
   while(!await edge.evaluate('!!window.experimentEnd'))await delay(200);
   const {event,timing}=await edge.evaluate('window.experimentEnd');
   current.stats=event.stats??null;current.finish=event.finish??event.stats?.finish??null;current.error=event.error??null;current.local=timing;
   if(current.error)current.events.push({event:'error',error:current.error});
   await save();console.log('Finished '+t.id+' '+(current.finish??current.error)+' TTFT '+timing.firstMs);
   if(mismatch)throw Error('歷史或 Prompt 不同，已停止實驗');
   if(client.state!=='READY')throw Error('遠端連線中斷');
   if(current.stats?.context_tokens!=null&&current.stats.context_tokens!==4096)throw Error('研究室 Context 設定不同');
   if(level==='medium'&&run.trials.filter(x=>x.local?.firstMs>15000).length>=2){run.stop_reason='兩筆首段超過 15 秒';break;}
  }
 }
}catch(error){if(run)run.failure=error.message.split('\n')[0];console.error(error.message.split('\n')[0]);process.exitCode=1;}
finally{
 client?.close();if(server){server.closeAllConnections();await new Promise(r=>server.close(r));}await edge?.close();
 if(run){run.closed=client?.status;run.finishedUTC=new Date().toISOString();await save();}
}
