// The waiting area is a physical part of the restaurant, with stable bench positions.
const guidedRender=render;
let transferAnimations=[],lastTransferKey='';
function lobbyPeople(size,standing=false){return Array.from({length:size},(_,i)=>`<span class="lobby-person ${standing?'standing':''} outfit-${i%3}" aria-hidden="true"><i class="head"></i><i class="body"></i><i class="legs"></i></span>`).join('');}
render=function(){
 transferAnimations.forEach(a=>{a.animation.cancel();a.node.remove();a.target.classList.remove('receiving-guests')});transferAnimations=[];
 guidedRender();const f=frames[pos];if(!f.tables)return;
 const calling=scene!==3&&f.line===2?groups.find(g=>g.id===f.selected):null;
 const entering=scene!==3&&f.line===3?groups.find(g=>g.id===f.selected):null;
 const remaining=groups.filter(g=>!f.seated.includes(g.id));
 $('queueTitle').textContent='餐廳門口 · 等候座椅';
 $('queueCount').textContent=`${remaining.length} 組顧客仍在門口`;
 const announcement=scene===3?(f.conflict?'同一張桌被重複安排，請暫停帶位':f.occupied?'A 組已安排，B 組請稍候':'服務人員正在確認 T01，請稍候'):calling?`請 ${calling.id} 組 ${calling.size} 位，到櫃檯準備入座`:entering?`${entering.id} 組，由服務人員帶往 ${f.focus}`:remaining.length?'請在等候椅休息，叫到號碼再到櫃檯':'本輪顧客均已入座';
 const activeId=calling?.id||entering?.id;
 $('queue').innerHTML=`<div class="lobby-scene"><div class="outside-label">騎樓 ／ 餐廳外等候區 <span>每一排椅子是一組顧客；座位位置不代表接待順位</span></div><div class="reception"><div class="host"><span class="lobby-person standing staff"><i class="head"></i><i class="body"></i><i class="legs"></i></span><small>接待人員</small></div><div class="reception-desk"><span>接 待 櫃 檯</span><div class="call-screen ${activeId?'announcing':''}"><small>目前叫號</small><strong>${activeId?`${activeId} 組`:'請稍候'}</strong>${activeId?`<span>→ ${f.focus}</span>`:''}</div></div><div class="lobby-door" id="lobbyDoor"><span>↑</span>由此入店<small>服務人員帶位</small></div></div><div class="reception-speech" aria-live="polite">${announcement}</div><div class="bench-area ${groups.length>=9?'ten-parties':''}">${groups.map(g=>{
 const seated=f.seated.includes(g.id),isCalling=calling?.id===g.id;
 const admission=frames.slice(0,pos+1).find(x=>x.seated.includes(g.id));
 const assigned=admission?.tables.find(t=>t.guest===`${g.id} 組`);
 const wait=Math.max(0,(admission?.minute??f.minute)-arrivalMinute(g));
 return `<div class="bench-party ${seated?'vacated':''} ${isCalling?'called':''}" data-party="${g.id}"><div class="party-label"><b>${g.id} 組 <small>${g.size} 位${g.reserved?' · 預約':''}</small></b><span>${seated?'已離開候位區':isCalling?'請到櫃檯':'坐著等候'}</span></div><div class="bench-people">${seated?`<div class="vacated-note">${f.conflict?'衝突登記':scene===3?'已登記':'已帶往'} ${assigned?.id||'T01'} ↗</div>`:lobbyPeople(g.size,isCalling)}</div><div class="physical-bench"></div><div class="bench-feet"><i></i><i></i></div><div class="party-caption">${seated?`候位 ${wait} 分鐘後入座`:`${timeText(arrivalMinute(g))} 報到 · 已等 ${wait} 分鐘`}${isCalling?`<b> 拿好號碼牌，準備前往 ${f.focus}</b>`:''}</div></div>`;
 }).join('')}</div><div class="street-edge"><span>行 人 通 道</span><span>入口報到 → 坐下等候 → 螢幕叫號 → 服務人員帶位</span></div></div>`;
 // Animate actual customer figures from the door to the assigned table, only on a new admission step.
 const key=`${scene}/${policy}/${pos}`;
 if(entering&&key!==lastTransferKey&&typeof document.querySelector==='function'&&typeof document.createElement==='function'){
  const door=$('lobbyDoor'),tables=document.querySelectorAll('#restaurant .dining-table');
  const target=Array.from(tables).find(n=>n.getAttribute('aria-label')?.startsWith(f.focus+'，'));
  if(target&&door&&!(typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches)){
   const from=door.getBoundingClientRect(),to=target.getBoundingClientRect();
   const node=document.createElement('div');node.className='walking-party';node.innerHTML=`<b>${entering.id} 組 → ${f.focus}</b><div>${lobbyPeople(entering.size,true)}</div>`;document.body.appendChild(node);
   const x=from.left+from.width/2-55,y=from.top-30,tx=to.left+to.width/2-55,ty=to.top;
   const duration=Math.min(1800,Math.max(450,Number($('speed').value)*.85));
   const animation=node.animate([{transform:`translate(${x}px,${y}px)`,opacity:1},{transform:`translate(${x}px,${ty+90}px)`,opacity:1,offset:.4},{transform:`translate(${tx}px,${ty}px)`,opacity:1,offset:.85},{transform:`translate(${tx}px,${ty}px)`,opacity:0}],{duration,easing:'ease-in-out',fill:'forwards'});
   target.classList.add('receiving-guests');transferAnimations.push({animation,node,target});animation.onfinish=()=>{node.remove();target.classList.remove('receiving-guests')};
  }
 }
 lastTransferKey=key;
};
load(0);
