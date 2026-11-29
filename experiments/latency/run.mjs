import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdir, writeFile, rename } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { createApp } from '../../ai/server.mjs';
import { RemoteModelClient } from '../../ai/remote-client.mjs';
import { openEdge } from './edge.mjs';
import { summarize, markdown } from './summary.mjs';

const expected = process.argv[2];
const prepare = expected === '--prepare';
if (!prepare && !['gpt-oss:120b','qwen3.8-flash-next'].includes(expected))
  throw Error('請指定 gpt-oss:120b、qwen3.8-flash-next 或 --prepare');
const questions = {
  B1:'用一句話解釋 Best Fit 的選桌規則。',
  B2:'畫面中六人桌和八人桌各剩幾席？這一步應選哪張？',
  B3:'如果下一組一定有八人，現在把六人家庭排到八人桌會怎樣？改用 Best Fit 能保留什麼？',
  C1:'現在要替幾個人選桌？哪種容量先排除？',
  C2:'延續上一題，剩下兩種容量中應選哪個？為什麼？',
  C3:'如果剛才選了另一張，而下一組有八人，結果會怎麼變？'
};
const plan=Object.keys(questions).flatMap(name=>Array.from({length:name.startsWith('B')?3:1},(_,i)=>({name,repeat:i+1})));
const result={startedUTC:new Date().toISOString(),expected,model:null,questions,session:{},trials:[]};
let edge,server,client,current,connectionError;
const output=new URL('./results/'+expected.replace(/[^a-z0-9-]/gi,'-')+'-'+result.startedUTC.replace(/[:.]/g,'-')+'/',import.meta.url);
async function save() {
  if(prepare)return;
  await mkdir(output,{recursive:true});
  result.statistics=summarize(result.trials);
  for(const [file,body] of [['raw.json',JSON.stringify(result,null,2)],['report.md',markdown(result)]]){
    await writeFile(new URL(file+'.tmp',output),body+'\n');
    await rename(new URL(file+'.tmp',output),new URL(file,output));
  }
}
async function setupPage(origin,id) {
  const url=origin+'/?trial='+id;
  await edge.send('Page.navigate',{url});
  for(let i=0;i<200;i++){
    if(await edge.evaluate('location.href==='+JSON.stringify(url)+' && document.readyState==="complete" && !!document.querySelector("#restaurantPanel .extra-tab")'))break;
    await delay(50);
  }
  return edge.evaluate(`(()=>{
    const panel=document.querySelector('#restaurantPanel');
    panel.querySelector('.extra-tab').click();
    const lab=panel.querySelector('.extra-lab');
    lab.querySelector('[data-extra=next]').click();
    lab.querySelector('.ask-ai').click();
    const facts=lab.querySelector('.scene-cue').innerText;
    if(document.visibilityState!=='visible'||document.querySelector('#ai-sidebar').hidden || !facts.includes('六人桌剩 0 席') || !facts.includes('八人桌剩 2 席'))throw Error('固定測試畫面不符');
    return {title:lab.querySelector('h2').innerText,algorithm:lab.querySelector('.algorithm-current strong').innerText,step:facts,settings:lab.querySelector('[data-extra=policy]').selectedOptions[0].innerText};
  })()`);
}
// Runs inside the actual document. Use the formal submit button and observe its DOM.
async function browserTurn(id,question) {
  const form=document.querySelector('#ai-sidebar form');
  const log=document.querySelector('#ai-sidebar .ai-thread');
  const before=log.querySelectorAll('.assistant').length;
  const marks={id,documentTimeOrigin:performance.timeOrigin,submittedMs:null,domMs:null,frameMs:null,terminalMs:null,finish:null,error:null};
  let painted;
  const frame=new Promise(resolve=>painted=resolve);
  let terminal;
  const end=new Promise(resolve=>terminal=resolve);
  window.reportAiTiming=part=>{
    if(marks.terminalMs!==null)return;
    marks.terminalMs=performance.now();
    marks.finish=part.finish ?? null;
    marks.error=part.error ?? null;
    terminal();
  };
  const texts=()=>log.querySelectorAll('.assistant p');
  const content=()=>texts().length>before?texts()[before].textContent.replace(/\n〔(?:已達模型生成上限|回答未完成)〕$/u,''):'';
  const observer=new MutationObserver(()=>{
    if(marks.domMs!==null || !content().trim() || !texts()[before].getBoundingClientRect().width)return;
    marks.domMs=performance.now();
    requestAnimationFrame(()=>requestAnimationFrame(()=>{marks.frameMs=performance.now();painted();}));
  });
  observer.observe(log,{childList:true,subtree:true,characterData:true});
  form.addEventListener('submit',()=>{marks.submittedMs=performance.now();},{capture:true,once:true});
  try {
    const input=form.querySelector('textarea');
    input.value=question;input.dispatchEvent(new Event('input',{bubbles:true}));
    form.querySelector('button').click();
    await end;
    // done may precede both the DOM mutation callback and its next paint opportunity.
    await new Promise(resolve=>requestAnimationFrame(resolve));
    if(marks.domMs!==null)await frame;
    marks.answer=content();
    return marks;
  } finally {observer.disconnect();delete window.reportAiTiming;}
}
const diff=(end,start)=>end==null||start==null?null:end-start;
try {
  if(!prepare)process.loadEnvFile(fileURLToPath(new URL('../../.env',import.meta.url)));
  client=new RemoteModelClient({url:process.env.MODEL_SERVER_URL,key:process.env.MODEL_API_KEY,log:line=>{
    const [,state,model]=line.split(' ');
    if(state==='CONNECTING')result.session.connectingMs=performance.now();
    if(state==='READY'){
      result.session.readyMs=performance.now();result.model=model;
      result.session.connectToReadyMs=diff(result.session.readyMs,result.session.connectingMs);
    }
    if(state==='DISCONNECTED')connectionError=line;
    console.log(line);
  }});
  server=createApp({client,measureRequest:()=>current});
  server.listen(0,'127.0.0.1');await once(server,'listening');
  const origin='http://127.0.0.1:'+server.address().port;
  edge=await openEdge();result.edge=edge.version;result.node=process.version;
  result.scene=await setupPage(origin,'setup');
  if(prepare)console.log(JSON.stringify({scene:result.scene,questions},null,2));
  else {
    client.connect();
    while(['CONNECTING','LOADING'].includes(client.state))await delay(250);
    if(client.state!=='READY')throw Error(connectionError || '遠端尚未就緒');
    if(result.model!==expected && !(expected==='qwen3.8-flash-next' && result.model?.split(':')[0]===expected))throw Error('模型不符，本輪未送出問題');
    const firstPrompts=new Map();
    for(const {name,repeat} of plan){
      const id=name+'-'+repeat;
      if(name.startsWith('B')||name==='C1')assert.deepEqual(await setupPage(origin,id),result.scene);
      current={id};
      const front=await edge.evaluate('('+browserTurn.toString()+')('+JSON.stringify(id)+','+JSON.stringify(questions[name])+')');
      const back=current;current=null;
      const prompt=back.prompt ?? '';
      const row={id,case:name,repeat,model:result.model,question:questions[name],backend:back,frontend:front,
        promptChars:[...prompt].length,promptBytes:Buffer.byteLength(prompt),outputChars:[...front.answer].length,
        tokenCount:null,tokensPerSecond:null,success:front.finish!==null&&!front.error,complete:front.finish==='stop',
        latencyMs:{display:diff(front.frameMs,front.submittedMs),dom:diff(front.domMs,front.submittedMs),
          prompt:diff(back.promptReadyMs,back.receivedMs),remote:diff(back.firstDeltaMs,back.submittedMs),
          end:diff(front.terminalMs,front.submittedMs)}};
      result.trials.push(row);
      console.log(id,row.success?front.finish:front.error,'display ms',row.latencyMs.display,'chars',row.outputChars);
      await save();
      if(name.startsWith('B')&&prompt){
        if(firstPrompts.has(name))assert.equal(prompt,firstPrompts.get(name),'獨立重測的 prompt 不一致');
        firstPrompts.set(name,prompt);
      }
      if(client.state!=='READY')throw Error('Session 已中斷，停止且不重連');
    }
  }
} catch(error) {
  // Do not serialize credentials, network objects or CDP exception dumps in artifacts.
  result.runError=connectionError || (error instanceof assert.AssertionError?'固定輸入驗證失敗':String(error.message).split('\n')[0]);
  console.error(result.runError);process.exitCode=1;
} finally {
  client?.close();
  if(server){server.closeAllConnections();server.close();}
  if(edge)await edge.close();
  result.finishedUTC=new Date().toISOString();
  await save();
  if(!prepare)console.log(fileURLToPath(output));
}
