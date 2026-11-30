import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {setTimeout as delay} from 'node:timers/promises';
import {openEdge} from './latency/edge.mjs';
import {createApp} from '../ai/server.mjs';

const before=process.argv.includes('--before');
const root=new URL('./latency/results/',import.meta.url);
const out=new URL('phase-11a/',root);
const load=async dir=>JSON.parse(await readFile(new URL(dir+'/raw.json',root),'utf8'));
const archives=await Promise.all(['phase-9-2026-11-29T17-59-13-188Z','phase-10b','phase-10c'].map(load));
const sets=[archives[0].trials,archives[1].runs.low.trials,archives[2].trials];
const cases=[
 [0,'T08','buffet','[data-buffet=tongs]',1366,768,'table'],
 [1,'T10','fastfood','[data-fast=sjf]',1280,625,'table'],
 [1,'T12','fastfood','[data-fast=aging]',1366,768],
 [2,'V02','buffet','[data-buffet=tongs]',1280,625],
 [2,'T33','factory','[data-fx=avoid]',1366,768]
];
let current;
const client={status:{state:'READY',model:'本機重播',durations:{}},checkReady(){},
 async *infer(){const text=current.answer;
  for(let i=0;i<text.length;i+=19){yield {event:'delta',text:text.slice(i,i+19)};await delay(8);}
  yield {event:'done',finish:'stop',stats:{model:'本機重播',finish:'stop'}};
 }};
const app=createApp({client});app.listen(0,'127.0.0.1');await once(app,'listening');
await mkdir(out,{recursive:true});
let edge;
try{
 edge=await openEdge();
 const ev=edge.evaluate;
 async function wait(expr){for(let i=0;i<300;i++){if(await ev(expr))return;await delay(30);}throw Error(expr);}
 for(const [set,id,world,selector,width,height,capture] of cases){
  if(before&&!capture)continue;
  current=sets[set].find(t=>t.id===id);
  await edge.send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
  await edge.send('Page.navigate',{url:'http://127.0.0.1:'+app.address().port+'/?case='+id});
  await wait('location.search==='+JSON.stringify('?case='+id)+' && document.readyState==="complete" && !!document.querySelector("#ai-sidebar")');
  await ev('document.querySelector("#'+world+'Tab").click();document.querySelector("#'+world+'Panel '+selector+'").click();document.querySelector("#'+world+'Panel .ask-ai").click()');
  const bounds='JSON.stringify([document.querySelector("main"),document.querySelector("#ai-sidebar")].map(e=>e.getBoundingClientRect().toJSON()))';
  const geometry=await ev(bounds);
  await ev('window.captured="";const original=renderAiMarkdown;renderAiMarkdown=(node,text)=>{captured=text;original(node,text)};document.querySelector("#ai-question").value='+JSON.stringify(current.question)+';document.querySelector("#ai-sidebar form").requestSubmit()');
  await wait('document.querySelector("#ai-sidebar form button").disabled && !!document.querySelector(".ai-answer")?.textContent.trim()');
  await wait('!document.querySelector("#ai-sidebar form button").disabled');
  assert.equal(await ev('captured'),current.answer,id+' verbatim final render');
  assert.equal(await ev(bounds),geometry);
  if(!before){
   // Compare all words and numbers in order, independently of DOM structure
   // and Markdown punctuation. List markers and fence info are presentation.
   const payload=text=>text.replace(/[^\p{L}\p{N}]/gu,'');
   const expected=current.answer.replace(/^\s*(?:`{3,}|~{3,})[^\n]*$/gm,'')
    .replace(/^\s*\d+[.)]\s+/gm,'').replace(/<br\s*\/?>/gi,'');
   assert.equal(payload(await ev('document.querySelector(".ai-answer").textContent')),payload(expected),id+' visible text');
   assert.ok(await ev('document.documentElement.scrollWidth<=innerWidth && document.querySelector(".ai-thread").scrollWidth<=document.querySelector(".ai-thread").clientWidth+1'),id+' horizontal overflow');
   for(const s of ({T08:['table thead th','tbody td strong'],T10:['table','ol','strong'],T12:['h3','ol','ul','code'],V02:['pre code','ol','strong'],T33:['table','blockquote','hr','h3']}[id])){
    assert.ok(await ev('!!document.querySelector(".ai-answer '+s+'")'),id+' '+s);
   }
   if(id==='T08')assert.ok(await ev('Array.from(document.querySelectorAll(".ai-table")).some(el=>el.scrollWidth>el.clientWidth)'),id+' wide table scroll');
  }
  if(capture){
   await ev('(()=>{const log=document.querySelector(".ai-thread"),ans=document.querySelector(".ai-answer"),item=ans.querySelector("table") || [...ans.children].find(e=>e.textContent.trimStart().startsWith("|"));if(!item)throw Error("Table not found");log.scrollTop+=item.getBoundingClientRect().top-log.getBoundingClientRect().top-32;})()');
   const {data}=await edge.send('Page.captureScreenshot',{format:'png'});
   await writeFile(new URL(id+'-'+width+'x'+height+'-'+(before?'before':'after')+'.png',out),Buffer.from(data,'base64'),{flag:before?'wx':'w'});
  }
  console.log(id,width,height,before?'before':'after','OK');
 }
}finally{await edge?.close();app.closeAllConnections();await new Promise(resolve=>app.close(resolve));}
