import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdir, readFile, rename, writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';
import {openEdge} from './latency/edge.mjs';
import {readEvents, RemoteModelClient} from '../ai/remote-client.mjs';
import {createApp} from '../ai/server.mjs';

const root=new URL('./latency/results/',import.meta.url);
const output=new URL('phase-10c/',root);
const load=async path=>JSON.parse(await readFile(new URL(path,root),'utf8'));
const older=await load('phase-9-2026-11-29T17-59-13-188Z/raw.json');
const low=(await load('phase-10b/raw.json')).runs.low.trials;
const originals='T06 T08 T10 T11 T12 T16 T17 T18 T33 T35 T41 T36'.split(' ');
const variants=[
 ['V01','T06','如果餐盤還剩四份餐點，每分鐘有兩人各取一份，但廚房製作一批要三分鐘，現在開始補菜能完全避免空盤嗎？','四份供兩分鐘，三分鐘才補好，依均勻消耗約有一分鐘缺口。'],
 ['V02','T08','如果兩個執行緒都想進入臨界區，A 先把 turn 設為 B，B 隨後把 turn 設為 A，按照標準 Peterson 演算法，誰應該先等待？','雙方 flag 為真，最後 turn=A。B 等待，A 可進入。'],
 ['V03','T11','大訂單因缺少必要食材而無法繼續備餐，員工先處理另一筆訂單。這是否足以證明使用 SRTF？','不可執行的工作不在就緒集合；改做可執行工作無法辨識 SRTF。'],
 ['V04','T19','倉庫有三個區域，空位分別為3、5、8格，現在要整批放入四個棧板。First Fit 會如何選擇？其他區域是否也可能合格？','依列出順序選第二區，放後剩一格。第三區也合格，放後會剩四格。']
];
const cases=[...originals.map(id=>[id,id]),...variants].map(([id,ref,q,expected])=>{
 const p9=older.trials.find(x=>x.id===ref);
 const prior=low.find(x=>x.id===id);
 if(originals.includes(id)&&id!=='T36')assert.ok(prior?.answer,id);
 if(prior){assert.equal(prior.prompt,p9.prompt);assert.deepEqual(prior.screen,p9.screen);}
 return {id,p9,prior,question:q??p9.question,expected:expected??p9.expected};
});
const live=process.argv[2]==='run';
assert.ok(live||process.argv[2]==='preflight','Specify preflight or run');
const report={model:'gpt-oss:120b',thinking:'low',knowledge_version:'phase-10c1-20261130-040202/patched',
 admin_confirmation:{at:'2026-11-30T04:16:00+08:00',thinking:'low',state:'IDLE',documents:114,changed:13,sha256_verified:114,source:'使用者轉述研究室管理端'},trials:[]};
async function put(name,data){
 const tmp=new URL(name+'.tmp',output);await writeFile(tmp,JSON.stringify(data,null,2)+'\n');await rename(tmp,new URL(name,output));
}
async function save(){
 await put('raw.json',report);
 await put('task-ids.json',{knowledge_version:report.knowledge_version,model:report.model,thinking:report.thinking,
  tasks:report.trials.map(t=>({id:t.id,task_id:t.task_id,submittedUTC:t.submittedUTC,finish:t.finish??null,documents:t.stats?.documents??null,retrieved_source_ids:null}))});
}
let edge,server,address,client,current,active,checked,audit,auditError,started=false;
const realFetch=globalThis.fetch;
// Observe a copy of the same HTTP response. Never persist headers or private reasoning.
async function auditStream(response,trial){
 for await(const {event,data} of readEvents(response.body,()=>{})){
  if(!['queued','start','stage','delta','done','error'].includes(event))continue;
  assert.ok(typeof data.task_id==='string'&&data.task_id.length);
  if(trial.task_id!==null)assert.equal(data.task_id,trial.task_id);
  trial.task_id=data.task_id;
  if(event==='done'||event==='error'){trial.upstream_terminal=event;return;}
 }
}
const observed={
 get status(){return client?.status??{state:'READY',model:report.model,durations:{}};},
 checkReady(){client?.checkReady();},
 async *infer(prompt,signal,timing){
  const t=current,c=active;
  assert.equal(t.prompt,null);t.prompt=prompt;
  const [sys,rest]=prompt.split('\n近期對話\n'), [history,body]=rest.split('\n本次使用者提問\n');
  const [refSys,refRest]=c.p9.prompt.split('\n近期對話\n');
  const reference=JSON.parse(refRest.split('\n本次使用者提問\n')[1]);
  assert.equal(sys,refSys);assert.deepEqual(JSON.parse(history),[]);
  assert.deepEqual(JSON.parse(body),{...reference,question:c.question});
  if(originals.includes(c.id))assert.equal(prompt,(c.prior??c.p9).prompt);
  checked=true;
  if(!live){yield {event:'done',finish:'stop'};return;}
  for await(const p of client.infer(prompt,signal,timing)){
   if(p.event==='delta')t.answer+=p.text;
   else t.events.push({...p,elapsed_ms:performance.now()-timing.receivedMs});
   yield p;
  }
 }
};
function selectFrame(s){
 const [world,key]=s.demonstration_id.split('.');
 document.querySelector('#'+world+'Tab').click();
 const panel=document.querySelector('#'+world+'Panel');
 const extra=s.demonstration_id==='fastfood.fifo';
 const attr={restaurant:'scene',buffet:'buffet',fastfood:'fast',factory:'fx',warehouse:'topic'}[world];
 panel.querySelector(extra?'.extra-tab':'[data-'+attr+'="'+key+'"]').click();
 const area=()=>panel.querySelector('.workspace:not([hidden]),.extra-lab:not([hidden])');
 const selector=extra?'[data-extra=policy]':{restaurant:'#policy',buffet:'#bfPolicy',fastfood:'#ffPolicy',warehouse:'[data-control=rule]'}[world];
 if(selector){const sel=area().querySelector(selector);if(sel.value!==s.policy){sel.value=s.policy;sel.dispatchEvent(new Event('change'));}}
 const next=extra?'[data-extra=next]':{restaurant:'#step',buffet:'#bfNext',fastfood:'#ffNext',factory:'#fxNext',warehouse:'[data-control=next]'}[world];
 for(let i=0;i<s.step_index;i++)area().querySelector(next).click();
 area().querySelector('.ask-ai').click();return reportAiContext(world,area());
}
async function waitFor(expression,deadline){
 const start=performance.now();
 while(!await edge.evaluate(expression)){if(performance.now()-start>deadline)throw Error('Browser event timeout');await delay(125);}
}
try{
 edge=await openEdge();
 server=createApp({client:observed,measureRequest:()=>({})});
 server.listen(0,'127.0.0.1');await once(server,'listening');address='http://127.0.0.1:'+server.address().port;
 if(live){
  await mkdir(output,{recursive:true});
  await writeFile(new URL('raw.json',output),JSON.stringify(report,null,2)+'\n',{flag:'wx'});started=true;
  process.loadEnvFile(fileURLToPath(new URL('../.env',import.meta.url)));
  const target=new URL('/api/inference',process.env.MODEL_SERVER_URL).href;
  globalThis.fetch=async(url,opts)=>{
   const res=await realFetch(url,opts);
   if(String(url)===target&&opts?.method==='POST'&&res.ok&&res.headers.get('content-type')?.includes('text/event-stream')){
    assert.ok(!audit);audit=auditStream(res.clone(),current).catch(()=>{auditError=true;});
   }
   return res;
  };
  client=new RemoteModelClient({url:process.env.MODEL_SERVER_URL,key:process.env.MODEL_API_KEY});
  client.connect();while(['CONNECTING','LOADING'].includes(client.state))await delay(200);
  assert.equal(client.state,'READY');assert.equal(client.status.model,report.model);report.connection=client.status;await save();
 }
 for(const c of cases){
  active=c;checked=false;audit=null;auditError=false;
  const loc='/?knowledge-case='+c.id;
  await edge.send('Page.navigate',{url:address+loc});
  await waitFor('location.pathname+location.search==='+JSON.stringify(loc)+' && document.readyState==="complete" && !!document.querySelector("#ai-sidebar")',20000);
  const screen=await edge.evaluate('('+selectFrame.toString()+')('+JSON.stringify(c.p9.screen)+')');
  assert.deepEqual(screen,c.p9.screen,c.id);
  current={id:c.id,baseline:c.prior?'Phase 10B Low':originals.includes(c.id)?'Phase 9':'變形題',screen,question:c.question,expected:c.expected,
   prompt:null,answer:'',events:[],thinking:'low',thinking_evidence:'研究室管理端確認',task_id:null,retrieved_source_ids:null,submittedUTC:new Date().toISOString()};
  if(live){report.trials.push(current);await save();}
  await edge.evaluate('window.experimentEnd=null;window.reportAiTiming=(event,timing)=>{window.experimentEnd={event,timing}};document.querySelector("#ai-question").value='+JSON.stringify(c.question)+';document.querySelector("#ai-sidebar form").requestSubmit()');
  await waitFor('!!window.experimentEnd',1200000);
  const {event,timing}=await edge.evaluate('window.experimentEnd');
  await audit;
  Object.assign(current,{local:timing,stats:event.stats??null,finish:event.finish??event.stats?.finish??null,error:event.error??null});
  if(live)await save();
  assert.ok(checked,'Prompt verification failed: '+c.id);
  if(live){
   assert.ok(!auditError && (!current.finish||current.upstream_terminal) && (current.error||current.task_id),'SSE audit failed: '+c.id);
   assert.equal(client.state,'READY');
   if(current.stats?.context_tokens!=null)assert.equal(current.stats.context_tokens,4096);
   console.log(c.id,current.finish??current.error,timing.firstMs,timing.totalMs);
  }
 }
 if(!live)console.log('16/16 sidebar submissions and screens verified offline; 12 verbatim baseline prompts, 4 question-only variants, all histories empty.');
}catch(err){console.error(err.message.split('\n')[0]);report.failure=err.message.split('\n')[0];process.exitCode=1;}
finally{
 client?.close();globalThis.fetch=realFetch;
 if(server){server.closeAllConnections();await new Promise(r=>server.close(r));}
 await edge?.close();
 if(started){report.closed=client?.status;report.finishedUTC=new Date().toISOString();await save();}
}
