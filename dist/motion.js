/* Presentation layer only: semantic identities survive each model's DOM redraw.
   Every flight is cancelled and cleaned up before a new action or scene switch. */
(()=>{
 if(typeof document.querySelector!=='function')return;
 const reduced=()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches;
 const flights=new Set();let lastWorld='';
 function clear(){for(const f of [...flights])f.finish();}
 const duration=id=>Math.max(320,Math.min(1250,Number(document.getElementById(id)?.value||1800)*.62));
 function flight(before,after,ms,arc=true){
  if(reduced()||!before||!after||!before.rect.width||!after.rect.width)return;
  const a=before.rect,b=after.rect,dx=b.left-a.left,dy=b.top-a.top;
  if(Math.hypot(dx,dy)<8)return;
  const node=document.createElement('div');node.className='motion-flight';
  Object.assign(node.style,{left:a.left+'px',top:a.top+'px',width:a.width+'px',height:a.height+'px'});
  const clone=before.node.cloneNode(true);clone.removeAttribute('id');clone.querySelectorAll('[id]').forEach(n=>n.removeAttribute('id'));
  Object.assign(clone.style,{width:'100%',height:'100%',margin:'0',visibility:'visible',animation:'none',viewTransitionName:'none'});
  node.append(clone);document.body.append(node);after.node.style.visibility='hidden';
  const lift=arc?Math.min(65,Math.max(24,Math.abs(dx)*.12)):12;
  const anim=node.animate([{transform:'translate(0,0) scale(1)',filter:'drop-shadow(0 3px 3px #21382b22)'},{transform:`translate(${dx*.45}px,${dy*.45-lift}px) scale(1.045)`,filter:'drop-shadow(0 14px 9px #21382b33)',offset:.45},{transform:`translate(${dx}px,${dy}px) scale(${b.width/a.width},${b.height/a.height})`,filter:'drop-shadow(0 3px 3px #21382b22)'}],{duration:ms,easing:'cubic-bezier(.35,0,.2,1)',fill:'forwards'});
  let done=false;const f={finish(){if(done)return;done=true;anim.cancel();node.remove();after.node.style.visibility='';flights.delete(f);}};flights.add(f);anim.onfinish=f.finish;anim.oncancel=()=>{if(!done)f.finish();};
 }
 function record(selector,key,zone){const map=new Map();document.querySelectorAll(selector).forEach(n=>{const k=key(n);if(k)map.set(k,{node:n.cloneNode(true),target:n,rect:n.getBoundingClientRect(),zone:zone(n)});});return map;}
 function moveBetween(before,after,ms){for(const [id,a] of before){const b=after.get(id);if(b&&a.zone!==b.zone)flight(a,{node:b.target,rect:b.rect},ms);}}
 const guestKey=n=>n.querySelector('b')?.textContent.trim();
 function halo(n){if(!n||reduced())return;n.animate([{boxShadow:'0 0 0 0 #7f9e4e88'},{boxShadow:'0 0 0 9px #7f9e4e00'}],{duration:900,easing:'ease-out'});}
 let machineSerial=0; function equipment(kind){
  const oven=kind==='oven',buffer=kind==='buffer';
  const art=`<svg class="machine-art ${oven?'oven-art':buffer?'buffer-art':'sugar-art'}" viewBox="0 0 220 140" aria-hidden="true"><defs><linearGradient id="metal-${kind}" x2="0" y2="1"><stop stop-color="#e9eee8"/><stop offset=".45" stop-color="#bccbc2"/><stop offset="1" stop-color="#8ca398"/></linearGradient><linearGradient id="heat-${kind}" x2="0" y2="1"><stop stop-color="#472f23"/><stop offset="1" stop-color="#d28b42"/></linearGradient></defs>${oven?`<ellipse cx="110" cy="133" rx="86" ry="5" fill="#344d3b" opacity=".12"/><path d="M35 122v10m150-10v10" stroke="#637a6b" stroke-width="7"/><rect x="24" y="9" width="172" height="115" rx="12" fill="url(#metal-oven)" stroke="#7c9585" stroke-width="2"/><rect x="33" y="18" width="154" height="20" rx="5" fill="#344c40"/><rect x="43" y="23" width="48" height="10" rx="2" fill="#bcd999"/><text x="48" y="31" fill="#304939" font-family="monospace" font-size="9">OVEN</text><circle cx="159" cy="28" r="5" fill="#dce6d8"/><circle class="machine-led" cx="175" cy="28" r="3" fill="#a9d47a"/><rect x="35" y="46" width="150" height="65" rx="6" fill="#294135" stroke="#7e9787" stroke-width="3"/><rect class="oven-window" x="43" y="52" width="134" height="51" rx="3" fill="url(#heat-oven)"/><path d="M48 68h124M48 86h124" stroke="#edc795" stroke-width="2" opacity=".6"/><g class="oven-fan" transform-origin="110px 77px"><circle cx="110" cy="77" r="15" fill="none" stroke="#f1d9b5" opacity=".5"/><path d="M110 77c-20-22 10-23 0 0m0 0c29-6 15 20 0 0m0 0c-9 28-25 3 0 0" fill="#efd2aa" opacity=".6"/></g><path d="M49 56l60 0-55 42h-5z" fill="#fff" opacity=".08"/>` :buffer?`<ellipse cx="110" cy="132" rx="80" ry="5" fill="#344d3b" opacity=".12"/><path d="M40 15v105h140V15M40 52h140M40 91h140" fill="none" stroke="#829a8a" stroke-width="7" stroke-linejoin="round"/><path d="M50 48h120M50 87h120" stroke="#c9d6cb" stroke-width="6"/><rect x="50" y="26" width="120" height="18" rx="4" fill="#e9dfc4" stroke="#b9ad8e"/><rect x="50" y="65" width="120" height="18" rx="4" fill="#e9dfc4" stroke="#b9ad8e"/><circle cx="50" cy="129" r="6" fill="#526d5a"/><circle cx="170" cy="129" r="6" fill="#526d5a"/><path d="M65 31h90M65 70h90" stroke="#b7a67a" stroke-width="2"/>`:`<ellipse cx="110" cy="133" rx="86" ry="5" fill="#344d3b" opacity=".12"/><path d="M34 90v41m152-41v41" stroke="#859b89" stroke-width="8"/><rect x="22" y="80" width="176" height="15" rx="5" fill="url(#metal-sugar)" stroke="#82998a"/><rect x="37" y="89" width="147" height="30" rx="5" fill="#c7d2c3"/><path d="M48 101h122" stroke="#9bad98" stroke-width="2"/><rect x="43" y="45" width="42" height="34" rx="7" fill="#b47634" stroke="#895524" stroke-width="2"/><rect x="47" y="38" width="34" height="10" rx="3" fill="#d5b074"/><text x="50" y="65" fill="#fff1cc" font-size="12">麥芽糖</text><rect x="100" y="68" width="69" height="10" rx="4" fill="#805438"/><path d="M109 71h49" stroke="#d39757" stroke-width="3"/><g class="sugar-brush" transform-origin="143px 26px"><path d="M140 23l-11 38" stroke="#826542" stroke-width="7" stroke-linecap="round"/><path d="M123 56l15 4-5 13-15-4z" fill="#d2a45b"/><path d="M123 63l10 3" stroke="#f1ca72" stroke-width="2"/></g>`}</svg>`;const uid=++machineSerial;return art.replaceAll(`metal-${kind}`,`metal-${kind}-${uid}`).replaceAll(`heat-${kind}`,`heat-${kind}-${uid}`);
 }
 function decorateFactory(){
  document.querySelectorAll('#fxStations .fx-station').forEach((n,i)=>{
   n.dataset.motionZone=['oven1','oven2','sugar','buffer'][i];n.querySelector('.fx-equipment').innerHTML=equipment(i<2?'oven':i===2?'sugar':'buffer');
   n.classList.toggle('machine-active',Boolean(n.querySelector('.fx-batch'))&&!factoryFrames[factoryPos].edges.length);
  });
  const blocked=factoryFrames[factoryPos].edges.length>0;document.getElementById('fxStations').classList.toggle('line-blocked',blocked);
  const edges=document.getElementById('fxEdges');edges.classList.toggle('deadlock-alert',blocked);
 }
 const batchKey=n=>n.querySelector('b')?.textContent.match(/[ABC]/)?.[0];
 const zone=n=>n.closest('[data-motion-zone]')?.dataset.motionZone||'';
 const oldFactory=renderFactory;renderFactory=function(){
  clear();const before=record('#fxStations .fx-batch',batchKey,zone);oldFactory();decorateFactory();
  const after=record('#fxStations .fx-batch',batchKey,zone);moveBetween(before,after,duration('fxSpeed'));
  for(const [id,b] of after)if(!before.has(id)){const entry=document.getElementById('fxEntry');const r=entry.getBoundingClientRect();flight({node:b.node,rect:{left:r.left+100,top:r.top,width:b.rect.width,height:b.rect.height}},{node:b.target,rect:b.rect},duration('fxSpeed'));}
  if(factoryFrames[factoryPos].done.length){const last=factoryFrames[factoryPos].done.at(-1),a=before.get(last);if(a&&!after.has(last)){const dest=[...document.querySelectorAll('#fxExit .fx-chip')].find(n=>n.textContent.includes(last));if(dest)flight(a,{node:dest,rect:dest.getBoundingClientRect()},duration('fxSpeed'));}}
 };
 // A single movement system avoids overlapping browser view transitions.
 nextFactory=function(){if(factoryPos<factoryFrames.length-1)factoryPos++;if(factoryPos===factoryFrames.length-1)stopFactory();renderFactory();};
 const oldBuffet=renderBuffet;renderBuffet=function(){
  clear();const before=record('#buffetPanel .guest',guestKey,n=>n.closest('#servedPeople')?'served':'queue');
  const stocks=[...document.querySelectorAll('#foodStations .stock-caption b')].map(n=>Number(n.textContent));
  oldBuffet();const after=record('#buffetPanel .guest',guestKey,n=>n.closest('#servedPeople')?'served':'queue');moveBetween(before,after,duration('bfSpeed'));
  document.querySelectorAll('#foodStations .food-station').forEach((n,i)=>{
   const stock=Number(n.querySelector('.stock-caption b')?.textContent);if(stock>stocks[i]&&buffetFrames[buffetPos].title.startsWith('服務人員補')){
    const origin=document.getElementById('equipment'),target=n.querySelector('.food-tray');const tray=target.cloneNode(true);const delivered=stock-stocks[i];tray.querySelectorAll('.portion').forEach((portion,index)=>{if(index>=delivered){portion.textContent='·';portion.classList.add('missing');}});tray.classList.add('motion-food-tray');flight({node:tray,rect:origin.getBoundingClientRect()},{node:target,rect:target.getBoundingClientRect()},duration('bfSpeed'));halo(n);
   }
  });
  if(buffetFrames[buffetPos].chef.status==='cooking')document.querySelector('.chef-figure')?.classList.add('chef-busy');
 };
 const oldFast=renderFastFood;let packingKey='';renderFastFood=function(){
  clear();const before=record('#fastfoodPanel .ff-customer',guestKey,n=>n.closest('#ffFinishedPeople')?'finished':'waiting');oldFast();
  const after=record('#fastfoodPanel .ff-customer',guestKey,n=>n.closest('#ffFinishedPeople')?'finished':'waiting');moveBetween(before,after,duration('ffSpeed'));
  const s=fastFrames[fastPos],current=s.orders.find(o=>o.id===s.active),key=current?current.id+'/'+current.remaining:'';
  if(current&&key!==packingKey&&!reduced()){
   const stations=[...document.querySelectorAll('#ffStations .ff-station')],bag=document.querySelector('#ffPacking .ff-bag');
   if(bag){const b=bag.getBoundingClientRect();current.items.slice(0,3).forEach((item,i)=>{const origin=stations.find(station=>station.querySelector('.ff-station-food')?.textContent.includes(item.icon));if(!origin)return;const r=origin.getBoundingClientRect(),node=document.createElement('span');node.className='motion-ingredient';node.textContent=item.icon;const dest=document.createElement('span');Object.assign(dest.style,{position:'fixed',left:b.left+b.width/2+'px',top:b.top+b.height/2+'px',width:'28px',height:'28px'});document.body.append(dest);flight({node,rect:{left:r.left+r.width/2,top:r.top+r.height/2,width:28,height:28}},{node:dest,rect:dest.getBoundingClientRect()},duration('ffSpeed')*(.65+i*.12));dest.remove();});halo(bag);}
  }
  packingKey=key;
 };
 const oldRender=render;render=function(){clear();oldRender();document.querySelectorAll('.dining-table.free.focus,.dining-table.conflict').forEach(halo);};
 // Scene changes never leave moving characters over another simulation.
 new MutationObserver(()=>{const world=sceneWorlds.find(name=>!document.getElementById(name+'Panel').hidden);if(world!==lastWorld){clear();lastWorld=world;}}).observe(document.querySelector('main'),{subtree:true,attributes:true,attributeFilter:['hidden']});
 window.addEventListener('resize',clear);document.addEventListener('visibilitychange',()=>{if(document.hidden)clear();});

 decorateFactory();
})();

