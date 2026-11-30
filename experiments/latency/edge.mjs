// The experiment uses the same Edge DevTools protocol as tests/edge.cjs.
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

export async function openEdge() {
  const profile = await mkdtemp(path.join(tmpdir(),'restaurant-latency-'));
  const edge = spawn(process.env.EDGE_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    ['--headless','--disable-gpu','--no-first-run','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],
    {windowsHide:true,stdio:'ignore'});
  let launchError;
  edge.on('error', err => {launchError = err;});
  let ws, send;
  async function close() {
    if (ws?.readyState === WebSocket.OPEN && send) {
      await Promise.race([send('Browser.close').catch(()=>{}),delay(500)]);
    }
    ws?.close();
    if (edge.exitCode === null) edge.kill();
    if (path.dirname(profile) === path.resolve(tmpdir()) && path.basename(profile).startsWith('restaurant-latency-'))
      await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:100}).catch(()=>{});
  }
  try {
    let port;
    for (let i=0;i<200&&!port;i++) {
      if (launchError || edge.exitCode !== null) throw Error('Edge 啟動失敗，請檢查 EDGE_PATH');
      port = (await readFile(path.join(profile,'DevToolsActivePort'),'utf8').catch(()=>'' )).split('\n')[0].trim();
      if (!port) await delay(100);
    }
    if (!port) throw Error('無法取得 Edge 偵錯連接埠');
    const targets = await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
    ws = new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl);
    await new Promise((ok,no)=>{ws.onopen=ok;ws.onerror=()=>no(Error('Edge CDP 連線失敗'));});
    let id=0;
    const pending=new Map();
    ws.onmessage=e=>{
      const m=JSON.parse(e.data), p=pending.get(m.id);
      if (!p) return;
      pending.delete(m.id);
      if (m.error) p.reject(Error(m.error.message)); else p.resolve(m.result);
    };
    ws.onclose=()=>{for(const p of pending.values())p.reject(Error('Edge 連線中斷'));pending.clear();};
    send=(method,params={})=>new Promise((resolve,reject)=>{
      const n=++id;pending.set(n,{resolve,reject});ws.send(JSON.stringify({id:n,method,params}));
    });
    async function evaluate(expression) {
      const result=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});
      if(result.exceptionDetails)throw Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
      return result.result.value;
    }
    await send('Emulation.setDeviceMetricsOverride',{width:1366,height:768,deviceScaleFactor:1,mobile:false});
    return {send,evaluate,close,version:(await send('Browser.getVersion')).product};
  } catch(err) {await close();throw err;}
}
