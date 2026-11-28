/* A single packing worker; ingredients are ready. Each tick is one simulated minute. */
const FastFoodModel=(()=>{
 const item=(icon,name,qty)=>({icon,name,qty});
 function definitions(kind){
  if(kind==='fcfs')return [
   {id:'A',name:'大麥克套餐',source:'櫃檯',arrival:0,total:4,items:[item('🍔','漢堡',1),item('🍟','薯條',1),item('🥤','飲料',1)]},
   {id:'B',name:'麥香雞套餐',source:'櫃檯',arrival:1,total:3,items:[item('🍔','雞肉漢堡',1),item('🍟','薯條',1),item('🥤','飲料',1)]},
   {id:'C',name:'單點小薯',source:'櫃檯',arrival:2,total:1,items:[item('🍟','小薯',1)]}
  ];
  if(kind==='sjf')return [
   {id:'A',name:'家庭大訂單',source:'外送平台',arrival:-2,total:8,items:[item('🍔','漢堡',6),item('🍟','薯條',3),item('🥤','飲料',6)]},
   {id:'B',name:'單點小薯',source:'點餐機',arrival:-1,total:1,items:[item('🍟','小薯',1)]},
   {id:'C',name:'單點可樂',source:'櫃檯',arrival:0,total:1,items:[item('🥤','可樂',1)]}
  ];
  if(kind==='srtf')return [
   {id:'A',name:'多份漢堡套餐',source:'外送平台',arrival:0,total:8,items:[item('🍔','漢堡',4),item('🍟','薯條',4),item('🥤','飲料',4)]},
   {id:'B',name:'單點小薯',source:'點餐機',arrival:2,total:1,items:[item('🍟','小薯',1)]}
  ];
  return [{id:'A',name:'大麥克套餐',source:'櫃檯',arrival:-2,readyAt:0,total:6,items:[item('🍔','漢堡',1),item('🍟','薯條',1),item('🥤','飲料',1)]},...Array.from({length:8},(_,i)=>({id:String.fromCharCode(66+i),name:i%2?'單點飲料':'單點小薯',source:i%2?'點餐機':'外送平台',arrival:i,total:1,items:[item(i%2?'🥤':'🍟',i%2?'飲料':'小薯',1)]}))];
 }
 function simulate(kind,policy,{threshold=3}={}){
  const state={kind,policy,threshold,minute:0,active:null,selected:null,orders:definitions(kind).map((o,i)=>({...o,rank:i,remaining:o.total,waiting:Math.max(0,-(o.readyAt??o.arrival)),status:'upcoming',firstStart:null,completed:null})),title:'',reason:'',stage:0},frames=[];
  const push=(title,reason,stage,selected=null)=>{Object.assign(state,{title,reason,stage,selected});frames.push(JSON.parse(JSON.stringify(state)));};
  push('週六中午，麥當勞備餐區準備接單',kind==='aging'?'A 在 11:58 下單，先等食材兩分鐘，12:00 備齊後開始計算等待備餐員的時間。時長為示範設定。':kind==='sjf'?'A、B、C 已依序下單。12:00 備餐員開始選單，三張單都能立刻裝袋。':'漢堡、薯條與飲料皆已備妥。本模型比較最後一道備餐、核對、裝袋及交付工作，由同一位備餐員處理。',0);
  const oldest=(a,b)=>a.arrival-b.arrival||a.rank-b.rank;
  for(let guard=0;guard<200;guard++){
   const incoming=state.orders.filter(o=>o.status==='upcoming'&&(o.readyAt??o.arrival)<=state.minute);
   if(incoming.length){incoming.forEach(o=>o.status='waiting');push(`${incoming.map(o=>o.id).join('、')} 號訂單可開始備餐`,incoming.map(o=>`${o.id}：${o.name}，預估備餐 ${o.total} 分鐘`).join('；')+'。顧客拿著號碼等候，餐點交付後才離開。',0,incoming[0].id);}
   let current=state.orders.find(o=>o.id===state.active);
   let ready=state.orders.filter(o=>o.status==='waiting');
   if(policy==='srtf'&&current&&ready.length){
    const shorter=[...ready].sort((a,b)=>a.remaining-b.remaining||oldest(a,b))[0];
    if(shorter.remaining<current.remaining){current.status='waiting';state.active=null;push(`暫停 ${current.id}，保留尚未裝完的餐袋`,`${current.id} 還需 ${current.remaining} 分鐘；新單 ${shorter.id} 只需 ${shorter.remaining} 分鐘。這裡主動暫停可繼續進行的裝袋工作，並非等待食材的空檔。`,2,current.id);current=null;ready=state.orders.filter(o=>o.status==='waiting');}
   }
   if(!current&&ready.length){
    ready.sort((a,b)=>{
     if(policy==='aging'){const urgentA=a.waiting>=threshold,urgentB=b.waiting>=threshold;if(urgentA!==urgentB)return urgentA?-1:1;if(urgentA&&urgentB)return oldest(a,b);}
     return policy==='fcfs'?oldest(a,b):a.remaining-b.remaining||oldest(a,b);
    });
    current=ready[0];const resumed=current.firstStart!==null;current.status='running';state.active=current.id;if(!resumed)current.firstStart=state.minute;
    const reason=policy==='fcfs'?'依下單先後選擇，開始後完成整筆訂單才處理下一筆。':policy==='aging'&&current.waiting>=threshold?`這筆訂單累積排程等待 ${current.waiting} 分鐘，已達 ${threshold} 分鐘門檻，優先照顧久候者。`:policy==='srtf'?`選擇目前剩餘時間最短的訂單；${current.id} 還需 ${current.remaining} 分鐘。`:'從已到達、尚未開始的工作中選預估時間最短者；開始後不被新單打斷。';
    push(`${resumed?'恢復':'開始'}備餐 ${current.id} 號`,reason,1,current.id);
   }
   if(!current){if(state.orders.every(o=>o.status==='done'))break;state.minute++;push('備餐員等候下一張訂單','目前沒有已到達的待處理工作。',1);continue;}
   const beforeAlerts=state.orders.filter(o=>o.status==='waiting'&&o.waiting>=threshold).map(o=>o.id);
   for(const o of state.orders)if(o.status==='waiting')o.waiting++;
   current.remaining--;state.minute++;
   push(`${current.id} 號正在核對與裝袋`,`${current.name}：已完成 ${current.total-current.remaining} / ${current.total} 分鐘的工作，剩 ${current.remaining} 分鐘。其他顧客繼續在取餐區等候。`,2,current.id);
   if(kind==='aging'){
    const newlyLate=state.orders.filter(o=>o.status==='waiting'&&o.waiting>=threshold&&!beforeAlerts.includes(o.id));
    if(newlyLate.length)push(`${newlyLate.map(o=>o.id).join('、')} 號變紅：久候提醒`,`累積排程等待達 ${threshold} 分鐘。${policy==='aging'?'目前工作完成後，會優先選久候訂單；不打斷正在裝袋的工作。':'目前仍採短單優先；顏色提醒本身不會改變排序。'}`,4,newlyLate[0].id);
   }
   if(current.remaining===0){current.status='done';current.completed=state.minute;state.active=null;push(`${current.id} 號完成，請到櫃檯取餐`,`${current.name}已完成核對與裝袋，從下單到取餐共 ${current.completed-current.arrival} 分鐘；其中 ${current.waiting} 分鐘在等待備餐員。`,3,current.id);}
   if(state.orders.every(o=>o.status==='done'))break;
  }
  push('本輪所有訂單皆已交付','比較每位顧客的取餐時間、備餐順序與長單等待。可切換規則，以同一批訂單重跑一次。',4);
  return frames;
 }
 return {simulate};
})();
