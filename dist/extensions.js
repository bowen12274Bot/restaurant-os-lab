/* Independent additional demonstrations preserve the original three engines. */
(()=>{
 if(typeof document.querySelector!=='function')return;
  const groupSize=6;
  const diningTables=[{name:'A',capacity:4},{name:'B',capacity:6},{name:'C',capacity:8}];
  const batches=[{name:'A',entered:'12:00',minute:0},{name:'B',entered:'12:04',minute:4}];
  const orderMinute=6;

  function guest(index){
    return `<i class="dining-guest guest-${index}" data-transfer="person-${index}" aria-hidden="true"></i>`;
  }

  function assignedTable(pos,policy){
    const suitable=diningTables.filter(table=>table.capacity>=groupSize);
    return pos===2 ? (policy==='best'?suitable.reduce((a,b)=>a.capacity<=b.capacity?a:b):diningTables[2]) : null;
  }
  function diningScene(pos,policy){
    const choice=assignedTable(pos,policy);
    const seated=pos===2;
    const room=diningTables.map(({name,capacity})=>{
      const assigned=seated&&name===choice.name;
      const spare=capacity-groupSize;
      const state=pos===0?'已整理 · 空桌':spare<0?'排除 · 少 '+(-spare)+' 席':assigned?'已入座 · 剩 '+spare+' 席':seated?'保留空桌 · '+capacity+' 席':'可容納 · 將剩 '+spare+' 席';
      function row(side){
        return Array.from({length:capacity/2},(_,i)=>{
          const occupied=assigned&&i<groupSize/2;
          return `<span class="seat-place"><i class="chair-back"></i>${occupied?guest(side*3+i):''}<i class="dish-set"></i></span>`;
        }).join('');
      }
      return `<article class="extra-card dining-bay ${assigned?'assigned':''} ${pos>0&&spare<0?'excluded':''}" data-table="${name}" aria-label="${name} 桌，${capacity} 個座位，${state}">
        <div class="table-setting" style="--places:${capacity/2}"><div class="table-wood"></div>
        <div class="seat-line north">${row(0)}</div><div class="table-middle"><i class="hotpot-ring" aria-hidden="true"></i><b class="table-id">${name} 桌</b></div><div class="seat-line south">${row(1)}</div></div>
        <div class="case-table-status"><strong>${capacity} 人桌</strong><span>${state}</span></div></article>`;
    }).join('');
    const party=seated?'':Array.from({length:groupSize},(_,i)=>guest(i)).join('');
    return `<div class="detail-board dining-board">
      <div class="dining-entry"><div class="host-counter"><i class="host-book" aria-hidden="true"></i><i class="floor-host" aria-hidden="true"></i><strong>火鍋店領台</strong></div>
      <div class="party-bench" aria-hidden="true">${party}</div><div class="arrival-sign"><small>本次帶位</small><strong>六人家庭</strong><span>${seated?'全員已入座':pos===1?'等候領台選桌':'已到齊 · 等候帶位'}</span></div></div>
      <div class="dining-floor">${room}</div>
      <div class="decision-line"><span>領台紀錄</span><strong>${seated?'已帶至 '+choice.name+' 桌':pos===1?'B、C 兩桌可以安排':'可用桌位 A、B、C'}</strong>
      <small>${seated?(choice.name==='B'?'C 桌仍可接待八人':'八人桌已使用，尚空兩席'):pos===1?'B 桌 6 − 6 = 0 席　／　C 桌 8 − 6 = 2 席':'三桌皆已清潔，可接待下一組客人'}</small></div></div>`;
  }

  function kitchenScene(pos,policy){
    const first=batches[0].minute<=batches[1].minute?batches[0]:batches[1];
    const source=policy==='fifo'?first:batches[1];
    const picked=pos>=2;
    const rack=batches.map(batch=>{
      const used=picked&&source===batch;
      const risk=pos===3&&policy==='new'&&batch===first;
      const signal=used?'本單已取 1 份':risk?'舊批滯留':pos===3?'A 用畢後接續取用':pos===1&&batch===first?'計時器優先提示':'保存中';
      return `<article class="extra-card cabinet-shelf ${used?'dispensed':''} ${risk?'risk':''} ${pos===1&&batch===first?'recommended':''}" data-batch="${batch.name}">
        <div class="bin-ticket"><b>${batch.name} 批魚排</b><span>${batch.entered} 入櫃</span></div>
        <div class="hot-drawer"><div class="drawer-pan">${used?'':'<i class="breaded-fillet" data-transfer="fillet-'+batch.name+'" aria-hidden="true"></i>'}</div><i class="tray-grip"></i></div>
        <div class="batch-timer"><time>${String(orderMinute-batch.minute).padStart(2,'0')}<small> 分</small></time><span>${signal}</span></div></article>`;
    }).join('');
    return `<div class="detail-board kitchen-board">
      <div class="kitchen-history"><div><time>12:00</time><span>A 批入櫃</span></div><i></i><div><time>12:04</time><span>B 批入櫃</span></div><i></i><div class="order-time"><time>12:06</time><span>收到訂單</span></div></div>
      <div class="kitchen-line"><section class="holding-unit"><div class="cabinet-head"><strong>魚排保溫櫃</strong><span><i></i> 計時中</span></div>${rack}<div class="cabinet-vent" aria-hidden="true"></div></section>
      <section class="assembly-station"><div class="order-slip"><span>備餐單 · 12:06</span><strong>麥香魚 × 1</strong></div>
      <div class="assembly-art ${picked?'assembled':''}" aria-hidden="true"><div class="sandwich-board"><i class="bun-base"></i>${picked?'<i class="breaded-fillet" data-transfer="fillet-'+source.name+'"></i>':''}<i class="bun-crown" data-transfer="lid"></i></div></div>
      <div class="assembly-label"><strong>漢堡組裝台</strong><span>${picked?'已使用 '+source.name+' 批魚排':'等待取出一份魚排'}</span></div></section></div></div>`;
  }

  // The destination is the real seat or sandwich layer. Calculate travel in board coordinates.
  function capturePositions(lab){
    return new Map([...lab.querySelectorAll('[data-transfer]')].map(el=>[el.dataset.transfer,el.getBoundingClientRect()]));
  }
  function animateTransfer(board,origins){
    for(const el of board.querySelectorAll('.seat-place [data-transfer],.sandwich-board [data-transfer]')){
      const from=origins.get(el.dataset.transfer);
      if(!from)continue;
      const to=el.getBoundingClientRect();
      const scale=to.width/el.offsetWidth;
      if(!scale)continue;
      const dx=(from.x+from.width/2-to.x-to.width/2)/scale;
      const dy=(from.y+from.height/2-to.y-to.height/2)/scale;
      if(Math.abs(dx)+Math.abs(dy)<8)continue;
      const person=el.classList.contains('dining-guest');
      const lid=el.dataset.transfer==='lid';
      el.animate([{translate:dx+'px '+dy+'px'},{translate:(dx*.5)+'px '+(dy*.5-14)+'px',offset:.52},{translate:'0px 0px'}],
        {duration:lid?280:600,delay:lid?570:person?Number(el.dataset.transfer.slice(-1))*40:0,easing:'ease-in-out',fill:'backwards'});
    }
  }
 const configs=[{world:'restaurant',nav:'scenarios',label:'最合適的空桌 · Best Fit',kind:'fit'},{world:'fastfood',nav:'fastScenarios',label:'食材批次先進先出 · FIFO',kind:'fifo'}];
 for(const c of configs){
  const panel=document.getElementById(c.world+'Panel'),nav=document.getElementById(c.nav),workspace=panel.querySelector('.workspace'),lab=document.createElement('section');
  lab.className='extra-lab';lab.hidden=true;panel.append(lab);let pos=0,policy=c.kind==='fit'?'best':'fifo',timer=null,speed=2600;
  const stopExtra=()=>{clearInterval(timer);timer=null;const b=lab.querySelector('[data-extra="play"]');if(b)b.textContent='▶ 自動播放';};
  const max=()=>c.kind==='fit'?2:3;
  lab.readAiFrame=()=>{
    const selected=assignedTable(pos,policy);
    const facts=c.kind==='fit'?{
      party_size:groupSize,selected_table:selected?.name??null,
      tables:diningTables.map(({name,capacity})=>({name,capacity,available:selected?.name!==name,
        seats_after_seating_party:capacity>=groupSize?capacity-groupSize:null}))
    }:{order_time:'12:06',batches:batches.map(({name,entered,minute})=>({name,entered,minutes_in_cabinet:orderMinute-minute})),
      selected_batch:lab.querySelector('.dispensed')?.dataset.batch??null};
    return {key:c.kind,policy,step_index:pos,facts};
  };
  function fitBoard(){
   const board=lab.querySelector('.detail-board');
   if(!board||!board.offsetHeight||lab.hidden||panel.hidden)return;
   const view=board.parentElement;
   const scale=Math.min((view.clientWidth-12)/board.offsetWidth,(view.clientHeight-10)/board.offsetHeight);
   board.style.transform='translate(-50%,-50%) scale('+Math.max(.01,scale)+')';
  }
  const observer=new ResizeObserver(fitBoard);
  window.fitScenes.push(fitBoard);
  function render(transfer=false){
   const fit=c.kind==='fit',best=policy==='best',fifo=policy==='fifo';
   const titles=fit?['六人家庭到店，三張空桌可選','先排除坐不下的桌位','選擇桌位，觀察剩餘容量']:['12:06 收到麥香魚訂單','檢查批次時間與保存期限','從保溫櫃取出一份','保溫櫃提示下一步'];
   const notes=fit?['領台已確認接待這組六人家庭。A、B、C 三張桌子都已整理好，可以開始比較座位。','四人桌容量不足。六人桌剩 0 席，八人桌剩 2 席。',best?'Best Fit 選 B 桌：能容納六人，且剩餘容量最少；C 桌仍可接待後續八人團體。':'任選 C 桌也坐得下，但空出兩席；若接著有八人團體到場，目前剩下的空桌都坐不下。']:['A 批魚排 12:00 製作完成並入櫃，B 批魚排 12:04 完成並入櫃；12:06 兩批魚排都在允許的保存時間內。','12:06，A 批已入櫃 6 分鐘，B 批已入櫃 2 分鐘。保溫櫃計時提示優先使用 A 批。',fifo?'先取 A 批，保留較新的 B 批。先入櫃的合格批次先使用。':'先取較新的 B 批，較舊的 A 批持續留在保溫櫃。',fifo?'A 批用完後，再取仍在保存期限內的 B 批魚排。':'A 批繼續留在櫃內，若超過允許的保存時間就必須報廢。'];
   const origins=transfer&&!matchMedia('(prefers-reduced-motion: reduce)').matches?capturePositions(lab):null;
   const notesOpen=lab.querySelector('.inspector-toggle')?.getAttribute('aria-expanded')==='true';
   const focused=lab.contains(document.activeElement)?document.activeElement.dataset.extra:null;
   const notesId=c.world+'ComparisonNotes';
   const choices=fit?[['best','Best Fit：剩餘容量最少'],['any','比較：任選八人桌']]:[['fifo','FIFO：先取較舊合格批次'],['new','比較：先取新批次']];
   const algorithm=fit?(best?'Best Fit（最佳適應演算法）':'Best Fit 對照組・任選可容納的八人桌'):(fifo?'FIFO（先進先出）':'FIFO 對照組・先取較新的魚排');
   const disabled=pos===max()?'disabled':'';
   lab.classList.toggle('inspector-hidden',!notesOpen);
   lab.innerHTML=`<div class="screen-controls extra-controls">
     <div class="topline"><div class="extra-heading"><h2>${fit?'六人家庭該坐哪一桌？':'12:06 收到麥香魚訂單，該先取哪批魚排？'}</h2>
     <p class="algorithm-current"><span>演算法／概念</span> <strong>${algorithm}</strong></p></div>
     <button type="button" class="inspector-toggle" data-extra="notes" aria-controls="${notesId}" aria-expanded="${notesOpen}">${notesOpen?'收起說明':'說明與紀錄'}</button><button type="button" class="ask-ai" aria-controls="ai-sidebar" aria-expanded="${document.body.classList.contains('ai-open')}">詢問 AI</button></div>
     <div class="toolbar"><label>比較規則 <select data-extra="policy">${choices.map(([v,t])=>`<option value="${v}" ${v===policy?'selected':''}>${t}</option>`).join('')}</select></label>
     <div class="playback"><button data-extra="reset">↺ 重設</button><button data-extra="next" ${disabled}>下一步 →</button>
     <button data-extra="play" class="primary" ${disabled}>${timer?'Ⅱ 暫停':'▶ 自動播放'}</button>
     <label>速度 <select data-extra="speed">${[[2600,'正常'],[4000,'慢速'],[1000,'快速']].map(([v,t])=>`<option value="${v}" ${v===speed?'selected':''}>${t}</option>`).join('')}</select></label></div></div></div>
     <div class="screen-stage extra-body"><div class="scene-cue extra-summary" aria-live="polite"><span>步驟 ${pos} / ${max()}</span><b>${titles[pos]}</b><p>${notes[pos]}</p></div>
     <div class="detail-viewport">${fit?diningScene(pos,policy):kitchenScene(pos,policy)}</div>
     <div class="extra-hint">${fit?'選桌規則　先確認容量 ≥ 6，再比較入座後剩下的席數。':'取用規則　先確認批次仍在保存期限內，再依入櫃順序選擇。超時魚排必須報廢。'}</div></div>
     <aside class="extra-aside screen-inspector" id="${notesId}" aria-label="比較規則說明" ${notesOpen?'':'hidden'}><div class="inspector-pane"><h3>${fit?'Best Fit 最佳適應演算法':'FIFO 先進先出'}</h3>
     <p>${fit?'先決定服務哪一組，再從足以容納的空桌中選擇剩餘容量最小的桌位。':'依合格批次的入櫃時間取用。FIFO 管理食材批次，FCFS 管理待處理訂單。'}</p>
     <p>${fit?'本例用桌位分配說明資源配置。候位名單的優先權是另一個決策。':'12:00、12:04 與 12:06 為原文時間。原文未指定魚排可保存幾分鐘。'}</p>
     <p>${fit?'四席少了兩席，須整組同桌。六席恰好坐滿，八席會空兩席。':'取用動作追蹤本單的一份魚排。櫃上計時以收到訂單的 12:06 為準，A 用完才輪到 B。'}</p>
     <a class="case-source" href="${fit?'references/餐飲情境一_餐廳候位管理.pdf#page=2':'references/餐飲情境三_連鎖速食餐廳的備餐與出餐管理.pdf#page=3'}" target="_blank" rel="noopener">查看情境原文</a>
     <h3>執行紀錄</h3><ol start="0">${titles.slice(0,pos+1).map((title,i)=>`<li><strong>${title}</strong><p>${notes[i]}</p></li>`).join('')}</ol></div></aside>`;
   observer.disconnect();observer.observe(lab.querySelector('.detail-viewport'));observer.observe(lab.querySelector('.detail-board'));
   fitBoard();
   if(origins)animateTransfer(lab.querySelector('.detail-board'),origins);
   const control=key=>lab.querySelector('[data-extra="'+key+'"]');
   function start(){
    timer=setInterval(()=>{pos++;if(pos===max())stopExtra();render(pos===2);},speed);
   }
   control('policy').onchange=e=>{stopExtra();policy=e.target.value;pos=0;render();};
   control('reset').onclick=()=>{stopExtra();pos=0;render();};
   control('next').onclick=()=>{stopExtra();pos=Math.min(max(),pos+1);render(pos===2);};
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
 const d=document.createElement('dialog');d.className='present-dialog';d.innerHTML='<button aria-label="關閉">✕ 關閉</button><p class="eyebrow">PRESENTATION GUIDE</p><h2>六個現場的作業系統概念</h2><p>每個子情境可單步解說，或自動播放。切換規則會重設該項示範。</p><ol><li><b>餐廳候位：</b>先比 FCFS 與桌位匹配，再展示 Best Fit；最後用無保護與 Mutex 說明同桌重複分配。</li><li><b>自助餐：</b>調高顧客抵達速度，看到空盤等待；切到補菜排序與共用餐夾，連結生產者消費者及互斥。</li><li><b>速食備餐：</b>比較 SJF 與 FCFS，觀察 SRTF 暫停餐袋，說明久候提醒與 Aging 的差異；最後看 FIFO 食材批次。</li><li><b>叉燒工廠：</b>先讓 C 進入空烤爐看到死結，再改用安全檢查保留空位，最後示範增加暫放區。</li><li><b>物流儲位</b>　用同樣四個棧板切換 First Fit、Best Fit 與 Worst Fit，觀察選定的貨架，再比較 FIFO 與 FEFO 的出庫批次。</li><li><b>農田灌溉</b>　追蹤四天的水門開關，接著看 2、4、3 小時如何分配，最後比較原定 B 區和評估後先補 A 區。</li></ol><h3>情境原文（PDF）</h3><ul><li><a href="references/餐飲情境一_餐廳候位管理.pdf" target="_blank" rel="noopener">餐飲情境一　餐廳候位管理</a></li><li><a href="references/餐飲情境二_自助餐補菜與取餐管理.pdf" target="_blank" rel="noopener">餐飲情境二　自助餐補菜與取餐管理</a></li><li><a href="references/餐飲情境三_連鎖速食餐廳的備餐與出餐管理.pdf" target="_blank" rel="noopener">餐飲情境三　連鎖速食餐廳的備餐與出餐管理</a></li><li><a href="references/餐飲情境四_叉燒加工廠的設備調度與死結管理.pdf" target="_blank" rel="noopener">餐飲情境四　叉燒加工廠的設備調度與死結管理</a></li><li><a href="references/餐飲情境五_連鎖餐飲物流中心的食材儲位管理.pdf" target="_blank" rel="noopener">餐飲情境五　連鎖餐飲物流中心的食材儲位管理</a></li><li><a href="references/餐飲情境六_農田水利署的農業灌溉與水源調度.pdf" target="_blank" rel="noopener">餐飲情境六　農田水利署的農業灌溉與水源調度</a></li></ul><p>動畫會依視窗自動適應。說明面板可收合；「全螢幕」可供投影。所有數據都是教學模型，與實際營運 SOP 區分。</p>';document.body.append(d);help.onclick=()=>d.showModal();d.querySelector('button').onclick=()=>d.close();d.onclick=e=>{if(e.target===d)d.close();};
})();
