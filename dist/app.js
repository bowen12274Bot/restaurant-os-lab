const $=id=>document.getElementById(id);
const scenarios=[
 {name:'先到先服務',question:'十組顧客依序候位，下一張空桌該通知哪一組？',tag:'01 / FCFS',desc:'晚上七點，顧客依登記順序候位。每次桌位整理完成，就讓隊伍最前方且人數符合容量的顧客入座。',options:[['fcfs','依到店登記順序']],capacity:6,clock:'19:00',groups:Array.from({length:10},(_,i)=>[String.fromCharCode(65+i),2,'18:'+String(50+i)])},
 {name:'公平與桌位效率',question:'六人桌空出時，該讓久候的兩人先坐，還是安排六人家庭？',tag:'02 / PRIORITY',desc:'19:20，兩人情侶已等了二十分鐘，六人家庭稍後抵達。一張六人桌剛整理完成，你會如何安排？',options:[['fcfs','FCFS：先到的顧客優先'],['fit','Priority：桌位匹配優先']],capacity:6,clock:'19:20',groups:[['A',2,'19:00'],['B',6,'19:10']]},
 {name:'預約與提前候位',question:'預約、線上取號和現場報到，哪個時間決定誰先入座？',tag:'04 / ARRIVAL TIME',desc:'正式預約是時段接待承諾；線上取號只是提前加入隊伍。切換制度，看看不同的排序依據。',options:[['reservation','Priority：已報到的預約顧客優先'],['ticket','FCFS：依取號時間'],['checkin','FCFS：依現場報到時間']],capacity:4,clock:'19:30',groups:[]},
 {name:'多人帶位與互斥',question:'兩位服務員同時看到同一張空桌，如何避免重複帶位？',tag:'05 / MUTEX',desc:'服務人員 A、B 同時想分配唯一一張四人桌。比較沒有同步保護、專人統一管理，以及紙本或電子系統的互斥機制。',options:[['unsafe','無保護：觀察競爭條件'],['manager','互斥：專人統一安排'],['paper','Mutex：紙本桌位表'],['mutex','Mutex：電子候位系統']],capacity:4,clock:'19:30',groups:[['A',4,'服務人員 A'],['B',4,'服務人員 B']]}
];
const restaurantTopics = [
  "FCFS",
  "FCFS ／ Priority Scheduling",
  "Priority Scheduling ／ FCFS",
  "Race Condition ／ Mutual Exclusion ／ Mutex"
];
const restaurantAlgorithms = {
  "fcfs": "FCFS（先到先服務）・依登記時間",
  "fit": "Priority Scheduling（優先權排程）・依人數匹配",
  "reservation": "Priority Scheduling（優先權排程）・已報到的預約優先",
  "ticket": "FCFS（先到先服務）・依取號時間",
  "checkin": "FCFS（先到先服務）・依現場報到時間",
  "unsafe": "Race Condition（競爭條件）・無互斥保護的對照",
  "manager": "Mutual Exclusion（互斥）・由領台統一分配",
  "paper": "Mutex（互斥鎖）・紙本桌位表類比",
  "mutex": "Mutex（互斥鎖）・電子候位系統"
};
let scene=0,policy='fcfs',groups=[],frames=[],pos=0,timer=null,extra=0;
const group=(a,i)=>({id:a[0],size:a[1],time:a[2],rank:i,reserved:false});
function stop(){clearInterval(timer);timer=null;$('play').textContent='▶ 自動播放'}
function load(i){stop();scene=i;extra=0;const s=scenarios[i];policy=s.options[0][0];$('policy').innerHTML=s.options.map(o=>`<option value="${o[0]}">${o[1]}</option>`).join('');resetGroups();build();render()}
function resetGroups(){const s=scenarios[scene];groups=s.groups.map(group);if(scene===2){groups=policy==='reservation'?[{id:'A',size:4,time:'現場 19:10',rank:0,reserved:false},{id:'B',size:4,time:'預約 19:30 · 報到 19:25',rank:1,reserved:true}]:[{id:'A',size:4,time:'取號 19:20 · 報到 19:28',rank:0,reserved:false},{id:'B',size:4,time:'取號 19:25 · 報到 19:25',rank:1,reserved:false}]}}
function build(){stop();pos=0;frames=[];const s=scenarios[scene];let seated=[],occupied=null,locked='',conflict=false;
 const push=(action,reason,line,selected=null)=>frames.push({action,reason,line,selected,seated:[...seated],occupied,locked,conflict});
 push('候位名單已就緒','點擊「下一步」逐步觀察，或使用自動播放。切換規則會重設模擬。',0);
 if(scene===3){
  if(policy==='unsafe'){
   push('A 讀取：桌位是空的','A 尚未登記分配，B 仍可能讀到相同的空桌狀態。',1,'A');
   push('B 也讀取：桌位是空的','兩人都依據空桌的舊資料決定分配，這是競爭條件的起點。',1,'B');
   occupied='A 組';seated=['A'];push('A 完成分配','A 將桌位登記給 A 組，但 B 已經讀過空桌狀態。',2,'A');
   conflict=true;occupied='A 組 ＋ B 組';seated=['A','B'];push('B 依舊資料再次分配：衝突！','一張桌子被承諾給兩組顧客。最後一次寫入甚至可能覆蓋前一筆紀錄。',2,'B');
  }else if(policy==='manager'){
   locked='A';push('A 領台統一確認空桌','B 先向領台詢問目前的桌位安排。',1,'A');
   occupied='A 組';seated=['A'];push('A 領台將 T01 登記給 A 組','只有 A 可以決定分配，四人桌已有安排。',2,'A');
   push('B 依 A 的安排帶位','B 引導已分配的 A 組入座，自己接待的 B 組繼續候位。',3,'B');
  }else{
   locked='A';push('A 取得互斥鎖',policy==='paper'?'A 取得唯一的紙本桌位表；其他人此時不能讀寫這份紀錄。':'只有一位人員能進入「確認桌位 → 登記分配」的臨界區。',1,'A');
   push('B 等待，不能同時分配','A 還在處理，B 必須等候。等待本身不會取得桌位。',1,'B');
   occupied='A 組';seated=['A'];push('A 確認空桌並完成登記','檢查與更新都在同一個受到保護的臨界區內完成。',2,'A');
   locked='';push('A 完成操作，交還分配權','紙本紀錄交給下一位，或電子系統釋放互斥鎖。',3);
   locked='B';push('B 取得分配權，重新檢查','B 現在讀到的是「已分配給 A 組」，因此不能再次分配。',2,'B');
   locked='';push('B 結束操作，避免重複安排','只有 A 組取得桌位。專人管理、紙本與電子鎖以不同方式達到互斥。',3);
  }return;
 }
 let waiting=[...groups];
 while(waiting.length){
  const eligible=waiting.filter(g=>g.size<=s.capacity);if(!eligible.length){push('沒有符合容量的顧客','剩餘顧客人數超過桌位容量，須等待合適桌位。',1);break}
  eligible.sort((a,b)=>policy==='fit'?(b.size-a.size||a.rank-b.rank):policy==='reservation'?(Number(b.reserved)-Number(a.reserved)||a.rank-b.rank):policy==='checkin'?(b.rank-a.rank):a.rank-b.rank);
  const g=eligible[0];
  push('桌位整理完成，可接受下一組','只從已到場、已報到且人數不超過桌位容量的顧客中選擇。後續回合假設前組用餐結束並完成清潔。',1);
  const reason=policy==='fit'?`${g.id} 組有 ${g.size} 人，最接近 ${s.capacity} 人桌容量；同等匹配時依登記順序。`:policy==='reservation'&&g.reserved?'B 組已報到並持有 19:30 預約資格，因此優先履行接待承諾。這裡未事先保留特定桌號。':policy==='checkin'?`${g.id} 組的現場報到時間較早。兩組在 19:30 都已到場。`:policy==='ticket'?`${g.id} 組取號時間較早，已報到後按取號順位安排。`: `${g.id} 組在目前符合條件的顧客中最早登記。`;
  push(`選中 ${g.id} 組 · ${g.size} 人`,reason,2,g.id);
  occupied=`${g.id} 組`;seated.push(g.id);push(`${g.id} 組入座`,`${g.size} / ${s.capacity} 個座位被使用，這一回合的座位使用率是 ${Math.round(g.size/s.capacity*100)}%。`,3,g.id);
  waiting=waiting.filter(x=>x.id!==g.id);
  if(waiting.length){occupied=null;push('用餐結束，桌面清潔中','示意跳過用餐時間；完成清潔後才會再次分配。候位名單保留尚未入座的顧客。',4)}
 }
 push('本輪模擬完成','可以重設、切換規則，或加入顧客重新實驗。桌位匹配優先可能讓小組久候；本示範未加入老化機制。',4);
}
function render(){const s=scenarios[scene],f=frames[pos];$('scenarios').innerHTML=scenarios.map((x,i)=>`<button class="${i===scene?'active':''}" data-scene="${i}" aria-pressed="${i===scene}">${x.name}<span class="algorithm-caption">${restaurantTopics[i]}</span></button>`).join('');document.getElementById('restaurantAlgorithm').textContent = restaurantAlgorithms[policy];
 $('chapter').textContent=s.tag;$('title').textContent=s.question;$('description').textContent=s.desc;$('clock').textContent=s.clock;$('queueTitle').textContent=scene===3?'兩位服務人員':'候位區';$('queueCount').textContent=scene===3?'共享同一張桌位表':`${groups.filter(g=>!f.seated.includes(g.id)).length} 組等候`;
 $('queue').innerHTML=groups.map(g=>`<div class="customer ${f.selected===g.id?'chosen':''} ${f.seated.includes(g.id)?'seated':''}"><b>${g.id} 組${g.reserved?' · 預約':''}</b><div class="people">${'●'.repeat(g.size)}</div><small>${g.size} 人 · ${f.seated.includes(g.id)?'已安排':'等候中'}</small><small>${g.time}</small></div>`).join('');
 $('table').className=f.conflict?'conflict':f.occupied?'occupied':'';$('table').innerHTML=`<strong>${f.occupied||'空桌'}</strong><small>T01 · ${s.capacity} 人桌</small>`;$('lock').textContent=scene===3?(policy==='unsafe'?'⚠ 無同步保護':policy==='manager'?'分配決定權：領台 A':f.locked?`🔒 ${f.locked} 持有分配權`:'🔓 分配權可取得'):'';
 $('tableNote').textContent=scene===3?'共享資料：桌位狀態與顧客分配紀錄':'座位使用率以目前入座的單組顧客計算';$('progress').textContent=`${pos} / ${frames.length-1}`;$('metricLabel').textContent=scene===3?'成功分配 / 衝突':'座位使用率';const occupant=groups.find(g=>`${g.id} 組`===f.occupied);$('metric').textContent=scene===3?(f.conflict?'重複分配':f.occupied?'1 組 / 無衝突':'0 組'):occupant?`${Math.round(occupant.size/s.capacity*100)}%`:'—';$('rule').textContent=s.options.find(o=>o[0]===policy)[1].split('：').pop();$('stepNumber').textContent=pos;$('action').textContent=f.action;$('reason').textContent=f.reason;
 const lines=scene===3?(policy==='manager'?['共享：T01 桌位紀錄','服務人員向領台 A 確認','領台 A 檢查並登記分配','服務人員 B 按登記結果帶位']:policy==='unsafe'?['共享：桌位狀態','讀取 空桌狀態','依讀取結果登記顧客','// 讀取與寫入之間可能被插入操作']:['共享：桌位狀態','取得獨占分配權；其他人等待','臨界區：重新檢查 → 有空位才登記','完成後釋放分配權']):['候位名單 ← 已報到顧客','可選名單 ← 人數 ≤ 桌位容量',policy==='fit'?'選擇：人數最匹配；同分先到先服務':policy==='reservation'?'選擇：已報到預約優先；同級依登記順序':policy==='checkin'?'選擇：現場報到時間最早':policy==='ticket'?'選擇：取號時間最早':'選擇：到店登記時間最早','更新桌位；將顧客移出候位名單','離席 → 清潔 → 下一回合'];
 $('code').innerHTML=lines.map((l,i)=>`<span class="line ${i===f.line?'highlight':''}">${l}</span>`).join('');$('log').innerHTML=frames.slice(0,pos+1).map((x,i)=>`<li>${i===0?'開始':`步驟 ${i}`} · ${x.action}</li>`).join('');$('log').scrollTop=$('log').scrollHeight;$('step').disabled=pos===frames.length-1;$('play').disabled=pos===frames.length-1;$('addForm').hidden=scene>=2;if($('addForm').querySelector)$('addForm').querySelector('button').disabled=groups.length>=12;
}
function next(){if(pos<frames.length-1)pos++;if(pos===frames.length-1)stop();render()}
$('scenarios').onclick=e=>{const b=e.target.closest('button');if(b)load(Number(b.dataset.scene))};$('policy').onchange=e=>{policy=e.target.value;extra=0;resetGroups();build();render()};$('reset').onclick=()=>{build();render()};$('step').onclick=()=>{stop();next()};$('play').onclick=()=>{if(timer){stop();return}timer=setInterval(next,Number($('speed').value));$('play').textContent='Ⅱ 暫停'};$('speed').onchange=()=>{if(timer){stop();$('play').click()}};
$('addForm').onsubmit=e=>{e.preventDefault();if(groups.length>=12)return;const id=String.fromCharCode(65+groups.length);groups.push({id,size:Number($('size').value),time:scenarios[scene].clock,rank:groups.length,reserved:false});build();render()};load(0);
