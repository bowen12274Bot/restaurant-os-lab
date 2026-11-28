const {spawn}=require('node:child_process');
const fs=require('node:fs'), path=require('node:path'), os=require('node:os');
const {pathToFileURL}=require('node:url');
const delay=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const [width,height]=process.argv.slice(2,4).map(Number);
 const profile=fs.mkdtempSync(path.join(os.tmpdir(),'os-lab-check-'));
 const app=spawn('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',['--headless','--disable-gpu','--no-first-run','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{windowsHide:true,stdio:'ignore'});
 let ws,send;
 try{
 const portFile=path.join(profile,'DevToolsActivePort');
 for(let i=0;i<160&&!fs.existsSync(portFile);i++)await delay(100);
 const port=Number(fs.readFileSync(portFile,'utf8').split('\n')[0]);
 const targets=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json();
 ws=new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl);
 await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});
 let id=0;const pending=new Map(),errors=[];
 ws.onmessage=e=>{const msg=JSON.parse(e.data);if(msg.method==='Runtime.exceptionThrown')errors.push(msg.params.exceptionDetails.exception?.description||msg.params.exceptionDetails.text);if(msg.method==='Network.loadingFailed'&&!msg.params.canceled)errors.push(msg.params.errorText);if(pending.has(msg.id)){const {r,j}=pending.get(msg.id);pending.delete(msg.id);msg.error?j(Error(msg.error.message)):r(msg.result);}};
 send=(method,params={})=>new Promise((r,j)=>{const n=++id;pending.set(n,{r,j});ws.send(JSON.stringify({id:n,method,params}));});
 for(const method of ['Page.enable','Runtime.enable','Network.enable'])await send(method);
 await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
 const dir=process.argv[4]||path.resolve(__dirname,'..');
 const url=pathToFileURL(path.resolve(dir,'開啟互動網站.html')).href;
 await send('Page.navigate',{url});
 async function evaluate(expression){const result=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});if(result.exceptionDetails)throw Error(result.exceptionDetails.exception?.description||result.exceptionDetails.text);return result.result.value;}
 let loaded=false;
 for(let i=0;i<100&&!loaded;i++){await delay(60);loaded=await evaluate("location.pathname.endsWith('dist/index.html') && document.readyState==='complete' && typeof FactoryModel!=='undefined'");}
 if(!loaded)throw Error('Offline entry failed');
 const result=await evaluate(fs.readFileSync(path.join(__dirname,'browser-check.js'),'utf8'));
 const resources=await evaluate(fs.readFileSync(path.join(__dirname,'resource-check.js'),'utf8'));
 const comparisons=await evaluate(fs.readFileSync(path.join(__dirname,'comparison-check.js'),'utf8'));
 const labels=await evaluate(fs.readFileSync(path.join(__dirname,'brief-check.js'),'utf8'));
 if(errors.length)throw Error(errors.join('\n'));
 await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
 if(!await evaluate("document.getElementById('factoryTab').click();document.querySelector('[data-fx=unsafe]').click();document.getElementById('fxNext').click();document.querySelectorAll('.motion-flight').length===0"))throw Error('Reduced motion');
 console.log(JSON.stringify({width,height,entry:url,result,resources,comparisons,labels,runtimeErrors:errors,reducedMotion:'pass'}));
 }finally{if(send)await Promise.race([send('Browser.close').catch(()=>{}),delay(500)]);ws?.close();app.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});

