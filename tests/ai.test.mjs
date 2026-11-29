import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { WebSocketServer } from 'ws';
import { createApp } from '../ai/server.mjs';
import { RemoteModelClient, readEvents } from '../ai/remote-client.mjs';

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
  assert.equal((await f.ask()).status,503);
  assert.equal((await fetch(f.origin)).status,200);
  await f.ready();
  const pong=once(f.ws,'pong'); f.ws.ping('probe'); assert.equal((await pong)[0].toString(),'probe');
  const {res,pending}=await f.submit();
  res.writeHead(200,headers);
  res.write(frame('queued')+': heartbeat\n\n'+frame('start')+frame('delta',{text:'一'}));
  const response=await pending;
  const reader=response.body.getReader();
  let received='';
  while (!received.includes('一')) received+=new TextDecoder().decode((await reader.read()).value);
  assert.match(received,/queued/); assert.doesNotMatch(received,/done/);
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
    assert.match(post.body.prompt,/餐廳候位/); assert.match(post.body.prompt,/第二步/);
  }
  assert.match(f.posts[1].body.prompt,/一二/);
  const closed=once(f.ws,'close'); f.client.close(); assert.equal((await closed)[0],1000);
  assert.equal(f.client.state,'DISCONNECTED');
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
