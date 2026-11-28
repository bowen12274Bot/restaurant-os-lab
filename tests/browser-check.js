(async()=>{
 const by=id=>document.getElementById(id), q=s=>document.querySelector(s), all=s=>[...document.querySelectorAll(s)];
 const wait=ms=>new Promise(r=>setTimeout(r,ms)), paint=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
 let tests=0,steps=0;const runs={候位:0,自助餐:0,速食:0,工廠:0};
 function expect(v,m){if(!v)throw Error(m);tests++;}
 function click(s){const el=typeof s==='string'?q(s):s;expect(el&&el.getBoundingClientRect().width>0&&!el.disabled,'Unusable control '+s);el.click();}
 function select(el,v){el.value=String(v);expect(el.value===String(v),'Missing option '+v);el.dispatchEvent(new Event('change',{bubbles:true}));}
 function text(s){return q(s).textContent;}
 async function fit(world){
   await paint();
   const panel=by(world+'Panel');const visible=el=>el&&el.getBoundingClientRect().width>0;
   function inside(el,parent,label){
    const r=el.getBoundingClientRect(),p=parent?parent.getBoundingClientRect():{top:0,left:0,bottom:innerHeight,right:innerWidth};
    expect(r.width>0&&r.height>0&&r.left>=p.left-2&&r.right<=p.right+2&&r.top>=p.top-2&&r.bottom<=p.bottom+2,'Clipped '+label+' '+JSON.stringify(r.toJSON())+' against '+JSON.stringify(p));
   }
   inside(panel,null,world);const canvas=panel.querySelector('.scene-canvas');
   if(visible(canvas))inside(canvas,panel.querySelector('.scene-viewport'),world+' animation');
   for(const selector of ['.playback','[data-extra=next]','#fxStations .fx-batch','#fxDone','.extra-summary','.bench-area.ten-parties .bench-party'])for(const el of panel.querySelectorAll(selector)){if(visible(el))inside(el,null,selector);}
 }
 function finish(id,check=()=>{}){let n=0;check();while(!by(id).disabled&&n<250){by(id).click();n++;check();}expect(n>0&&n<250&&by(id).disabled,'Terminal '+id);steps+=n;}
 async function playback(play,next,reset,speed,pos,other,world){
   click(by(reset));select(by(speed),by(speed).options[by(speed).options.length-1].value);const before=pos();
   click(by(play));await wait(Number(by(speed).value)+120);click(by(play));expect(pos()>before,'Auto advances '+world);
   const paused=pos();await wait(Number(by(speed).value)+70);expect(pos()===paused,'Pause '+world);
   click(by(play));click(by(other+'Tab'));await wait(Number(by(speed).value)+70);click(by(world+'Tab'));expect(pos()===paused,'Pause on tab switch '+world);
   click(by(reset));expect(pos()===0,'Reset '+world);
 }
 function extra(world,policy,answer){
   const p=by(world+'Panel'),lab=p.querySelector('.extra-lab');
   click(p.querySelector('.extra-tab'));select(lab.querySelector('select'),policy);
   while(!lab.querySelector('[data-extra=next]').disabled){click(lab.querySelector('[data-extra=next]'));steps++;}
   expect(lab.querySelector('.extra-summary').textContent.includes(answer),'Extra conclusion '+answer);
   if(world==='fastfood')expect(lab.querySelector('.extra-body').textContent.includes('麥香魚')&&lab.querySelectorAll('.extra-card b')[0].textContent.includes('魚排'),'FIFO ingredient');
 }
 click('#restaurantTab');expect(text('#clock').includes('19:00')&&all('.bench-party').length===10,'19:00 ten parties');
 expect(frames[0].tables.every(t=>t.people===t.capacity&&t.status==='dining'),'starts full');
 await fit('restaurant');await playback('play','step','reset','speed',()=>pos,'buffet','restaurant');
 for(let i=0;i<4;i++){
  click('[data-scene="'+i+'"]');
  for(const p of [...by('policy').options].map(o=>o.value)){
   select(by('policy'),p);let admissions=[];
   finish('step',()=>{const f=frames[pos];if(scene!==3&&f.line===3)admissions.push(f.selected);if(i===3&&p==='manager')expect(f.locked!=='B','B must never allocate');});
   if(!i)expect(admissions.join('')==='ABCDEFGHIJ','Strict FCFS');
   if(i===1||i===2)expect(admissions[0]===({fcfs:'A',fit:'B',reservation:'B',ticket:'A',checkin:'B'})[p],'First admitted '+p);
   if(i===3)expect(frames[pos].conflict===(p==='unsafe')&&frames[pos].seated.length===(p==='unsafe'?2:1),'Race result');
   runs.候位++;await fit('restaurant');
  }
 }
 click('[data-scene="0"]');select(by('size'),6);click('#addForm button');expect(groups.length===11&&groups.at(-1).id==='K','Additional guest');
 await paint();expect(q('#scenarios').children[2].classList.contains('extra-tab'),'PDF chapter order');
 for(const [p,label] of [['best','選 B 桌'],['any','任選 C 桌']]){extra('restaurant',p,label);runs.候位++;await fit('restaurant');}
 click('#buffetTab');await playback('bfPlay','bfNext','bfReset','bfSpeed',()=>buffetPos,'restaurant','buffet');
 for(const kind of ['supply','jobs','tongs']){
  click('[data-buffet="'+kind+'"]');
  for(const policy of [...by('bfPolicy').options].map(o=>o.value))for(const crowd of kind==='tongs'?[2]:[1,2,3])for(const cook of kind==='tongs'?[3]:[2,3,5]){
   select(by('bfPolicy'),policy);if(kind!=='tongs'){select(by('bfCrowd'),crowd);select(by('bfCook'),cook);}
   const notified=[],cooked=[],acquired=[];let empty=false;
   finish('bfNext',()=>{const f=buffetFrames[buffetPos];if(f.title.startsWith('外場發現'))notified.push(f.dishes[0].stock);
    if(f.title.startsWith('廚師先選擇'))cooked.push(f.chef.dish);
    if(f.title.includes('拿起唯一'))acquired.push(f.holder);
    if(f.holder)expect(f.people.find(p=>p.id===f.holder).status==='taking','Holder still present');
    if(f.title.includes('空盤，顧客'))empty=true;
   });
   const last=buffetFrames.at(-1);
   if(kind==='supply'){expect(notified.length&&notified.every(n=>n<=2)&&last.served===crowd*6,'Refill and serve');if(crowd===2&&cook===3)expect(empty,'Consumer waits');}
   if(kind==='jobs')expect(cooked.join()=== (policy==='fcfs'?'chicken,shrimp':'shrimp,chicken')&&last.served===crowd+2,'Fryer job order');
   if(kind==='tongs')expect(acquired.join()==='A,B'&&last.holder===null&&last.signal===1&&last.served===2,'Single tongs ownership');
   runs.自助餐++;await fit('buffet');
  }
 }
 click('#fastfoodTab');await playback('ffPlay','ffNext','ffReset','ffSpeed',()=>fastPos,'restaurant','fastfood');
 for(const kind of ['fcfs','sjf','srtf','aging']){
  click('[data-fast="'+kind+'"]');for(const p of [...by('ffPolicy').options].map(o=>o.value))for(const t of kind==='aging'?[3,5,7]:[3]){
   select(by('ffPolicy'),p);if(kind==='aging')select(by('ffThreshold'),t);
   const served=[];let pause=false,alert=false;
   finish('ffNext',()=>{const f=fastFrames[fastPos];if(f.stage===3)served.push(f.selected);
    if(f.title.startsWith('暫停 A'))pause=!!q('#ffPaused .ff-paused-bag')&&f.orders[0].remaining===6;
    if(f.title.includes('變紅'))alert=!!q('#ffKitchenBoard .overdue');});
   if(kind==='fcfs')expect(served.join('')==='ABC'&&fastFrames.at(-1).orders.map(o=>o.name).join()==='大麥克套餐,麥香雞套餐,單點小薯'&&fastFrames.at(-1).orders.every(o=>o.source==='櫃檯'),'Counter orders');
   if(kind==='sjf')expect(served.join('')===(p==='sjf'?'BCA':'ABC'),'SJF completion');
   if(kind==='srtf')expect(pause===(p==='srtf')&&served.join('')===(p==='srtf'?'BA':'AB'),'Preemption');
   if(kind==='aging')expect(alert&&fastFrames.at(-1).orders[0].firstStart===(p==='aging'?t:8),'Red warning and priority');
   runs.速食++;await fit('fastfood');
  }
 }
 for(const [p,label] of [['fifo','再取仍在保存期限內的 B 批魚排'],['new','必須報廢']]){extra('fastfood',p,label);runs.速食++;await fit('fastfood');}
 click('#factoryTab');await playback('fxPlay','fxNext','fxReset','fxSpeed',()=>factoryPos,'buffet','factory');
 for(const p of ['unsafe','serial','avoid','buffer']){
   click('[data-fx="'+p+'"]');finish('fxNext');expect(text('#fxDone').includes(p==='unsafe'?'0 / 3':'3 / 3'),'Factory completion');
   if(p==='unsafe')expect(text('#fxAction').includes('死結')&&all('#fxEdges span').length===3,'Wait cycle');
   else expect(text('#fxSequence')==='B → A → C','Safe completion order');
   if(p==='avoid'){const s=factoryFrames[0];expect(FactoryModel.findSafeOrder(s.slots,s.phase).join('')==='BAC'&&!FactoryModel.findSafeOrder({...s.slots,oven2:'C'},s.phase),'Independent safety decision');}
   runs.工廠++;await fit('factory');
 }
 click('.present-help');expect(q('.present-dialog').open&&all('.present-dialog a[href$=".pdf"]').length===6,'Original PDFs accessible');click('.present-dialog button');expect(!q('.present-dialog').open,'Guide close');
 // Check the remaining controls through the same visible elements used at the podium.
 for(const world of ['restaurant','fastfood']){
   click('#'+world+'Tab');await paint();
   const panel=by(world+'Panel');
   click(panel.querySelector('.extra-tab'));
   const lab=panel.querySelector('.extra-lab');
   click(lab.querySelector('[data-extra=reset]'));click(lab.querySelector('[data-extra=play]'));
   await wait(2700);click(lab.querySelector('[data-extra=play]'));
   expect(lab.querySelector('.extra-summary').textContent.includes('1 /'),'Extra autoplay and pause '+world);
   click(lab.querySelector('[data-extra=reset]'));
   expect(lab.querySelector('.extra-summary').textContent.includes('0 /'),'Extra reset '+world);
   click(panel.querySelector('nav button'));
 }
 for(const world of ['restaurant','buffet','fastfood']){
   click('#'+world+'Tab');const panel=by(world+'Panel'),toggle=panel.querySelector('.inspector-toggle');
   if(toggle.getAttribute('aria-expanded')==='true')click(toggle);
   click(toggle);for(const tab of panel.querySelectorAll('.inspector-tab')){
    click(tab);expect(!by(tab.getAttribute('aria-controls')).hidden,'Inspector '+tab.id);
   }
   click(panel.querySelector('.inspector-tab'));await fit(world);
 }
 click('#restaurantTab');
 by('restaurantTab').dispatchEvent(new KeyboardEvent('keydown',{key:'End',bubbles:true}));
 expect(!by('irrigationPanel').hidden,'Keyboard End selects irrigation');
 by('irrigationTab').dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));
 expect(!by('restaurantPanel').hidden,'Keyboard wrap to restaurant');
 click('[data-scene="0"]');await paint();
 return {runs,steps,assertions:tests};
})()
