import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { WebSocketServer } from 'ws';
import { createApp } from '../ai/server.mjs';
import { RemoteModelClient, readEvents } from '../ai/remote-client.mjs';
import { modelContext, relevantHistory } from '../ai/prompt-context.mjs';

test('prompt tables preserve missing fields, nulls, false, zero and ordering',()=>{
  const mixed=[{id:'A',reserved:true},{id:'B'},{id:'C',reserved:null}];
  const rows=Array.from({length:5},(_,i)=>({id:i,available:false,current:null,remaining:0}));
  const context={facts:{mixed,rows,empty:[],flags:[false,false]}};
  const result=modelContext(context);
  assert.deepEqual(result.facts.mixed,mixed);
  assert.deepEqual(result.facts.empty,[]);
  assert.deepEqual(result.facts.flags,[false,false]);
  assert.deepEqual(result.facts.rows.columns,['id','available','current','remaining']);
  assert.deepEqual(result.facts.rows.rows,rows.map(row=>Object.values(row)));
  assert.equal(context.facts.rows,rows);
});

test('history only drops clearly unrelated topic premises',()=>{
  const history=[{role:'user',content:'這張桌位呢？'},{role:'assistant',content:'B 桌可用。'}];
  for(const q of ['換成 Round Robin 呢？','農田輪灌呢？','農田輪灌也是這樣使用的嗎？','剛才的桌位分配與農田輪灌有什麼不同？'])
    assert.deepEqual(relevantHistory('restaurant',q,history),history);
  const q='農田輪灌真的有使用作業系統的Round Robin演算法嗎？';
  assert.deepEqual(relevantHistory('restaurant',q,history),[]);
  const related=[{role:'user',content:'水源的例子呢？'},{role:'assistant',content:'農田輪灌是類比。'}];
  assert.deepEqual(relevantHistory('restaurant',q,[...history,...related]),related);
});

async function listen(server) {
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  return 'http://127.0.0.1:'+server.address().port;
}

async function fixture(t, options = {}) {
  const key = 'fixture-key', sid = 'fixture-session';
  const posts = [], logs = [], upgrades = [];
  const requests = [];
  const remote = http.createServer(async (req,res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    posts.push({url:req.url,headers:req.headers,body:JSON.parse(Buffer.concat(chunks))});
    requests.push(res);
    remote.emit('inference',res);
  });
  const sockets = new WebSocketServer({server:remote,path:'/ws'});
  sockets.on('connection',(_ws,req) => upgrades.push(req.headers));
  const url = await listen(remote);
  const client = new RemoteModelClient({url,key,log:text => logs.push(text),...options});
  const app = createApp({client},options.retrieve);
  const origin = await listen(app);
  t.after(async () => {
    client.close();
    for (const ws of sockets.clients) ws.terminate();
    for (const res of requests) res.destroy();
    remote.closeAllConnections(); app.closeAllConnections();
    await Promise.all([sockets,remote,app].map(server => new Promise(resolve => server.close(resolve))));
    assert.ok(logs.every(line => !line.includes(key) && !line.includes(sid)));
  });
  const connected = once(sockets,'connection');
  client.connect(); client.connect();
  const [ws] = await connected;
  const send = msg => ws.send(JSON.stringify(msg));
  const ask = (values={},stream=true) => fetch(origin+'/api/ask',{method:'POST',
    headers:{'Content-Type':'application/json',Accept:stream?'application/x-ndjson':'application/json'},
    body:JSON.stringify({world:'restaurant',title:'選桌',step:'第二步',question:'選哪桌？',...values})});
  const waitState = async state => {
    for (let i=0;i<100 && client.state!==state;i++) await delay(5);
    assert.equal(client.state,state);
  };
  async function ready() {
    send({event:'session',session_id:sid}); send({event:'state',state:'LOADING',model:'test'});
    await waitState('LOADING');
    assert.equal((await ask()).status,503);
    send({event:'state',state:'READY',model:'test'}); await waitState('READY');
  }
  async function submit(values,stream) {
    const accepted = once(remote,'inference');
    const pending = ask(values,stream);
    const [res] = await accepted;
    return {res,pending};
  }
  return {client,ws,send,waitState,ready,ask,submit,origin,posts,logs,upgrades};
}
const headers = {'Content-Type':'text/event-stream; charset=utf-8'};
const frame = (event, data={}) => 'event: '+event+'\r\ndata: '+JSON.stringify({task_id:'t',...data})+'\r\n\r\n';

test('SSE preserves UTF-8, significant spaces, CR/LF variants and multiline data across byte boundaries',async () => {
  const raw = ': heartbeat\r\nevent: delta\rdata: {"text":\ndata: "　候位 "}\r\n\r\n';
  const events=[];
  for await (const item of readEvents([...Buffer.from(raw)].map(n=>Uint8Array.of(n)),()=>{})) events.push(item);
  assert.deepEqual(events,[{event:'delta',data:{text:'　候位 '}}]);
});

test('one authenticated session, real wire streaming, follow-up, length and graceful release',async t => {
  const f=await fixture(t);
  assert.equal(f.client.state,'CONNECTING');
  const status=async()=> (await fetch(f.origin+'/api/status')).json();
  assert.ok((await status()).durations.CONNECTING>=0);
  assert.equal((await f.ask()).status,503);
  assert.equal((await fetch(f.origin)).status,200);
  await f.ready();
  const loaded=await status();
  assert.equal(loaded.model,'test');
  assert.equal(loaded.state,'READY');
  assert.ok(loaded.durations.LOADING>=0);
  assert.deepEqual((await status()).durations,loaded.durations);
  assert.doesNotMatch(JSON.stringify(loaded),/fixture-key|fixture-session/);
  const pong=once(f.ws,'pong'); f.ws.ping('probe'); assert.equal((await pong)[0].toString(),'probe');
  const {res,pending}=await f.submit();
  res.writeHead(200,headers);
  res.write(frame('queued',{position:2})+': heartbeat\n\n'+frame('start')+frame('delta',{text:'一'}));
  const response=await pending;
  const reader=response.body.getReader();
  let received='';
  while (!received.includes('一')) received+=new TextDecoder().decode((await reader.read()).value);
  assert.match(received,/"position":2/); assert.doesNotMatch(received,/done/);
  res.end(frame('delta',{text:'二'})+frame('done',{finish:'length'}));
  for (;;) { const {value,done}=await reader.read(); if(done) break; received+=Buffer.from(value).toString(); }
  assert.match(received,/length/); assert.doesNotMatch(received,/fixture-key|fixture-session/);
  const next=await f.submit({history:[{role:'assistant',content:'一二'}],question:'為什麼？'},false);
  next.res.writeHead(200,headers).end(frame('delta',{text:'答'})+frame('done',{finish:'stop'}));
  assert.equal((await (await next.pending).json()).answer,'答');
  assert.equal(f.upgrades.length,1);
  assert.equal(f.upgrades[0].origin,undefined);
  assert.equal(f.upgrades[0].authorization,'Bearer fixture-key');
  for (const post of f.posts) {
    assert.equal(post.url,'/api/inference'); assert.equal(post.headers['x-session-id'],'fixture-session');
    assert.equal(post.headers.authorization,'Bearer fixture-key'); assert.deepEqual(Object.keys(post.body),['prompt']);
    assert.equal(post.headers['x-inference-telemetry'],'1');
    assert.match(post.body.prompt,/餐廳候位/); assert.match(post.body.prompt,/第二步/);
  }
  assert.match(f.posts[1].body.prompt,/一二/);
  const closed=once(f.ws,'close'); f.client.close(); assert.equal((await closed)[0],1000);
  assert.equal(f.client.state,'DISCONNECTED');
  assert.deepEqual((await status()).durations,loaded.durations);
});

test('byte limit, queue rejection, early EOF, SSE error and session revocation',async t => {
  const f=await fixture(t); await f.ready();
  await assert.rejects(async()=>{for await(const _ of f.client.infer('字'.repeat(5500),new AbortController().signal)){}},
    err=>err.status===413);
  assert.equal(f.posts.length,0);
  const denied=await f.submit(); denied.res.writeHead(429).end('{"error":"queue_full"}');
  assert.equal((await denied.pending).status,429);
  for(const tail of ['',frame('error',{reason:'model failure'})]){
    const run=await f.submit(); run.res.writeHead(200,headers).end(frame('delta',{text:'半'})+tail);
    const text=await (await run.pending).text(); assert.match(text,/"event":"error"/); assert.doesNotMatch(text,/"event":"done"/);
  }
  const run=await f.submit(); run.res.writeHead(200,headers).write(frame('start'));
  const active=await run.pending;
  f.send({event:'disconnect',reason:'server stopped fixture-session'});
  assert.match(await active.text(),/"event":"error"/);
  await f.waitState('DISCONNECTED');
  assert.equal((await f.ask()).status,503); assert.equal(f.upgrades.length,1);
});

test('heartbeats extend idle deadline; a silent stream fails; invalid_session clears READY',async t=>{
  const f=await fixture(t,{idleMs:200}); await f.ready();
  const run=await f.submit(); run.res.writeHead(200,headers);
  for(let i=0;i<5;i++){run.res.write(': heartbeat\n\n');await delay(60);}
  run.res.end(frame('done',{finish:'stop'}));
  assert.match(await (await run.pending).text(),/"event":"done"/);
  const silent=await f.submit(); silent.res.writeHead(200,headers).flushHeaders();
  assert.equal((await silent.pending).status,504);
  const invalid=await f.submit(); invalid.res.writeHead(403).end('{"error":"invalid_session"}');
  assert.equal((await invalid.pending).status,403);
  assert.equal(f.client.state,'DISCONNECTED');
});

test('rejected upgrade logs the known reason and stays disconnected',async t=>{
  let attempts=0;
  const remote=http.createServer((_req,res)=>{
    attempts++;
    res.writeHead(401,{'Content-Type':'application/json','Connection':'close'}).end('{"error":"unauthorized"}');
  });
  const url=await listen(remote);
  const logs=[];
  const client=new RemoteModelClient({url,key:'test-secret',log:text=>logs.push(text)});
  t.after(async()=>{client.close();remote.closeAllConnections();await new Promise(r=>remote.close(r));});
  client.connect();
  for(let i=0;i<100 && client.state!=='DISCONNECTED';i++) await delay(5);
  assert.equal(client.state,'DISCONNECTED');
  client.connect();
  assert.equal(attempts,1);
  assert.match(logs.join(' '),/401/);
  assert.doesNotMatch(logs.join(' '),/test-secret/);
});

test('abrupt WebSocket closure fails active HTTP streams and clears readiness',async t=>{
  const f=await fixture(t);await f.ready();
  const active=await f.submit();
  active.res.writeHead(200,headers).write(frame('delta',{text:'部分回答'}));
  const pending=await active.pending;
  f.ws.terminate();
  const text=await pending.text();
  assert.match(text,/"event":"error"/);
  assert.doesNotMatch(text,/"event":"done"/);
  assert.equal(f.client.state,'DISCONNECTED');
  assert.equal((await f.ask()).status,503);
});

test('optional existing evidence hook preserves sources and history in the single prompt',async t=>{
  const f=await fixture(t,{retrieve:async ({world}) => world==='warehouse'
    ? [{source:'儲位教材 p.2',text:'依效期排序'}] : []});
  await f.ready();
  assert.equal((await f.ask({world:'unknown'})).status,400);
  const empty=await f.ask({mode:'research'},false);
  assert.match((await empty.json()).answer,/沒有找到/);
  const run=await f.submit({world:'warehouse',mode:'research',
    history:[{role:'user',content:'比較批次'}]},false);
  const prompt=f.posts[0].body.prompt;
  for(const term of ['物流儲位','比較批次','依效期排序']) assert.ok(prompt.includes(term));
  run.res.writeHead(200,headers).end(frame('delta',{text:'回答 [1]'})+frame('done',{finish:'stop'}));
  assert.deepEqual((await (await run.pending).json()).sources,['[1] 儲位教材 p.2']);
});

test('7A stages and optional statistics stay separate from deltas on stop, length and error',async t=>{
  const f=await fixture(t); await f.ready();
  const cases=[
    {stages:['preparation','model_processing','thinking','generating'],text:'先選候位組別，再選空桌。',
      finish:'stop',stats:{model:'gpt-oss:120b',context_tokens:4096,input_tokens:380,generation_budget:3708,
        documents:0,queue_ms:2,first_native_ms:180,first_visible_ms:710,engine_ms:940,task_ms:1010,generated_tokens:18,finish:'stop'}},
    {stages:['retrieval','preparation'],reason:'原始輸入與首選知識段落需要 4090 tokens，可用輸入為 4056（已保留生成額度）；請縮短背景或拆分問題。',
      stats:{model:'qwen3.8-flash-next',context_tokens:4096,input_tokens:4090,documents:1,queue_ms:1,retrieval_ms:25,task_ms:84}},
    {stages:['preparation','model_processing','generating'],text:'這組客人可以安排在六人桌，下一組',finish:'length',
      stats:{model:'qwen3.8-flash-next',context_tokens:4096,input_tokens:4056,generation_budget:32,generated_tokens:32,
        documents:0,queue_ms:1,first_native_ms:200,first_visible_ms:210,engine_ms:900,task_ms:1000,finish:'length'}},
    {stages:['thinking'],reason:'No visible output (length)',stats:{thinking_chars:145,visible_chars:0,finish:'length'}},
    {stages:['model_processing'],reason:'推論逾時',stats:{queue_ms:0,task_ms:60000}}
  ];
  for(const c of cases){
    const run=await f.submit();
    run.res.writeHead(200,headers);
    run.res.write(frame('queued',{position:1})+frame('start')+frame('new_event',{ignored:true}));
    for(const stage of c.stages) run.res.write(frame('stage',{stage,reasoning_content:'hidden fixture'}));
    if(c.text) run.res.write(frame('delta',{text:c.text}));
    run.res.end(frame(c.reason?'error':'done',{reason:c.reason,finish:c.finish,stats:{...c.stats,thinking:'hidden fixture'}}));
    const body=await (await run.pending).text();
    assert.doesNotMatch(body,/hidden fixture|new_event/);
    const events=body.trim().split('\n').map(line=>JSON.parse(line));
    assert.deepEqual(events.filter(x=>x.event==='stage').map(x=>x.stage),c.stages);
    assert.equal(events.filter(x=>x.event==='delta').map(x=>x.text).join(''),c.text??'');
    assert.deepEqual(events.at(-1).stats,c.stats);
    assert.equal(events.at(-1).event,c.reason?'error':'done');
    if(c.reason?.startsWith('原始'))assert.equal(events.at(-1).error,c.reason);
    if(c.reason==='推論逾時')assert.equal(events.at(-1).error,c.reason);
  }
});
