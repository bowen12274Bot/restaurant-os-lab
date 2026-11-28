const ff=id=>document.getElementById(id);
const fastScenes={
 fcfs:{title:'小薯排在兩份套餐後面，照下單順序何時能取餐？',tag:'01 / FCFS',options:[['fcfs','FCFS：先下單先備餐']],story:['週六中午，麥當勞櫃檯依序收到 A 的大麥克套餐、B 的麥香雞套餐、C 的一份小薯。','一位備餐員依下單順序，完成 A 的整袋餐點才接著做 B、C。','看 C 的小薯雖然簡單，仍會等前面的套餐完成。'],concept:'訂單＝工作；最後備餐與裝袋人員＝單一執行資源。FCFS 依已到達訂單的先後選擇，開始後不搶先切換。',limit:'以單一最後備餐員簡化現場；各站食材皆已備妥，預估時間為教學設定，不是特定品牌的真實作業時間。'},
 sjf:{title:'大單還沒開始，小單可不可以先出？',tag:'02 / SJF',options:[['sjf','SJF：先完成預估時間最短的訂單'],['fcfs','比較：依下單順序 FCFS']],story:['A 有六個漢堡、三份薯條與六杯飲料；B 只買小薯，C 只買可樂。三筆都已到達。','A 尚未開始最後裝袋。備餐員可先選只需一分鐘的小單，完成後再處理大單。','比較 B、C 提早多少取餐，以及 A 被延後多久。相同時間依原順序處理。'],concept:'SJF 在工作尚未開始時，選擇預估時間最短的已到達訂單。一旦開始，本示範會做完整張訂單，與 SRTF 的途中切換不同。',limit:'預估時間是假設已知。此處皆為食材備妥、可立刻開始的工作；不將尚未到達的訂單拿來排序。'},
 srtf:{title:'大單裝到一半收到小薯訂單，該暫停大單嗎？',tag:'03 / SRTF · 候選模型',options:[['srtf','候選 SRTF：較短新單可暫停原工作'],['sjf','比較：不打斷已開始的工作']],story:['A 的多份套餐已開始裝袋，兩分鐘後 B 才下單買小薯；薯條站已備妥餐點。','A 還需六分鐘，B 只需一分鐘。選 SRTF 時，先暫停 A、完成 B，再恢復 A。','觀察 A 的半成品餐袋會保留進度，不會重新從零開始。'],concept:'SRTF 比較剩餘工作時間。這裡的中斷是主動停止可持續進行的裝袋；若只是趁等待漢堡時做小單，便不是搶佔。',limit:'附錄將主動中斷裝袋列為待驗證的候選情境。本頁是明確假設下的演算法模型，不能視為連鎖餐廳已證實採用的 SOP。'},
 aging:{title:'小單一直進來，誰注意到久候的大單？',tag:'04 / PRIORITY + AGING · 思想類比',options:[['aging','類比模型：久候訂單提高優先順序'],['sjf','比較：持續選擇短單，紅色僅提醒']],story:['A 的大麥克套餐先等食材備齊，最後裝袋要六分鐘，旁邊每分鐘又新增小薯或飲料訂單；小單各只需一分鐘。','到達久候門檻後，廚房顯示器會變紅。類比模式於下一次選單時優先選久候工作。','比較「只變色提醒」與「真的調整選單規則」：兩者不一定產生相同結果。'],concept:'久候警示不等於自動排程。Aging 模式是把隨等待增加而受重視的思想，具體化為本頁的教學規則；不搶佔目前工作。',limit:'附錄中的訂單變色提醒，不足以證明實際系統自動實作 Aging。本頁用累積等待備餐員的分鐘數作門檻；時間與排程規則均為教學假設。'}
};
const fastTopics = {
  "fcfs": "FCFS",
  "sjf": "SJF ／ FCFS",
  "srtf": "SRTF（候選）／ SJF",
  "aging": "Priority + Aging（類比）／ SJF"
};
const fastAlgorithms = {
  "fcfs": "FCFS（先到先服務）・依下單順序",
  "sjf": "SJF（最短工作優先）・已開始的訂單做完才換單",
  "srtf": "SRTF（最短剩餘時間優先）・主動暫停裝袋的候選模型",
  "aging": "Priority Scheduling + Aging（優先權排程與老化）・久候加權的教學類比"
};
let fastKind='fcfs',fastPolicy='fcfs',fastFrames=[],fastPos=0,fastTimer=null;
function stopFastFood(){clearInterval(fastTimer);fastTimer=null;ff('ffPlay').textContent='▶ 自動播放';}
function resetFastFood(){stopFastFood();fastPos=0;fastFrames=FastFoodModel.simulate(fastKind,fastPolicy,{threshold:Number(ff('ffThreshold').value)});renderFastFood();}
function loadFastFood(kind){fastKind=kind;fastPolicy=fastScenes[kind].options[0][0];ff('ffPolicy').innerHTML=fastScenes[kind].options.map(([value,label])=>`<option value="${value}">${label}</option>`).join('');resetFastFood();}
const ffTime=m=>{const t=720+m;return Math.floor(t/60)+':'+String(t%60).padStart(2,'0');};
function fastPerson(order,plate=false){return `<div class="ff-customer" style="--shirt:${['#729582','#ac8d67','#8296ae'][order.rank%3]}"><i class="ff-person">${plate?'<em>🛍</em>':''}</i><b>${order.id} 號</b><small>${plate?'已取餐':order.source}</small></div>`;}
function renderFastFood(){
 const s=fastFrames[fastPos],def=fastScenes[fastKind],active=s.orders.find(o=>o.id===s.active),arrived=s.orders.filter(o=>o.status!=='upcoming'),waiting=arrived.filter(o=>o.status!=='done'),done=arrived.filter(o=>o.status==='done'),selected=s.orders.find(o=>o.id===s.selected);
 ff('fastScenarios').innerHTML=Object.entries(fastScenes).map(([key,d],i)=>`<button data-fast="${key}" class="${key===fastKind?'active':''}" aria-pressed="${key===fastKind}">${ {fcfs:'依序備餐',sjf:'小單優先',srtf:'中途插單',aging:'久候的大單'}[key] }<span class="algorithm-caption">${fastTopics[key]}</span></button>`).join('');
 document.getElementById('fastfoodAlgorithm').textContent = fastAlgorithms[fastPolicy] + (fastKind==='aging' && fastPolicy==='sjf' ? '（紅色僅提醒）' : '');
 ff('ffTag').textContent=def.tag;ff('ffTitle').textContent=def.title;ff('ffStory').innerHTML=def.story.map((t,i)=>`<article><span>0${i+1} ／ ${['現場背景','備餐員怎麼做','觀察重點'][i]}</span><p>${t}</p></article>`).join('');
 ff('ffThresholdLabel').hidden=fastKind!=='aging';ff('ffFlow').innerHTML=['下單進入系統','選擇下一張','核對與裝袋','叫號交付','提醒／完成'].map((label,i)=>`<span class="${s.stage===i?'current':''}">${i+1}. ${label}</span>`).join('');
 ff('ffClock').textContent=`現場時間 ${ffTime(s.minute)} · 每個工作單位代表一分鐘`;ff('ffAction').textContent=s.title;ff('ffReason').textContent=s.reason;
 ff('ffSources').innerHTML=['櫃檯','點餐機','外送平台'].map((name,i)=>`<div class="ff-source"><span>${['🧑‍💼','▣','🛵'][i]}</span><b>${name}</b><small>${arrived.filter(o=>o.source===name).map(o=>o.id+' 號').join('、')||'本輪尚無訂單'}</small></div>`).join('');
 ff('ffKitchenBoard').innerHTML=arrived.map(o=>{const late=o.status!=='done'&&o.waiting>=s.threshold;return `<div class="ff-ticket ${late&&fastKind==='aging'?'overdue':''} ${o.status==='running'?'current':''} ${o.status==='done'?'finished':''}"><b>${o.id} 號 <span>${o.status==='done'?'已交付':o.status==='running'?'裝袋中':o.firstStart!==null?'暫停，待恢復':'待備餐'}</span></b><p>${o.items.map(x=>`${x.icon}×${x.qty}`).join(' ')}</p><small>預估 ${o.total} 分 · 剩 ${o.remaining} 分</small><small>排程等待 ${o.waiting} 分${late&&fastKind==='aging'?' · 久候警示！':''}</small></div>`;}).join('')||'<span class="ff-empty">等待第一筆訂單進入</span>';
 const stations=[['🍔','漢堡站','漢堡已備妥'],['🍟','薯條站','薯條已備妥'],['🥤','飲料站','飲料可立即提供']];ff('ffStations').innerHTML=stations.map(([icon,name,note])=>`<div class="ff-station"><b>${name}</b><div class="ff-station-food">${icon} ${icon} ${icon}</div><small>✓ ${note}</small></div>`).join('');
 const packing=active||(s.stage===3?selected:null);
 ff('ffWorker').className=`ff-worker ${active?'working':''}`;
 ff('ffPacking').innerHTML=packing?`<div class="ff-bag ${active?'packing':''}"><strong>${packing.id} 號</strong><span>🛍</span><small>${packing.items.map(x=>`${x.icon}×${x.qty}`).join(' ')}</small></div><b>${packing.name}</b><div class="ff-progress"><i style="width:${(packing.total-packing.remaining)/packing.total*100}%"></i></div><small>已做 ${packing.total-packing.remaining} / ${packing.total} 分鐘 · 剩 ${packing.remaining} 分鐘</small>`:'<div class="ff-bag idle"><span>🛍</span></div><b>備餐員等待下一張訂單</b><small>先確認工作，再開始裝袋</small>';
 const paused=s.orders.filter(o=>o.status==='waiting'&&o.firstStart!==null);ff('ffPaused').innerHTML=paused.length?paused.map(o=>`<div class="ff-paused-bag"><span>🛍 ${o.id} 號餐袋</span><b>保留 ${o.total-o.remaining} / ${o.total} 分鐘進度</b><small>等備餐員回來，剩 ${o.remaining} 分鐘</small></div>`).join(''):'<span class="ff-empty">暫存架：目前沒有裝到一半的餐袋</span>';
 const pickup=s.stage===3?selected:null;ff('ffPickupScreen').innerHTML=`<small>請到櫃檯取餐</small><strong>${pickup?pickup.id+' 號':'請稍候'}</strong><span>${pickup?'餐點已完成核對':'餐點完成才會叫號'}</span>`;
 ff('ffWaitPeople').innerHTML=waiting.map(o=>`<div class="ff-wait-party ${o.status==='running'?'being-packed':''}">${fastPerson(o)}<span>${o.status==='running'?'正在備餐':o.firstStart!==null?'暫停後繼續等候':'等候備餐'} · 已等餐 ${s.minute-o.arrival} 分</span></div>`).join('')||'<span class="ff-empty">等候椅目前沒有顧客</span>';
 ff('ffFinishedPeople').innerHTML=done.map(o=>`<div class="ff-wait-party">${fastPerson(o,true)}<span>${ffTime(o.completed)} 取餐 · 共 ${o.completed-o.arrival} 分鐘</span></div>`).join('')||'<span class="ff-empty">領到完整餐點後，顧客才會出現在這裡。</span>';
 ff('ffProgress').textContent=`${fastPos} / ${fastFrames.length-1}`;ff('ffWaiting').textContent=`${waiting.length} 人`;ff('ffServed').textContent=`${done.length} / ${s.orders.length}`;ff('ffAverage').textContent=done.length?`${(done.reduce((n,o)=>n+o.completed-o.arrival,0)/done.length).toFixed(1)} 分`:'—';
 ff('ffTimeline').innerHTML=Array.from({length:s.minute},(_,minute)=>{const tick=fastFrames.find(f=>f.minute===minute+1&&f.title.includes('正在核對與裝袋'));return `<div class="ff-tick ${tick?'order-'+tick.selected:'idle'}"><b>${tick?tick.selected:'空'}</b><small>${minute}–${minute+1}</small></div>`;}).join('')||'<span class="ff-empty">播放後，這裡會留下備餐員每分鐘處理的訂單。</span>';
 ff('ffResults').innerHTML=arrived.map(o=>`<tr><th>${o.id}</th><td>${ffTime(o.arrival)}</td><td>${o.firstStart===null?'—':ffTime(o.firstStart)}</td><td>${o.completed===null?'—':ffTime(o.completed)}</td><td>${o.waiting} 分</td><td>${o.completed===null?'尚未取餐':`${o.completed-o.arrival} 分`}</td></tr>`).join('');
 ff('ffConcept').textContent=def.concept;ff('ffCode').textContent=fastPolicy==='srtf'?'新單到達 → 比較剩餘工作時間\n新單較短 → 暫停原單並保留進度\n完成小單 → 恢復剩餘最短的工作':fastPolicy==='aging'?'目前工作做完 → 檢查等待時間\n有久候工作 → 按下單先後優先處理\n沒有久候工作 → 選時間最短的工作':fastPolicy==='fcfs'?'選已到達且下單最早的訂單\n完成整筆備餐與裝袋 → 叫號交付\n再選下一張訂單':'從已到達訂單選預估時間最短者\n完成整筆工作，途中不切換\n相同時間依下單順序選擇';
 ff('ffLimit').textContent=def.limit+(fastKind==='aging'?' A 下單到取餐的總時間另含最初等食材的兩分鐘。':'');ff('ffLog').innerHTML=fastFrames.slice(0,fastPos+1).map(f=>`<li>${ffTime(f.minute)} · ${f.title}</li>`).join('');ff('ffLog').scrollTop=ff('ffLog').scrollHeight;ff('ffNext').disabled=fastPos===fastFrames.length-1;ff('ffPlay').disabled=fastPos===fastFrames.length-1;
}
function nextFastFood(){if(fastPos<fastFrames.length-1)fastPos++;if(fastPos===fastFrames.length-1)stopFastFood();renderFastFood();}
ff('fastScenarios').onclick=e=>{const button=e.target.closest('button');if(button)loadFastFood(button.dataset.fast)};ff('ffPolicy').onchange=e=>{fastPolicy=e.target.value;resetFastFood()};ff('ffReset').onclick=resetFastFood;ff('ffNext').onclick=()=>{stopFastFood();nextFastFood()};ff('ffPlay').onclick=()=>{if(fastTimer){stopFastFood();return}fastTimer=setInterval(nextFastFood,Number(ff('ffSpeed').value));ff('ffPlay').textContent='Ⅱ 暫停'};ff('ffSpeed').onchange=()=>{if(fastTimer){stopFastFood();ff('ffPlay').click()}};ff('ffThreshold').onchange=resetFastFood;loadFastFood('fcfs');
