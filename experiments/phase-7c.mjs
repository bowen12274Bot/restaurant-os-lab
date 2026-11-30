// Four real questions through the report UI. Run explicitly, once per acceptance.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdir,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';
import {createApp} from '../ai/server.mjs';
import {RemoteModelClient} from '../ai/remote-client.mjs';
import {openEdge} from './latency/edge.mjs';

const questions=[
  ['A','候位時FCFS依什麼順序安排？'],
  ['B','為什麼要選六人桌？現在六人桌是不是已經客滿了？'],
  ['C','如果六人桌已經被占用了呢？'],
  ['D','農田輪灌真的有使用作業系統的Round Robin演算法嗎？']
];
process.loadEnvFile(fileURLToPath(new URL('../.env',import.meta.url)));
const output=new URL('./latency/results/phase-7c-'+new Date().toISOString().replace(/[:.]/g,'-')+'/',import.meta.url);
await mkdir(output,{recursive:true});
const report={startedUTC:new Date().toISOString(),trials:[]};
const save=()=>writeFile(new URL('raw.json',output),JSON.stringify(report,null,2)+'\n');
let edge,server,current;
const client=new RemoteModelClient({url:process.env.MODEL_SERVER_URL,key:process.env.MODEL_API_KEY});
const observed={
  get status(){return client.status;},
  checkReady(){client.checkReady();},
  async *infer(prompt,signal,timing){
    current.prompt=prompt;
    for await(const part of client.infer(prompt,signal,timing)){
      if(part.event==='delta') current.answer+=part.text;
      else current.events.push({...part,backend_elapsed_ms:performance.now()-timing.receivedMs});
      yield part;
    }
  }
};
async function capture(name){
  const {data}=await edge.send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
  await writeFile(new URL(name,output),Buffer.from(data,'base64'));
}
try{
  edge=await openEdge();
  server=createApp({client:observed,measureRequest:()=>({})});
  server.listen(0,'127.0.0.1');await once(server,'listening');
  await edge.send('Page.navigate',{url:'http://127.0.0.1:'+server.address().port});
  for(let i=0;i<120&&!await edge.evaluate('document.readyState==="complete" && !!document.querySelector("#ai-sidebar")');i++)await delay(100);
  await edge.evaluate('document.querySelector("#restaurantPanel [data-scene]").click()');
  client.connect();
  while(['CONNECTING','LOADING'].includes(client.state))await delay(250);
  if(client.state!=='READY')throw Error('未取得 READY，未送出驗收問題');
  report.connection=client.status;
  assert.equal(report.connection.model.split(':')[0],'qwen3.8-flash-next','指定模型不符');
  await edge.evaluate('document.querySelector("#restaurantPanel .ask-ai").click()');
  for(const [id,question] of questions){
    if(id==='B')await edge.evaluate('document.querySelector("#restaurantPanel .extra-tab").click();document.querySelector("#restaurantPanel [data-extra=next]").click()');
    const state=await edge.evaluate(`reportAiContext('restaurant',document.querySelector('#restaurantPanel .workspace:not([hidden]),#restaurantPanel .extra-lab:not([hidden])'))`);
    assert.equal(state.demonstration_id,id==='A'?'restaurant.0':'restaurant.fit');
    assert.equal(state.policy,id==='A'?'fcfs':'best');assert.equal(state.step_index,id==='A'?0:1);
    current={id,question,demonstration_id:state.demonstration_id,policy:state.policy,step_index:state.step_index,answer:'',events:[],screenshots:[]};
    report.trials.push(current);
    const submit=String(function(question){
      window.acceptanceEnd=null;
      window.reportAiTiming=(event,timing)=>{window.acceptanceEnd={event,timing};};
      document.querySelector('#ai-question').value=question;
      document.querySelector('#ai-sidebar form').requestSubmit();
    });
    await edge.evaluate('('+submit+')('+JSON.stringify(question)+')');
    console.log('Submitted '+id);
    if(id==='A'){await capture('A-waiting.png');current.screenshots.push('A-waiting.png');}
    while(await edge.evaluate('document.querySelector("#ai-sidebar form button").disabled')){
      if(id==='A' && !current.screenshots.includes('A-generating.png') &&
        await edge.evaluate('document.querySelector(".assistant:last-child .ai-caption").textContent.includes("正在生成回答") && !!document.querySelector(".assistant:last-child .ai-answer").textContent.trim()')){
        await capture('A-generating.png');current.screenshots.push('A-generating.png');
      }
      await delay(120);
    }
    const {event,timing}=await edge.evaluate('window.acceptanceEnd');
    current.local=timing;current.stats=event.stats??null;
    current.finish=event.finish??event.stats?.finish??null;current.error=event.error??null;
    if(event.event==='error')current.events.push({event:'error',error:event.error,stats:event.stats});
    current.displayed_answer=await edge.evaluate('document.querySelector(".assistant:last-child .ai-answer").innerText');
    await edge.evaluate('document.querySelector(".assistant:last-child .ai-details summary").scrollIntoView({block:"nearest"})');
    await capture(id+'.png');current.screenshots.push(id+'.png');
    await save();
    console.log('Finished '+id+' '+(current.finish??current.error));
    if(client.state!=='READY')throw Error('連線已中斷，未重試');
  }
} catch(error){
  report.failure=String(error.message).split('\n')[0];process.exitCode=1;console.error(report.failure);
} finally{
  client.close();
  if(server){server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
  await edge?.close();report.finishedUTC=new Date().toISOString();await save();
  console.log(fileURLToPath(output));
}
