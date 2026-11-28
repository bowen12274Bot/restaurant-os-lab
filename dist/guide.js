const restaurantRender=render;
function arrivalMinute(g){
 if(scene===0){const [hour,minute]=g.time.split(':').map(Number);return hour*60+minute;}
 if(scene===1)return g.rank<2?[1140,1150][g.rank]:1160;
 if(scene===2)return policy==='reservation'?(g.id==='A'?1150:1165):(g.id==='A'?1168:1165);
 return 1170;
}
function orderValue(g){if(policy==='checkin')return arrivalMinute(g);return g.rank;}
function candidateOrder(a,b){return policy==='fit'?(b.size-a.size||a.rank-b.rank):policy==='reservation'?(Number(b.reserved)-Number(a.reserved)||a.rank-b.rank):orderValue(a)-orderValue(b);}
render=function(){
 restaurantRender();const f=frames[pos];if(!f.tables)return;
 const stories=[
  ['週六 19:00，火鍋店客滿，門口已有十組依序登記。本例假設每組兩人，A 至 J 於 18:50 至 18:59 陸續報到。','從人數符合空桌容量的顧客中，依到店登記時間安排。','觀察桌位從離席、清潔到叫號，以及十組顧客由 A 到 J 的入座順序。'],
  ['19:20，A 組情侶等了 20 分鐘，B 組六人家庭等了 10 分鐘。T01 六人桌即將可用。',policy==='fit'?'桌位匹配優先：六人家庭比兩人情侶更充分使用六人桌。':'FCFS：兩人情侶較早登記，即使只使用六人桌的兩個座位，也先安排。',policy==='fit'?'B 組先入座；留意 A 組要繼續等多久，效率提升也可能增加早到者的等待。':'A 組先入座；切換匹配優先，再比較第一張桌子分給誰。'],
  policy==='reservation'?['19:30，A 組現場客 19:10 已到；B 組前一天已預約這個週六 19:30 的四人名額，19:25 已報到。兩組都是四人。','從可用桌位中優先接待已報到的預約客，並未提前保留特定桌號。','B 組先入座。預約是接待承諾，因此不單看現場等待長短。']:['19:30，A 組 19:20 線上取號、19:28 報到；B 組 19:25 現場取號並報到。',policy==='ticket'?'按取號時間排序：A 組 19:20 比 B 組 19:25 早。':'按現場報到時間排序：B 組 19:25 比 A 組 19:28 早。',policy==='ticket'?'A 組先入座。現場等待時間從實際報到起算，與取號順位分開顯示。':'B 組先入座。兩種方式都是 FCFS，只是採用的排序時間不同。'],
  ['19:30，只有 T01 四人桌可用。服務人員 A 與 B 都想把自己的四人顧客安排到這張桌。',policy==='unsafe'?'沒有互斥：兩人可能同時讀到空桌，再各自登記。':policy==='manager'?'領台 A 負責決定和登記，B 只負責帶位。':'確認桌位與登記分配由同一人完成；其他人先等待。',policy==='unsafe'?'逐步觀察 A、B 讀取舊資料後，如何把同桌承諾給兩組顧客。':policy==='manager'?'B 向 A 確認後，按登記結果引導顧客入座。':'B 取得紀錄後重新檢查，不能把已分配的桌位再給另一組。']
 ];
 $('story').innerHTML=stories[scene].map((text,i)=>`<article><span>0${i+1} ／ ${['故事背景','這次採用的規則','觀察重點'][i]}</span><p>${text}</p></article>`).join('');
 const stages=scene===3?['共享空桌','取得分配權／讀取','登記分配','檢查結果']:['顧客候位','空桌釋出','決定叫號','顧客入座','離席與清潔'];
 $('flow').innerHTML=stages.map((label,i)=>`<span class="${i===f.line?'current':''}">${i+1}. ${label}</span>`).join('');
 $('now').innerHTML=`<span>現在發生什麼？</span><b>${f.action}</b><p>${f.reason}</p>`;
 const waiting=groups.filter(g=>!f.seated.includes(g.id)).sort(candidateOrder);
 const getWait=g=>{const seatFrame=frames.slice(0,pos+1).find(x=>x.seated.includes(g.id));return Math.max(0,(seatFrame?seatFrame.minute:f.minute)-arrivalMinute(g));};
 const people=waiting.reduce((n,g)=>n+g.size,0),maxWait=waiting.length?Math.max(...waiting.map(getWait)):0;
 $('waitingSummary').innerHTML=`<b>門口候位看板</b><span>等候 <strong>${waiting.length}</strong> 組 ／ <strong>${people}</strong> 人</span><span>最久已等 <strong>${maxWait}</strong> 分鐘</span><small>等待時間依模擬時鐘更新；入座後停止累計。</small>`;
 $('queueTitle').textContent=scene===3?'櫃檯兩組待安排顧客':'現場候位區';
 const target=f.tables.find(t=>t.id===f.focus);
 const display=[...waiting,...groups.filter(g=>f.seated.includes(g.id))];
 $('queue').innerHTML=display.map(g=>{
  const seated=f.seated.includes(g.id),calling=!seated&&f.selected===g.id&&f.line===2,rank=waiting.findIndex(x=>x.id===g.id)+1;
  const assigned=f.tables.find(t=>t.guest===`${g.id} 組`),admission=frames.slice(0,pos+1).find(x=>x.seated.includes(g.id));
  const seatTable=admission?.tables.find(t=>t.guest===`${g.id} 組`);
  const label=seated?(assigned?'用餐中':'已入座／已離席'):calling?'正在叫號':'現場等候';
  const why=seated?`${seatTable?.id||'T01'} · ${timeText(admission.minute)} 已安排`:scene===3?(f.locked&&f.locked!==g.id?'等待分配權':'等待確認桌位'):target&&g.size>target.capacity?`本次 ${target.id} 容量不足，等待合適桌位`:calling?`請前往 ${f.focus}，由服務人員帶位`:policy==='fit'?'按人數匹配優先，依釋出的桌位決定':g.reserved?'已報到 · 持有 19:30 預約資格':'已報到 · 等待叫號';
  return `<article class="wait-card ${seated?'done':''} ${calling?'calling':''}"><div class="wait-heading"><b>${g.id} 組 · ${g.size} 人</b><span>${label}</span></div><div class="waiting-bench" aria-label="${g.size} 位顧客${label}">${Array.from({length:g.size},()=>'<i class="waiting-person"><em></em></i>').join('')}</div><div class="wait-numbers"><strong>${getWait(g)}<small>分鐘${seated?'候位後入座':'已等待'}</small></strong><b>${seated?'✓':scene===3?'—':`#${rank}`}<small>${seated?'已安排':policy==='fit'?'匹配優先序':scene===3?'待分配':'候位順位'}</small></b></div><p>${scene===3?'顧客交由服務人員 '+g.id+' 接待':g.rank>=scenarios[scene].groups.length&&scene<2?'本輪追加 · 已報到':g.time}</p><div class="wait-reason">${why}</div></article>`;
 }).join('');
 if(policy==='fit')$('queueCount').textContent='優先序依空桌容量變動';
};
load(0);
