const factoryTopics = {
  unsafe: {question:'空爐先給 C 批初烤，B 批上糖後還能回爐嗎？', algorithm:'Deadlock（死結）・立即分配空爐造成循環等待'},
  serial: {question:'等上一批出貨才讓下一批進爐，能避免工位互等嗎？', algorithm:'Deadlock Prevention（死結預防）・循序加工'},
  avoid: {question:'讓 C 批占用最後一個空爐後，還有讓三批都出貨的順序嗎？', algorithm:'Deadlock Avoidance（死結避免）・銀行家演算法（Banker’s Algorithm）的安全性檢查類比'},
  buffer: {question:'上糖站忙碌時，增加一個暫放位能讓哪個批次先騰出烤爐？', algorithm:'Deadlock Prevention（死結預防）・暫放半成品以釋放工位'}
};
let factoryTimer=null,factoryPos=0,factoryPolicy='unsafe',factoryFrames=FactoryModel.simulate('unsafe');
function stopFactory(){clearInterval(factoryTimer);factoryTimer=null;document.getElementById('fxPlay').textContent='▶ 自動播放';}
let displayedFactoryFrame;
function renderFactory(){
 const $=id=>document.getElementById(id),f=factoryFrames[factoryPos];
 displayedFactoryFrame={frame:f,policy:factoryPolicy,index:factoryPos};
 $('fxQuestion').textContent=factoryTopics[factoryPolicy].question;
 $('factoryAlgorithm').textContent=factoryTopics[factoryPolicy].algorithm;
 $('fxAction').textContent=f.title;$('fxReason').textContent=f.reason;
 $('fxStep').textContent=`${factoryPos} / ${factoryFrames.length-1}`;
 $('fxDone').textContent=`${f.done.length} / 3 批`;
 $('fxStatus').textContent=f.edges.length?(factoryPolicy==='unsafe'?'循環等待':'等待轉移'):f.done.length===3?'全數完成':'可繼續加工';
 $('fxSequence').textContent=f.done.join(' → ')||'尚未完成';
 const names={oven1:'烤爐 1',oven2:'烤爐 2',sugar:'上糖工作站',buffer:'半成品暫放區'};
 $('fxStations').innerHTML=Object.entries(f.slots).map(([k,id])=>`<article class="fx-station ${id?'busy':''} ${k==='sugar'?'sugar':''} ${k==='buffer'&&factoryPolicy!=='buffer'?'unavailable':''}"><div class="fx-station-head"><b>${names[k]}</b><span>${k==='buffer'?(factoryPolicy==='buffer'?'新增 1 格':'未設置'):'容量 1 批'}</span></div><div class="fx-equipment">${k.startsWith('oven')?'♨':k==='sugar'?'◈':'▤'}</div>${id?`<div class="fx-batch batch-${id}" style="view-transition-name:batch${id}"><span>▰ ▰ ▰</span><b>${id} 批叉燒</b><small>${k==='buffer'?'初烤完成 · 等上糖':FactoryModel.route[f.phase[id]]}${f.edges.length?'完成 · 等下一站':''}</small></div>`:`<div class="fx-empty">${k==='buffer'&&factoryPolicy!=='buffer'?'不能暫移到地面或其他工位':'空位'}</div>`}</article>`).join('');
 const pending=['A','B','C'].filter(id=>!Object.values(f.slots).includes(id)&&!f.done.includes(id));
 $('fxEntry').innerHTML=`<b>入口等待</b> ${pending.map(id=>`<span class="fx-chip batch-${id}">${id} 批 · 尚未初烤</span>`).join('')||'沒有待投入批次'}`;
 $('fxExit').innerHTML=`<b>完成出貨</b> ${f.done.map(id=>`<span class="fx-chip batch-${id}">${id} 批 ✓</span>`).join('')||'尚無完成批次'}`;
 $('fxEdges').innerHTML=f.edges.length?f.edges.map(e=>`<span>${e}</span>`).join(''):'<span>無循環等待 · 箭頭代表等待對方釋放工位</span>';
 $('fxLog').innerHTML=factoryFrames.slice(0,factoryPos+1).map((x,i)=>`<li>${i}. ${x.title}</li>`).join('');
 $('fxNext').disabled=factoryPos===factoryFrames.length-1;$('fxPlay').disabled=factoryPos===factoryFrames.length-1;
 $('factoryScenarios').querySelectorAll('button').forEach(b=>{b.classList.toggle('active',b.dataset.fx===factoryPolicy);b.setAttribute('aria-pressed',String(b.dataset.fx===factoryPolicy));});
}
function nextFactory(){if(factoryPos<factoryFrames.length-1)factoryPos++;if(factoryPos===factoryFrames.length-1)stopFactory();if(document.startViewTransition&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches)document.startViewTransition(renderFactory);else renderFactory();}
if(typeof document.querySelector==='function'){
 document.getElementById('factoryScenarios').onclick=e=>{const b=e.target.closest('button');if(!b)return;stopFactory();factoryPolicy=b.dataset.fx;factoryFrames=FactoryModel.simulate(factoryPolicy);factoryPos=0;renderFactory();};
 document.getElementById('fxReset').onclick=()=>{stopFactory();factoryPos=0;renderFactory();};
 document.getElementById('fxNext').onclick=()=>{stopFactory();nextFactory();};
 document.getElementById('fxPlay').onclick=()=>{if(factoryTimer){stopFactory();return;}factoryTimer=setInterval(nextFactory,Number(document.getElementById('fxSpeed').value));document.getElementById('fxPlay').textContent='Ⅱ 暫停';};
 document.getElementById('fxSpeed').onchange=()=>{if(factoryTimer){stopFactory();document.getElementById('fxPlay').click();}};renderFactory();
}
