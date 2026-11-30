// Local S04/S07 fixture; no lab credentials or model connection.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {setTimeout as delay} from 'node:timers/promises';
import {createApp} from '../ai/server.mjs';
import {openEdge} from './latency/edge.mjs';
let release, calls=0;
const client={status:{state:'READY',model:'fixture',durations:{}},checkReady(){},
 async *infer(){
  calls++;yield {event:'delta',text:'出發頁之'};
  await new Promise(resolve=>{release=resolve;});
  yield {event:'delta',text:'測試答案'};yield {event:'done',finish:'stop'};
 }};
const app=createApp({client});app.listen(0,'127.0.0.1');await once(app,'listening');
const origin='http://127.0.0.1:'+app.address().port;
let edge;
try{
 for(const question of ['   ',null,'甲'.repeat(2001)]){
  const res=await fetch(origin+'/api/ask',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({world:'restaurant',question})});
  assert.equal(res.status,400);
 }
 edge=await openEdge();const ev=edge.evaluate;
 const wait=async(expr)=>{for(let i=0;i<120;i++){if(await ev(expr))return;await delay(50);}throw Error('UI fixture timeout '+expr);};
 await edge.send('Page.navigate',{url:origin});await wait('document.querySelector("#ai-sidebar")');
 const click=selector=>ev('document.querySelector('+JSON.stringify(selector)+').click()');
 await click('#restaurantPanel [data-scene="0"]');await click('#restaurantPanel .ask-ai');
 const submit=q=>ev('document.querySelector("#ai-question").value='+JSON.stringify(q)+';document.querySelector("#ai-sidebar form").requestSubmit()');
 await submit('   ');assert.equal(calls,0);console.log('S07 OK: UI whitespace suppressed; three invalid API inputs rejected before inference');
 await submit('原展示對話');await wait('document.querySelector(".ai-answer")?.textContent.includes("出發頁")');
 await click('#restaurantPanel [data-scene="1"]');await click('#buffetTab');await click('#buffetPanel [data-buffet="supply"]');
 await wait('!document.querySelector(".ai-thread").textContent.includes("原展示對話")');
 release();await delay(150);
 assert.ok(!await ev('document.querySelector(".ai-thread").textContent.includes("測試答案")'));
 await click('#restaurantTab');await click('#restaurantPanel [data-scene="0"]');
 await wait('document.querySelector(".ai-answer")?.textContent.includes("出發頁之測試答案")');
 assert.equal(calls,1);console.log('S04 OK: switched demonstration and world mid-stream; complete turn remained in original restaurant conversation');
} finally {release?.();await edge?.close();app.closeAllConnections();await new Promise(r=>app.close(r));}
