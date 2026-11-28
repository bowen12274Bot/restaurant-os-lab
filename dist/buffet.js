const bf=id=>document.getElementById(id);
const buffetScenes={
 supply:{title:'烤雞快吃完了，補菜來得及嗎？',tag:'01 / PRODUCER–CONSUMER',options:[['buffer','生產者－消費者：觀察補菜與取餐']],story:['週六晚間，飯店自助餐檯先放六份香草烤雞，每位顧客取一份；只剩兩份以下時，外場通知廚房。','廚房需要時間製作下一批，服務人員送到餐檯後才能供顧客取用。餐盤最多放六份。','觀察空盤時顧客停在哪裡；調高人潮或拉長製作時間，看看等待如何改變。'],concept:'廚房＝生產者；有限餐盤＝緩衝區；取餐顧客＝消費者。空盤時消費者等待，滿盤時生產者保留餐點等待空間。',code:'顧客：有餐點 → 取一份；空盤 → 等候\n外場：剩餘 ≤ 2 且無未完成訂單 → 通知廚房\n廚房：製作六份 → 等待餐盤空間\n外場：補上 min(剩餘餐點, 空位)，不超過容量',limit:'本模擬每分鐘有一批顧客抵達，持續六分鐘；每人取一份。製作、搬運與取餐依事件展示，並非真正的平行執行。其他料理作為現場背景。'},
 jobs:{title:'唐揚雞與炸蝦都沒了，先炸哪一道？',tag:'02 / FCFS vs PRIORITY',options:[['fcfs','FCFS：依補菜通知先後'],['priority','Priority：現場等待人數優先']],story:['19:29 先收到唐揚雞補菜通知；19:30 炸蝦也空盤，且已有顧客排隊等候。','炸區只有一位廚師與一台可用炸鍋。同一時間只處理一道，開始後不中斷。','切換兩種規則，觀察先下鍋的料理，以及炸蝦顧客最後等了幾分鐘。'],concept:'補菜工作＝待排程工作；唯一炸鍋＝有限執行資源。FCFS 依通知先後，優先權排程在選工作時依現場需求決定。',code:'待補工作 = [唐揚雞(19:29), 炸蝦(19:30)]\nFCFS：選通知最早的工作\nPriority：選等待顧客最多的工作\n占用炸鍋 → 完成 → 送餐 → 再選下一道',limit:'這是依附錄建立的合理決策情境，不代表特定飯店的實際 SOP。兩筆工作在廚師開始前都已提出；採非搶先排程，同等需求以通知時間決定。'},
 tongs:{title:'兩人同時要夾烤雞，唯一的餐夾該由誰先用？',tag:'03 / MUTEX · BINARY SEMAPHORE · PETERSON',options:[['mutex','Mutex：拿到餐夾的人先用'],['binary','Binary Semaphore：可用值 1／0'],['peterson','禮讓動畫：Peterson 協調思想類比']],story:['19:40，A、B 兩位顧客同時走到剛補好的香草烤雞前，兩人都想取餐。','食物足夠，但公用餐夾只有一支。拿到的人先夾，另一位須等待歸還。','看餐夾跟著誰移動；切換二元號誌或 Peterson 類比，觀察同一個互斥需求如何表示。'],concept:'公用餐夾＝共享資源；夾菜過程＝臨界區。Mutex 保證單人使用，二元號誌用 1／0 表示許可。Peterson 用 flag 與 turn 解釋兩者的協調思想。',code:'取得使用權（可用 1 → 0）\n只有持有者可進入取餐臨界區\n夾一份烤雞\n歸還餐夾（可用 0 → 1）',limit:'現實中的手勢禮讓僅類比 Peterson 的協調思想，不等於顧客完整執行演算法。本教學變數交錯假設理想共享記憶體，沒有模擬實際硬體記憶體順序。Mutex 的所有權與二元號誌的一般語意不同。'}
};
const buffetTopics = {
  "supply": "Producer–Consumer",
  "jobs": "FCFS ／ Priority Scheduling",
  "tongs": "Mutex ／ Binary Semaphore ／ Peterson（類比）"
};
const buffetAlgorithms = {
  "buffer": "Producer–Consumer（生產者－消費者）・有限容量餐檯",
  "fcfs": "FCFS（先到先服務）・依補菜通知順序",
  "priority": "Priority Scheduling（優先權排程）・依等候人數",
  "mutex": "Mutex（互斥鎖）・一人持有餐夾",
  "binary": "Binary Semaphore（二元號誌）・餐夾許可 0／1",
  "peterson": "Peterson’s Algorithm（彼得森演算法）・兩人禮讓的思想類比"
};
let buffetKind='supply',buffetPolicy='buffer',buffetFrames=[],buffetPos=0,buffetTimer=null;
function stopBuffet(){clearInterval(buffetTimer);buffetTimer=null;bf('bfPlay').textContent='▶ 自動播放'}
function resetBuffet(){stopBuffet();buffetPos=0;buffetFrames=BuffetModel.simulate(buffetKind,buffetPolicy,{crowd:Number(bf('bfCrowd').value),cookTime:Number(bf('bfCook').value)});renderBuffet();}
function loadBuffet(kind){buffetKind=kind;buffetPolicy=buffetScenes[kind].options[0][0];bf('bfPolicy').innerHTML=buffetScenes[kind].options.map(([id,text])=>`<option value="${id}">${text}</option>`).join('');bf('bfCrowd').innerHTML=[1,2,3].map(n=>`<option value="${n}">${kind==='jobs'?n+2:n} 人</option>`).join('');bf('bfCrowd').value='2';resetBuffet();}
const bfTime=m=>`${String(Math.floor(m/60)).padStart(2,'0')}:${String(m%60).padStart(2,'0')}`;
function bfGuest(p,state){const served=p.status==='served',wait=(served?p.servedAt:state.minute)-p.arrived;return `<div class="guest ${p.status==='taking'?'taking':''}" style="--shirt:${['#78937a','#af936c','#8194ac'][p.id.charCodeAt(0)%3]}"><span class="guest-figure">${served?'<i class="guest-plate">🍽</i>':state.holder===p.id&&buffetPolicy!=='peterson'?'<i class="guest-plate">🥢</i>':''}</span><b>${p.id}</b><small>${served?'等了':'已等'} ${wait} 分</small></div>`;}
function renderBuffet(){
 const s=buffetFrames[buffetPos],def=buffetScenes[buffetKind],active=s.dishes.find(d=>d.id===s.chef.dish),waiting=s.people.filter(p=>p.status!=='served');
 bf('buffetScenarios').innerHTML=Object.entries(buffetScenes).map(([id,d],i)=>`<button data-buffet="${id}" class="${buffetKind===id?'active':''}" aria-pressed="${buffetKind===id}">${ {supply:'補菜與取餐',jobs:'補菜工作排序',tongs:'共用餐夾'}[id] }<span class="algorithm-caption">${buffetTopics[id]}</span></button>`).join('');
 document.getElementById('buffetAlgorithm').textContent = buffetAlgorithms[buffetPolicy];
 bf('bfTitle').textContent=def.title;bf('bfTag').textContent=def.tag;bf('bfStory').innerHTML=def.story.map((text,i)=>`<article><span>0${i+1} ／ ${['現場發生什麼事','資源與處理方式','這次看什麼'][i]}</span><p>${text}</p></article>`).join('');
 bf('crowdLabel').hidden=buffetKind==='tongs';bf('cookLabel').hidden=buffetKind==='tongs';bf('crowdLabel').firstChild.textContent=buffetKind==='jobs'?'炸蝦等待顧客 ':'每分鐘抵達顧客 ';
 const stages=buffetKind==='tongs'?['顧客靠近','確認取餐順序','持有餐夾／其他人等待','取餐與歸還','完成']:['顧客抵達／現場需求','通知與選擇工作','廚房製作／送餐','顧客取餐','等待或本輪結束'];
 bf('bfFlow').innerHTML=stages.map((t,i)=>`<span class="${i===s.stage?'current':''}">${i+1}. ${t}</span>`).join('');
 bf('bfClock').textContent=`現場時間 ${bfTime(s.base+s.minute)} · ${buffetKind==='tongs'?'逐動作展示，同一分鐘內的先後順序':`已經過 ${s.minute} 分鐘`}`;bf('bfAction').textContent=s.title;bf('bfReason').textContent=s.reason;
 bf('chefState').textContent=buffetKind==='tongs'?'餐點已備妥，本段觀察共用工具':s.chef.status==='cooking'?'忙碌中':s.chef.status==='ready'?'已完成，等待送餐':'待命中';
 bf('equipment').className=`equipment ${s.chef.status==='cooking'?'cooking':''}`;bf('equipment').innerHTML=`<strong>${buffetKind==='jobs'?'唯一炸鍋':buffetKind==='tongs'?'出餐已完成':'烤箱 ／ 備餐工作檯'}</strong><small>${active?`${active.icon} ${active.name}`:'廚房待命'}${s.chef.ready?` · 待送 ${s.chef.ready} 份`:''}</small>`;
 const progress=s.chef.status==='cooking'?Math.round((s.chef.total-s.chef.remaining)/s.chef.total*100):s.chef.status==='ready'?100:0;
 bf('cookProgress').style.width=`${progress}%`;bf('cookProgressText').textContent=s.chef.status==='cooking'?`製作進度 ${progress}% · 尚需 ${s.chef.remaining} 分鐘`:s.chef.ready?`完成 ${s.chef.ready} 份，等待餐檯空間`:'目前沒有製作中的工作';
 bf('requests').innerHTML=s.requests.length?s.requests.map(r=>`<div class="job-slip ${r.status==='cooking'?'active':r.status==='done'?'done':''}"><b>${s.dishes.find(d=>d.id===r.dish).name}</b>${bfTime(s.base+r.notified)} 通知 · ${r.status==='pending'?'待製作':r.status==='done'?'已完成':'製作／送餐中'}</div>`).join(''):'<span class="no-queue">補菜通知單：目前無待處理需求</span>';
 const delivery=s.title.startsWith('服務人員補');bf('deliveryPerson').textContent=delivery?'🧑‍🍳 🛒':buffetKind==='tongs'?'🧑‍🍳':'🧑‍🍳';bf('deliveryPerson').parentElement.className=`delivery-lane ${delivery?'moving':''}`;bf('deliveryText').textContent=delivery?s.title:s.chef.status==='cooking'?'外場：巡視餐檯，等待下一批':buffetKind==='tongs'?'外場：餐夾請用完放回原位':'外場：巡視餐檯與補菜需求';
 bf('foodStations').innerHTML=s.dishes.map(d=>{
  const line=waiting.filter(p=>p.dish===d.id),tool=buffetKind==='tongs'&&d.id==='chicken',courtesy=tool&&buffetPolicy==='peterson';
  return `<article class="food-station ${courtesy?'courtesy-wide':''} ${d.stock===0?'empty':''}"><div class="station-label"><b>${d.icon} ${d.name}</b><span>${d.stock===0?'空盤，請等補菜':d.stock<=2?'剩餘偏少':'正常供應'}</span></div><div class="food-tray" aria-label="${d.name}剩餘 ${d.stock} 份">${Array.from({length:s.capacity},(_,i)=>`<span class="portion ${i>=d.stock?'missing':''}" aria-hidden="true">${i<d.stock?d.icon:'·'}</span>`).join('')}</div><div class="stock-caption">剩餘 <b>${d.stock}</b> / ${s.capacity} 份</div>${courtesy?buffetCourtesyScene(s):''}${tool?`<div class="tool-area ${s.holder?'busy':''}"><span class="tongs">${s.holder||courtesy?'':'🥢'}</span>${s.holder?`餐夾在 ${s.holder} 手上；其他人不能拿`:'餐夾放在餐檯邊，可拿取'}<div class="tool-details"><b>${buffetPolicy==='binary'?'二元號誌':'可用值'} = ${s.signal}</b>${buffetPolicy==='peterson'?`<span>flag[A] = ${s.flags[0]}</span><span>flag[B] = ${s.flags[1]}</span><span>turn = ${s.turn||'未指定'}</span>`:''}</div></div>`:''}<div class="customer-line"><div class="line-label"><span>↓ 顧客從這裡取餐</span><b>${line.length} 人${tool?'待完成取餐':'等候'}</b></div><div class="queue-figures">${line.length?line.map(p=>bfGuest(p,s)).join(''):'<i class="no-queue">餐檯前沒有人等候</i>'}</div></div></article>`;
 }).join('');
 bf('servedPeople').innerHTML=s.people.filter(p=>p.status==='served').map(p=>bfGuest(p,s)).join('')||'<span class="no-queue">顧客拿到餐點後，才會出現在這裡。</span>';bf('servedCount').textContent=`已取餐 ${s.served} 人`;
 bf('bfProgress').textContent=`${buffetPos} / ${buffetFrames.length-1}`;bf('bfWaiting').textContent=`${waiting.length} 人`;const waits=s.people.map(p=>(p.status==='served'?p.servedAt:s.minute)-p.arrived);bf('bfWaitTime').textContent=`${Math.max(0,...waits)} 分鐘`;
 bf('bfExtraLabel').textContent=buffetKind==='tongs'?'餐夾持有者':'已完成取餐';bf('bfExtra').textContent=buffetKind==='tongs'?(s.holder||'無人持有'):`${s.served} 人`;
 bf('bfConcept').textContent=def.concept;bf('bfCode').textContent=buffetKind==='tongs'&&buffetPolicy==='peterson'?'A：flag[A] = true; turn = B\nB：flag[B] = true; turn = A\nA 等待條件：flag[B] && turn == B\nB 等待條件：flag[A] && turn == A\n離開取餐區：flag[自己] = false':def.code;bf('bfLimit').textContent=def.limit;
 bf('bfLog').innerHTML=buffetFrames.slice(0,buffetPos+1).map(x=>`<li>${bfTime(x.base+x.minute)} · ${x.title}</li>`).join('');bf('bfLog').scrollTop=bf('bfLog').scrollHeight;bf('bfNext').disabled=buffetPos===buffetFrames.length-1;bf('bfPlay').disabled=buffetPos===buffetFrames.length-1;
}
function nextBuffet(){if(buffetPos<buffetFrames.length-1)buffetPos++;if(buffetPos===buffetFrames.length-1)stopBuffet();renderBuffet();}
bf('buffetScenarios').onclick=e=>{const b=e.target.closest('button');if(b)loadBuffet(b.dataset.buffet)};bf('bfPolicy').onchange=e=>{buffetPolicy=e.target.value;resetBuffet()};bf('bfReset').onclick=resetBuffet;bf('bfNext').onclick=()=>{stopBuffet();nextBuffet()};bf('bfPlay').onclick=()=>{if(buffetTimer){stopBuffet();return}buffetTimer=setInterval(nextBuffet,Number(bf('bfSpeed').value));bf('bfPlay').textContent='Ⅱ 暫停'};bf('bfSpeed').onchange=()=>{if(buffetTimer){stopBuffet();bf('bfPlay').click()}};bf('bfCrowd').onchange=resetBuffet;bf('bfCook').onchange=resetBuffet;loadBuffet('supply');
