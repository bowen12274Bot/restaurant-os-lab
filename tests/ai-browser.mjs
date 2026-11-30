// Run with Node 22+ and Edge. Only the local fixture is used.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {setTimeout as delay} from 'node:timers/promises';
import {createApp} from '../ai/server.mjs';
import {ModelError} from '../ai/remote-client.mjs';
import {openEdge} from '../experiments/latency/edge.mjs';

const prompts=[];
let gate, state='DISCONNECTED', attempted=false;
const client={
  get status(){return {state,attempted,model:state==='READY'?'fixture':'',durations:{CONNECTING:450,LOADING:2100}};},
  checkReady(){if(state!=='READY') throw new ModelError('not_ready',503);},
  async *infer(prompt){
    prompts.push(prompt);
    if (prompt.includes('"question":"測試中斷"')) {
      yield {event:'delta',text:'部分內容\n\n```js\n'};
      yield {event:'delta',text:'unclosed('};
      throw new ModelError('interrupted');
    }
    if (prompt.includes('"question":"測試容量"')) {
      yield {event:'stage',stage:'preparation'};
      const failure=new ModelError('upstream');
      failure.stats={input_tokens:4090,documents:1,task_ms:84};
      throw failure;
    }
    if (prompt.includes('"question":"測試串流"')) {
      yield {event:'queued',position:2};
      await new Promise(resolve=>{gate=resolve;});
      yield {event:'start'};
      yield {event:'delta',text:'  '};
      await new Promise(resolve=>{gate=resolve;});
      for(const stage of ['retrieval','preparation','model_processing','thinking','generating']) {
        yield {event:'stage',stage};
        await new Promise(resolve=>{gate=resolve;});
      }
      yield {event:'delta',text:'**候'};
      await new Promise(resolve=>{gate=resolve;});
      yield {event:'delta',text:'位**與 *順序*\n\n- 先登記\n- `FCFS`\n\n1. 入座\n\n| A | B |\n|---'};
      await new Promise(resolve=>{gate=resolve;});
      yield {event:'delta',text:'|---|\n| 0 | false |\n'};
      await new Promise(resolve=>{gate=resolve;});
      yield {event:'delta',text:'| 二 | 三 |\n\n```html\n<img src=x onerror=alert(1)>'};
      await new Promise(resolve=>{gate=resolve;});
      yield {event:'delta',text:'\n```\n\n截斷前最後一段'};
      yield {event:'done',finish:'length',stats:{model:'fixture',generated_tokens:32,documents:0,decode_ms:900,finish:'length'}};return;
    }
    yield {event:'delta',text:'本機測試回答。'};
    yield {event:'done',finish:'stop'};
  }
};
const server=createApp({client});
server.listen(0,'127.0.0.1');
await once(server,'listening');
let edge;
try {
  edge=await openEdge();
  const ev=edge.evaluate;
  const wait=async(expr)=>{
    for(let i=0;i<150;i++){if(await ev(expr)) return;await delay(40);}
    throw Error('Timeout: '+expr);
  };
  const has=(s,t)=>'document.querySelector('+JSON.stringify(s)+')?.textContent.includes('+JSON.stringify(t)+')';
  const currentCaption='.ai-message.assistant:last-child .ai-caption';
  const click=s=>ev('document.querySelector('+JSON.stringify(s)+').click()');
  const ask=async(q,finish=true)=>{
    await ev('document.querySelector("#ai-question").value='+JSON.stringify(q)+';document.querySelector("#ai-sidebar form").requestSubmit()');
    if(finish) await wait('!document.querySelector("#ai-sidebar form button").disabled');
  };
  await edge.send('Page.navigate',{url:'http://127.0.0.1:'+server.address().port});
  await wait('document.readyState==="complete" && document.querySelector("#ai-sidebar")');
  await click('#restaurantPanel .ask-ai');
  function checkMarkdown(){
    const body=document.createElement('div');
    const source=[
      '## 標題','', '> **引文**', '', '1. 外層','   - 內層','', '---','',
      '| 左 | 右 |','|:---|---:|','| a\\|b | `a|b` |',
      '| **<iframe srcdoc=x>** | <br><img src=x onerror=alert(1)> |',
      '| <script>alert(1)</script> | <a href="javascript:alert(1)">x</a> |',
      '', '\\[','a_{left} + b_{right}','\\]'
    ].join('\n');
    renderAiMarkdown(body,source);
    return {unsafe:!!body.querySelector('script,img,a,iframe,[onerror],[srcdoc]'),
      cells:[...body.querySelector('tbody tr').cells].map(c=>c.textContent),
      literal:body.textContent.includes('<img src=x onerror=alert(1)>'),
      formula:body.textContent.includes('a_{left} + b_{right}'),
      structure:['h2','blockquote strong','ol > li > ul','hr','table th[scope=col]','td br'].every(s=>body.querySelector(s))};
  }
  assert.deepEqual(await ev('('+checkMarkdown.toString()+')()'),{unsafe:false,cells:['a|b','a|b'],literal:true,formula:true,structure:true});
  for(const [next,label] of [['DISCONNECTED','尚未連線'],['CONNECTING','連線中'],['LOADING','模型載入中'],['READY','模型已就緒']]){
    state=next;attempted=next!=='DISCONNECTED';
    await wait(has('.ai-service',label));
  }
  const demos={
    restaurant:['scene',['0','1','2','3','fit']],
    buffet:['buffet',['supply','jobs','tongs']],
    fastfood:['fast',['fcfs','sjf','srtf','aging','fifo']],
    factory:['fx',['unsafe','serial','avoid','buffer']],
    warehouse:['topic',['manual','fit','dispatch']],
    irrigation:['topic',['rotation','weighted','urgent']]
  };
  function decode(prompt){return JSON.parse(prompt.split('\n本次使用者提問\n')[1]);}
  const history=()=>JSON.parse(prompts.at(-1).split('\n近期對話\n')[1].split('\n本次使用者提問\n')[0]);
  let example;
  for(const [world,[attr,keys]] of Object.entries(demos)){
    await click('#'+world+'Tab');
    for(const key of keys){
      const extra=world==='restaurant'&&key==='fit'||world==='fastfood'&&key==='fifo';
      await click('#'+world+'Panel '+(extra?'.extra-tab':'[data-'+attr+'="'+key+'"]'));
      if(world==='restaurant'&&key==='fit') await click('#restaurantPanel [data-extra=next]');
      await ask(world==='restaurant'&&key==='fit'?'六人家庭現在可以選哪張桌？':'這裡在示範什麼？');
      const prompt=prompts.at(-1);
      const {context}=decode(prompt);
      assert.equal(context.demonstration_id,world+'.'+key);
      assert.equal(context.scenario_id,world);
      assert.ok(context.policy && context.algorithm && context.title && Object.keys(context.facts).length);
      assert.deepEqual(history(),[]);
      assert.doesNotMatch(prompt,/先回答問題，再簡述理由|說明目前步驟與結果/);
      if(world==='restaurant' && key==='0'){
        const original=await ev("reportAiContext('restaurant',document.querySelector('#restaurantPanel .workspace')).facts");
        for(const [field,n,keys,labels] of [
          ['waiting',10,['id','size','registration','waited_minutes'],['組別','人數','登記時間','已等分鐘']],
          ['tables',8,['id','capacity','status','people'],['桌號','容量（席）','目前狀態','目前人數']]
        ]){
          const table=context.facts[field];
          assert.deepEqual(table.columns,labels);
          assert.equal(table.rows.length,n);
          assert.deepEqual(table.rows.map(row=>Object.fromEntries(keys.map((k,i)=>[k,row[i]]))),original[field]);
        }
      }
      if(world==='restaurant'&&key==='fit'){
        example=prompt;
        assert.equal(context.step_index,1);
        assert.equal(context.facts.selected_table,null);
        assert.deepEqual(context.facts.tables.columns,['桌號','容量（席）','目前可用','本組入座後餘席']);
        assert.deepEqual(context.facts.tables.rows,[['A',4,true,null],['B',6,true,0],['C',8,true,2]]);
        await ask('如果六人桌已經被占用了呢？');
        assert.equal(history().length,2);
        await ask('農田輪灌真的有使用作業系統的Round Robin演算法嗎？');
        assert.deepEqual(history(),[]);
        await ask('剛才的桌位分配與農田輪灌有什麼不同？');
        assert.equal(history().length,6);
        assert.ok(history().some(e=>e.content==='如果六人桌已經被占用了呢？'));
        await click('#restaurantPanel [data-extra=next]');
        await ask('選好了嗎？');
        assert.equal(history().length,6);
        const after=decode(prompts.at(-1)).context.facts;
        assert.equal(after.selected_table,'B');assert.deepEqual(after.tables.rows[1],['B',6,false,0]);
        await ev('const sel=document.querySelector("#restaurantPanel [data-extra=policy]");sel.value="any";sel.dispatchEvent(new Event("change"))');
        await ask('現在的規則呢？');assert.deepEqual(history(),[]);
      }
    }
  }
  await ask('測試串流',false);
  await wait(has(currentCaption,'排隊位置 2'));gate();
  await wait(has(currentCaption,'正在處理請求'));
  await delay(1100);
  assert.match(await ev('document.querySelector("'+currentCaption+'").textContent'),/00:0[1-9]/);
  gate();
  for(const label of ['正在檢索專題知識','正在準備模型輸入','正在處理模型請求','模型正在思考','正在生成回答']){
    await wait(has(currentCaption,label));gate();
  }
  await wait(has('.assistant:last-child .ai-answer','候'));
  assert.equal(await ev('document.querySelector(".assistant:last-child .ai-answer").textContent.trim()'),'**候');
  gate();
  await wait(has('.assistant:last-child .ai-answer ol','入座'));gate();
  await wait(has('.assistant:last-child .ai-answer tbody','false'));gate();
  await wait(has('.assistant:last-child .ai-answer pre code','<img'));
  assert.equal(await ev('document.querySelectorAll(".assistant:last-child tbody tr").length'),2);
  gate();
  await wait(has(currentCaption,'已達模型生成上限'));
  assert.ok(await ev(has('.assistant:last-child .ai-answer','截斷前最後一段')));
  assert.ok(await ev(`(()=>{const a=document.querySelector('.assistant:last-child .ai-answer');return ['strong','em','li code','ol','ul','pre code'].every(s=>a.querySelector(s)) && !a.querySelector('img') && a.textContent.includes('<img');})()`));
  const detail='.assistant:last-child details';
  assert.equal(await ev('document.querySelector("'+detail+'").open'),false);
  await click(detail+' summary');
  assert.ok(await ev('document.querySelector("'+detail+'").open'));
  const info=await ev('document.querySelector("'+detail+'").textContent');
  assert.match(info,/採用文件數　0/);assert.match(info,/原生 Decode　900 ms/);assert.doesNotMatch(info,/原生 Prefill/);
  const caption=()=>ev('document.querySelector("'+currentCaption+'").textContent');
  const good=await caption();assert.match(good,/首段.*總耗時/);
  const [first,total]=[...good.matchAll(/([\d.]+) 秒/g)].map(m=>Number(m[1]));
  assert.ok(first>=1 && total>=first);
  await delay(1100);assert.equal(await caption(),good);
  await ask('測試中斷');
  await wait(has(currentCaption,'回答失敗'));
  assert.equal(await ev('document.querySelector(".assistant:last-child pre code").textContent'),'unclosed(');
  const failure=await caption();await delay(1100);assert.equal(await caption(),failure);
  await ask('測試容量');await wait(has(detail,'模板化輸入（tokens）　4090'));
  await ask('上一題呢？');
  assert.doesNotMatch(JSON.stringify(history()),/測試中斷|測試容量|部分內容|已達模型生成上限|generated_tokens|正在檢索/);
  state='DISCONNECTED';
  await wait(has('.ai-service','模型連線中斷'));
  console.log('PASS: 23 identifiers and live submissions, Best Fit allocation, history, safe streaming Markdown, service states, queue, timers, failure and disclosure.');
  if(process.argv.includes('--example')) console.log(JSON.stringify({prompt:example}));
} finally {
  gate?.();
  await edge?.close();server.closeAllConnections();
  await new Promise(resolve=>server.close(resolve));
}
