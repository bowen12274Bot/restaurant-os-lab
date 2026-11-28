/* Independent additional demonstrations preserve the original three engines. */
(()=>{
 if(typeof document.querySelector!=='function')return;
 const configs=[{world:'restaurant',nav:'scenarios',label:'最合適的空桌 · Best Fit',kind:'fit'},{world:'fastfood',nav:'fastScenarios',label:'食材批次先進先出 · FIFO',kind:'fifo'}];
 for(const c of configs){
  const panel=document.getElementById(c.world+'Panel'),nav=document.getElementById(c.nav),workspace=panel.querySelector('.workspace'),lab=document.createElement('section');
  lab.className='extra-lab';lab.hidden=true;panel.append(lab);let pos=0,policy=c.kind==='fit'?'best':'fifo',timer=null,speed=2600;
  const stopExtra=()=>{clearInterval(timer);timer=null;const b=lab.querySelector('[data-extra="play"]');if(b)b.textContent='▶ 自動播放';};
  const max=()=>c.kind==='fit'?2:3;
  function render(){
   const fit=c.kind==='fit',best=policy==='best',fifo=policy==='fifo';
   const titles=fit?['六人家庭到店，三張空桌可選','先排除坐不下的桌位','選擇桌位，觀察剩餘容量']:['12:06 收到麥香魚訂單','檢查批次時間與保存期限','從保溫櫃取出一份','保溫櫃提示下一步'];
   const notes=fit?['這次已確定接待六人家庭；問題是分配哪張桌，與決定誰先入座不同。','四人桌容量不足。六人桌剩 0 席，八人桌剩 2 席。',best?'Best Fit 選 B 桌：能容納六人，且剩餘容量最少；C 桌留給後續八人團體。':'任選 C 桌也坐得下，但空出兩席；後來的八人團體將沒有合適空桌。']:['A 批魚排 12:00 製作完成並入櫃，B 批魚排 12:04 完成並入櫃；12:06 兩批魚排都在允許的保存時間內。','12:06，A 批已入櫃 6 分鐘，B 批已入櫃 2 分鐘。保溫櫃計時提示優先使用 A 批。',fifo?'先取 A 批，保留較新的 B 批。先入櫃的合格批次先使用。':'先取較新的 B 批，較舊的 A 批持續留在保溫櫃。',fifo?'A 批用完後，再取仍在保存期限內的 B 批魚排。':'A 批繼續留在櫃內，若超過允許的保存時間就必須報廢。'];
   const cards=fit?['A','B','C'].map((id,i)=>{const n=[4,6,8][i],selected=pos===2&&id===(best?'B':'C');return `<article class="extra-card ${selected?'selected':''} ${pos>=1&&i===0?'bad':''}"><span class="extra-symbol">▦</span><b>${id} 桌 · ${n} 人桌</b><small>${pos===0?'已清潔 · 可分配':i===0?'容量不足 · 排除':selected?'六人家庭已入座':`可選 · 分配後剩 ${n-6} 席`}</small></article>`;}).join(''):['A','B'].map((id,i)=>{const taken=pos>=2&&id===(fifo?'A':'B'),atRisk=pos===3&&id==='A'&&!taken;return `<article class="extra-card ${taken?'selected':''} ${atRisk?'bad':''}"><span class="extra-symbol">${taken?'🍔':'🐟'}</span><b>${id} 批魚排</b><small>${i?'12:04':'12:00'} 製作入櫃<br>${taken?'魚排已取出製作麥香魚':atRisk?'舊批滯留 · 留意計時提示':pos===3?'A 批用畢，接續使用 B 批':`已入櫃 ${i?2:6} 分鐘 · 可使用`}</small></article>`;}).join('');
   const notesOpen=lab.querySelector('.inspector-toggle')?.getAttribute('aria-expanded')==='true';
   const focused=lab.contains(document.activeElement)?document.activeElement.dataset.extra:null;
   const notesId=c.world+'ComparisonNotes';
   const choices=fit?[['best','Best Fit：剩餘容量最少'],['any','比較：任選八人桌']]:[['fifo','FIFO：先取較舊合格批次'],['new','比較：先取新批次']];
   const algorithm=fit?(best?'Best Fit（最佳適應演算法）':'Best Fit 對照組・任選可容納的八人桌'):(fifo?'FIFO（先進先出）':'FIFO 對照組・先取較新的魚排');
   const disabled=pos===max()?'disabled':'';
   lab.classList.toggle('inspector-hidden',!notesOpen);
   lab.innerHTML=`<div class="screen-controls extra-controls">
     <div class="topline"><div class="extra-heading"><h2>${fit?'六人家庭該坐哪一桌？':'先製作的魚排先使用'}</h2>
     <p class="algorithm-current"><span>演算法／概念</span> <strong>${algorithm}</strong></p></div>
     <button type="button" class="inspector-toggle" data-extra="notes" aria-controls="${notesId}" aria-expanded="${notesOpen}">${notesOpen?'收起說明':'說明與紀錄'}</button></div>
     <div class="toolbar"><label>比較規則 <select data-extra="policy">${choices.map(([v,t])=>`<option value="${v}" ${v===policy?'selected':''}>${t}</option>`).join('')}</select></label>
     <div class="playback"><button data-extra="reset">↺ 重設</button><button data-extra="next" ${disabled}>下一步 →</button>
     <button data-extra="play" class="primary" ${disabled}>${timer?'Ⅱ 暫停':'▶ 自動播放'}</button>
     <label>速度 <select data-extra="speed">${[[2600,'正常'],[4000,'慢速'],[1000,'快速']].map(([v,t])=>`<option value="${v}" ${v===speed?'selected':''}>${t}</option>`).join('')}</select></label></div></div></div>
     <div class="screen-stage extra-body"><div class="scene-cue extra-summary" aria-live="polite"><span>步驟 ${pos} / ${max()}</span><b>${titles[pos]}</b><p>${notes[pos]}</p></div>
     <div class="extra-scene"><div class="extra-row">${cards}</div></div>
     <div class="extra-hint">${fit?'桌位容量　4 人桌坐不下，6 人桌剛好，8 人桌會空出兩席。':'保存規則　已過期的魚排必須報廢，只有保存期限內的批次可以取用。'}</div></div>
     <aside class="extra-aside screen-inspector" id="${notesId}" aria-label="比較規則說明" ${notesOpen?'':'hidden'}><div class="inspector-pane"><h3>${fit?'Best Fit 最佳適應演算法':'FIFO 先進先出'}</h3>
     <p>${fit?'先決定服務哪一組，再從足以容納的空桌中選擇剩餘容量最小的桌位。':'依合格批次的入櫃時間取用。FIFO 管理食材批次，FCFS 管理待處理訂單。'}</p>
     <p>${fit?'本例用桌位分配說明資源配置。候位名單的優先權是另一個決策。':'12:00、12:04 與 12:06 為原文時間。原文未指定魚排可保存幾分鐘。'}</p>
     <h3>執行紀錄</h3><ol start="0">${titles.slice(0,pos+1).map(title=>`<li>${title}</li>`).join('')}</ol></div></aside>`;
   const control=key=>lab.querySelector('[data-extra="'+key+'"]');
   function start(){
    timer=setInterval(()=>{pos++;if(pos===max())stopExtra();render();},speed);
   }
   control('policy').onchange=e=>{stopExtra();policy=e.target.value;pos=0;render();};
   control('reset').onclick=()=>{stopExtra();pos=0;render();};
   control('next').onclick=()=>{stopExtra();pos=Math.min(max(),pos+1);render();};
   control('speed').onchange=e=>{speed=Number(e.target.value);if(timer){stopExtra();start();}render();};
   control('play').onclick=()=>{if(timer)stopExtra();else start();render();};
   if(focused){const target=control(focused);(target?.disabled?control('reset'):target)?.focus({preventScroll:true});}
  }
  const add=()=>{if(nav.querySelector('.extra-tab'))return;const b=document.createElement('button');b.className='extra-tab';b.textContent=c.kind==='fit'?'選擇空桌':'魚排批次取用';
   const caption=document.createElement('span');
   caption.className='algorithm-caption';
   caption.textContent=c.kind==='fit'?'Best Fit':'FIFO';
   b.append(caption);b.type='button';b.setAttribute('aria-pressed','false');b.onclick=e=>{e.stopPropagation();stop();stopBuffet();stopFastFood();stopFactory();workspace.hidden=true;lab.hidden=false;nav.querySelectorAll('button').forEach(x=>{x.classList.toggle('active',x===b);x.setAttribute('aria-pressed',String(x===b));});render();};if(c.kind==='fit')nav.insertBefore(b,nav.children[2]||null);else nav.append(b);};
  nav.addEventListener('click',e=>{if(e.target.closest('.extra-tab'))return;stopExtra();workspace.hidden=false;lab.hidden=true;},true);
  new MutationObserver(add).observe(nav,{childList:true});
  new MutationObserver(()=>{if(panel.hidden)stopExtra();}).observe(panel,{attributes:true,attributeFilter:['hidden']});add();
 }
 const help=document.createElement('button');help.className='present-help';help.textContent='報告導覽';document.querySelector('header').append(help);
 const d=document.createElement('dialog');d.className='present-dialog';d.innerHTML='<button aria-label="關閉">✕ 關閉</button><p class="eyebrow">PRESENTATION GUIDE</p><h2>用四個現場，說清楚作業系統</h2><p>建議報告動線約 8–10 分鐘；每個子情境可單步解說，或自動播放。切換規則會重設該項示範。</p><ol><li><b>餐廳候位：</b>先比 FCFS 與桌位匹配，再展示 Best Fit；最後用無保護與 Mutex 說明同桌重複分配。</li><li><b>自助餐：</b>調高顧客抵達速度，看到空盤等待；切到補菜排序與共用餐夾，連結生產者消費者及互斥。</li><li><b>速食備餐：</b>比較 SJF 與 FCFS，觀察 SRTF 暫停餐袋，說明久候提醒與 Aging 的差異；最後看 FIFO 食材批次。</li><li><b>叉燒工廠：</b>先讓 C 進入空烤爐看到死結，再改用安全檢查保留空位，最後示範增加暫放區。</li></ol><h3>情境原文（PDF）</h3><ul><li><a href="references/餐飲情境一_餐廳候位管理.pdf" target="_blank" rel="noopener">餐飲情境一　餐廳候位管理</a></li><li><a href="references/餐飲情境二_自助餐補菜與取餐管理.pdf" target="_blank" rel="noopener">餐飲情境二　自助餐補菜與取餐管理</a></li><li><a href="references/餐飲情境三_連鎖速食餐廳的備餐與出餐管理.pdf" target="_blank" rel="noopener">餐飲情境三　連鎖速食餐廳的備餐與出餐管理</a></li><li><a href="references/餐飲情境四_叉燒加工廠的設備調度與死結管理.pdf" target="_blank" rel="noopener">餐飲情境四　叉燒加工廠的設備調度與死結管理</a></li></ul><p>動畫會依視窗自動適應。說明面板可收合；「全螢幕」可供投影。所有數據都是教學模型，與實際營運 SOP 區分。</p>';document.body.append(d);help.onclick=()=>d.showModal();d.querySelector('button').onclick=()=>d.close();d.onclick=e=>{if(e.target===d)d.close();};
})();
