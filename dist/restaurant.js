// Restaurant-wide discrete events. Snapshots keep every table visible in every step.
const singleTableBuild=build, singleTableRender=render;
function initialTables(){
 const sizes=[scenarios[scene].capacity,2,4,6,2,4,4,6];
 const start=scene===0?1140:scene===1?1160:1170;
 return sizes.map((capacity,i)=>({id:`T${String(i+1).padStart(2,'0')}`,capacity,status:i===0&&scene!==0?'cleaning':'dining',guest:i===0&&scene!==0?'':`原客 ${i+1}`,people:scene===0?capacity:i===0?0:Math.max(2,capacity-(i%3===0?2:0)),due:start+(i===0?(scene===0?1:0):5+i*3)}));
}
const timeText=m=>`${String(Math.floor(m/60)).padStart(2,'0')}:${String(m%60).padStart(2,'0')}`;
build=function(){
 if(scene===3){singleTableBuild();const tables=initialTables();tables[0].status='free';for(const f of frames){f.tables=tables.map(t=>({...t}));const t=f.tables[0];t.status=f.conflict?'conflict':f.occupied?'dining':'free';t.guest=f.occupied||'';t.people=f.occupied?4:0;f.focus=f.line>0?'T01':null;f.minute=1170;}return;}
 stop();pos=0;frames=[];
 let tables=initialTables(),seated=[],waiting=[...groups],minute=scene===0?1140:scene===1?1160:1170,focus=null;
 const baseMinute=minute;
 const push=(action,reason,line,selected=null)=>frames.push({action,reason,line,selected,seated:[...seated],occupied:line===3?`${selected} 組`:null,locked:'',conflict:false,minute,focus,tables:tables.map(t=>({...t}))});
 push(scene===0?`19:00，火鍋店客滿，${groups.length===10?'十':groups.length}組顧客已候位`:'晚餐尖峰：全店八桌，顧客正在候位',scene===0?'門口依登記順序發號碼牌。等顧客離席並清潔桌面後，櫃檯才叫號。':'餐廳共有 2、4、6 人桌。原有顧客持續用餐，T01 正在清潔；每一桌都保留自己的狀態與離席時間。',0);
 // At a timestamp, clean tables may be allocated immediately; dining tables release independently.
 let iterations=0;
 while(waiting.length&&iterations++<200){
  const due=tables.filter(t=>t.due<=minute&&t.status!=='free');
  for(const t of due){focus=t.id;if(t.status==='dining'){const departed=t.guest;t.status='cleaning';t.people=0;t.guest='';t.due=minute+2;push(`${t.id} · ${departed} 離席`,`${t.capacity} 人桌進入清潔，預計兩分鐘後可重新接待。其他桌的顧客仍繼續用餐。`,4);}else if(t.status==='cleaning'){t.status='free';t.due=Infinity;push(`${t.id} 清潔完成`,`${t.capacity} 人桌現在可以分配給候位顧客。`,1);}}
  for(const t of tables.filter(t=>t.status==='free')){
   const eligible=waiting.filter(g=>g.size<=t.capacity);if(!eligible.length)continue;
   eligible.sort((a,b)=>policy==='fit'?(b.size-a.size||a.rank-b.rank):policy==='reservation'?(Number(b.reserved)-Number(a.reserved)||a.rank-b.rank):policy==='checkin'?b.rank-a.rank:a.rank-b.rank);
   const g=eligible[0];focus=t.id;
   const reason=policy==='fit'?`選擇人數最接近 ${t.capacity} 人桌容量的 ${g.id} 組；相同人數依登記順序。`:policy==='reservation'&&g.reserved?'已報到的預約顧客優先履行接待承諾，這裡沒有預留特定桌號。':policy==='ticket'?'兩組都已報到，依線上或現場取號的先後順序安排。':policy==='checkin'?'兩組都已到場，依現場報到時間先後安排。':`在能使用 ${t.capacity} 人桌的顧客中，${g.id} 組最早登記。`;
   push(`選中 ${g.id} 組 → ${t.id}`,reason,2,g.id);
   t.status='dining';t.guest=`${g.id} 組`;t.people=g.size;t.due=minute+18+g.size*2;seated.push(g.id);waiting=waiting.filter(x=>x.id!==g.id);
   push(`${g.id} 組入座 ${t.id}`,`${g.size} 人使用 ${t.capacity} 人桌，預計 ${timeText(t.due)} 離席。全店其他桌位繼續依各自時間運作。`,3,g.id);
  }
  if(!waiting.length)break;
  const upcoming=tables.filter(t=>t.status!=='free'&&Number.isFinite(t.due)).map(t=>t.due);
  if(!upcoming.length){push('目前沒有符合人數的桌位','剩餘顧客需等待其他容量的桌位，本餐廳不提供併桌。',1);break;}
  minute=Math.min(...upcoming);focus=null;
 }
 focus=null;push(waiting.length?'候位暫停':'候位顧客均已入座',`經過 ${minute-baseMinute} 分鐘的模擬。餐廳繼續營業，已入座顧客仍在用餐。可切換規則比較分配結果。`,4);
};
render=function(){
 singleTableRender();const f=frames[pos];if(!f.tables)return;
 $('clock').textContent=`模擬時間 ${timeText(f.minute)}`;
 $('restaurant').innerHTML=f.tables.map(t=>{
  const chair=(start,count)=>Array.from({length:count},(_,i)=>`<i class="chair ${start+i<t.people?'person':''}"></i>`).join('');
  const half=t.capacity/2;const status=t.status==='free'?'可入座':t.status==='cleaning'?'清潔中':t.status==='conflict'?'重複分配！':`${t.people} 人用餐`;
  return `<div class="dining-table ${t.status} ${f.focus===t.id?'focus':''}" aria-label="${t.id}，${t.capacity} 人桌，${status}${t.guest?'，'+t.guest:''}"><div class="table-surface"><div class="chairs">${chair(0,half)}</div><b>${t.id} · ${t.capacity} 人桌</b><small>${t.guest|| (t.status==='free'?'等候帶位':'整理桌面')}</small>${t.status==='dining'?'<span class="pot"></span>':''}<div class="chairs bottom">${chair(half,half)}</div></div><div class="table-status">${status}${scene!==3&&t.status==='dining'?` · ${timeText(t.due)} 離席`:''}</div></div>`;
 }).join('');
 const capacity=f.tables.reduce((n,t)=>n+t.capacity,0),people=f.tables.reduce((n,t)=>n+t.people,0),busy=f.tables.filter(t=>t.status==='dining').length;
 if(scene!==3){$('metricLabel').textContent='全店座位使用率';$('metric').textContent=`${Math.round(people/capacity*100)}%`;}
 $('tableNote').textContent=`全店 ${f.tables.length} 桌 · ${capacity} 席｜${people} 人用餐 · ${busy} 桌使用中 · ${f.tables.filter(t=>t.status==='free').length} 桌可入座。${scene===3?'本情境僅 T01 可分配，其他桌皆在用餐。':'清潔需 2 分鐘；新客用餐 22–30 分鐘，為教學示範設定。'}`;
};
load(0);
