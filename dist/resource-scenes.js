(() => {
  if(typeof document.querySelector !== 'function') return;
  const {topics, areas, capacity, hectares, load, simulate}=ResourceModel;
  const stopPlayback=[];
  window.stopResourcePlayback=()=>stopPlayback.forEach(stop=>stop());
  const lift='<div class="lift-track"><div class="lift" aria-hidden="true"><i class="lift-cab"></i><i class="lift-mast"></i><i class="lift-body"></i><i class="lift-wheel left"></i><i class="lift-wheel right"></i><i class="lift-load"></i></div></div>';

  function rackBoard(){
    const racks=areas.map((zone,i)=>`<div class="rack" data-zone="${i}">
      <div class="rack-top"><b>${zone} 區</b><span class="rack-count"></span></div>
      <div class="rack-bays">${Array.from({length:capacity[i]},()=>'<i class="bay"></i>').join('')}</div>
      <small class="rack-state"></small></div>`).join('');
    return `<div class="warehouse-sign"><b>冷凍牛肉餅儲區</b><span>每格可放一個棧板</span></div>
      <div class="racks">${racks}</div>${lift}<div class="dock-strip"><b>收貨月台</b><span class="dock-cargo"></span></div>`;
  }
  function batchBoard(rule){
    return `<div class="warehouse-sign"><b>門市配送揀貨區</b><span>冷凍牛肉餅</span></div><div class="batch-shelves">
      ${['舊批','新批'].map((label,i)=>`<div class="batch-shelf" data-zone="${i}"><div class="rack-top"><b>${label}</b><span>${i?'今天入庫':'較早入庫'}</span></div>
      <div class="stock-stack" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
      <strong>${rule==='fefo'?(i?'較早到期':'較晚到期'):'效期無衝突'}</strong><small class="batch-state"></small></div>`).join('')}</div>
      ${lift}<div class="dock-strip"><span>冷凍倉庫</span><b>門市出貨口 →</b></div>`;
  }
  function fieldBoard(topic){
    const facts=topic==='weighted'?hectares.map(n=>n+' 公頃'):topic==='urgent'?['抽穗開花','需水相對低','田間尚有水']:['輪灌第一站','輪灌第二站','輪灌第三站'];
    return `<div class="water-source"><b>河川取水口</b><span>共用灌溉幹線</span></div><div class="canal"></div>
      <div class="field-row">${areas.slice(0,3).map((zone,i)=>`<div class="field" data-zone="${i}">
      <div class="lateral"><i class="gate-wheel"></i></div><div class="paddy"><div class="paddy-label"><b>${zone} 灌區</b><span>${facts[i]}</span></div>
      <div class="rice-rows" aria-hidden="true"><div class="rice-plants">${'<i></i>'.repeat(24)}</div></div><strong class="gate-label">停灌</strong></div></div>`).join('')}</div>
      <div class="water-plan"><b></b><div class="plan-slots"></div></div>`;
  }

  for(const [world,chapters] of Object.entries(topics)){
    const panel=document.getElementById(world+'Panel'),nav=panel.querySelector('nav');
    const workspace=panel.querySelector('.workspace');
    const q=selector=>workspace.querySelector(selector);
    workspace.innerHTML=`<div class="screen-controls"><div class="topline"><div><h2></h2>
      <p class="algorithm-current"><span>演算法／概念</span> <strong></strong></p></div>
      <button type="button" class="inspector-toggle" aria-controls="${world}Inspector" aria-expanded="false">說明與紀錄</button><button type="button" class="ask-ai" aria-controls="ai-sidebar" aria-expanded="false">詢問 AI</button></div>
      <div class="toolbar"><label><span class="rule-label"></span><select data-control="rule"></select></label><div class="playback">
      <button data-control="reset">↺ 重設</button><button data-control="next">下一步 →</button><button data-control="play" class="primary">▶ 自動播放</button>
      <label>速度 <select data-control="speed"><option value="1800">正常</option><option value="3000">慢速</option><option value="850">快速</option></select></label></div></div></div>
      <div class="screen-stage"><div class="scene-cue" aria-live="polite"><span>現在發生什麼？</span><b></b><p></p></div>
      <div class="resource-viewport"><div class="resource-board"></div></div><div class="resource-metrics"></div></div>
      <aside class="screen-inspector" id="${world}Inspector" aria-label="情境說明與紀錄" hidden><div class="inspector-pane"><h3>情境與規則</h3><p class="resource-note"></p><h3>執行紀錄</h3><ol class="resource-log" start="0"></ol></div></aside>`;
    nav.innerHTML=chapters.map(ch=>`<button data-topic="${ch.id}" aria-pressed="false">${ch.name}<span class="algorithm-caption">${ch.caption}</span></button>`).join('');
    const board=q('.resource-board'),viewport=q('.resource-viewport'),control=name=>q('[data-control="'+name+'"]');
    let chapter,rule,frames=[],pos=0,timer=null;
    workspace.readAiFrame=()=>{
      const f=frames[pos];
      let facts;
      if(world==='irrigation'){
        facts={active_zone:areas[f.active]??null,slot_index:f.slot<0?null:f.slot,
          units:chapter.id==='weighted'?'小時':chapter.id==='rotation'?'天':'時段',
          zones:[...board.querySelectorAll('.field')].map((field,i)=>({name:areas[i],
            condition:field.querySelector('.paddy-label span').textContent,supplied:f.counts[i]})),
          schedule:[...board.querySelectorAll('.plan-slots > span')].map(el=>el.textContent)};
      }else if(chapter.id==='dispatch'){
        facts={phase:f.phase,batches:[...board.querySelectorAll('.batch-shelf')].map(el=>({
          batch:el.querySelector('b').textContent,arrival:el.querySelector('.rack-top span').textContent,
          expiry:el.querySelector('strong').textContent,status:el.querySelector('.batch-state').textContent}))};
      }else{
        facts={pallets:load,phase:f.phase,free_spaces:Object.fromEntries(areas.map((zone,i)=>[zone,f.free[i]])),
          scanning:areas[f.scan]??null,selected_zone:areas[f.target]??null};
      }
      return {key:chapter.id,policy:rule,step_index:pos,facts};
    };
    function fit(){
      if(panel.hidden||!board.offsetHeight)return;
      const scale=Math.min(1.45,(viewport.clientWidth-12)/board.offsetWidth,(viewport.clientHeight-10)/board.offsetHeight);
      board.style.transform='translate(-50%, -50%) scale('+Math.max(.01,scale)+')';
    }
    window.fitScenes.push(fit);
    const observer=new ResizeObserver(fit);
    observer.observe(viewport);observer.observe(board);

    function stop(){
      clearInterval(timer);timer=null;control('play').textContent='▶ 自動播放';
    }
    stopPlayback.push(stop);
    function next(){
      if(pos>=frames.length-1)return;
      pos++;
      if(pos===frames.length-1)stop();
      render();
    }
    function play(){
      if(pos===frames.length-1)return;
      timer=setInterval(next,Number(control('speed').value));
      control('play').textContent='Ⅱ 暫停';
    }
    function drawRacks(f){
      const stored=f.phase==='stored',inTransit=f.phase==='moving';
      board.querySelectorAll('.rack').forEach((rack,i)=>{
        const selected=f.target===i,scanned=f.seen.includes(i);
        rack.classList.toggle('is-scan',f.scan===i);
        rack.classList.toggle('is-selected',selected);
        rack.classList.toggle('is-excluded',scanned&&capacity[i]<load);
        rack.querySelector('.rack-count').textContent=f.free[i]+' 空位';
        rack.querySelector('.rack-state').textContent=selected?(stored?'整批已上架':'指定入庫'):(scanned?(capacity[i]<load?'容量不足':'可容納整批'):'尚未分配');
        rack.querySelectorAll('.bay').forEach((bay,n)=>bay.classList.toggle('filled',selected&&stored&&n<load));
      });
      const lift=q('.lift');
      lift.style.left=(inTransit||stored?12.5+25*f.target:5)+'%';
      lift.classList.toggle('loaded',!stored);
      q('.dock-cargo').textContent=stored?'已更新儲位紀錄':inTransit?'搬運中 · 四個棧板':'待入庫 · 四個棧板';
      return [['待上架',stored?'0 棧板':'4 棧板'],['選定儲位',f.target===null?'尚未選定':areas[f.target]+' 區'],['該區剩餘',f.target===null?'—':f.free[f.target]+' 位']];
    }
    function drawBatches(f){
      const shipped=f.phase==='ship', chosen=f.target;
      board.querySelectorAll('.batch-shelf').forEach((shelf,i)=>{
        shelf.classList.toggle('is-selected',chosen===i);
        shelf.classList.toggle('is-shipped',shipped&&chosen===i);
        shelf.querySelector('.batch-state').textContent=chosen===i?(shipped?'已登記出庫':'已選為出貨批次'):'庫內待取';
      });
      const vehicle=q('.lift');vehicle.style.left=(shipped?92:chosen===null?5:25+50*chosen)+'%';
      vehicle.classList.toggle('loaded',chosen!==null);
      return [['比較依據',rule==='fifo'?'入庫先後':'有效期限'],['出貨批次',chosen===null?'待選':chosen?'新批':'舊批'],['出庫紀錄',shipped?'已登記':'待出庫']];
    }
    function drawFields(f){
      const weighted=chapter.id==='weighted',rotation=chapter.id==='rotation';
      board.querySelectorAll('.field').forEach((field,i)=>{
        const active=f.active===i;
        field.classList.toggle('has-water',active);
        field.querySelector('.gate-label').textContent=active?'開門供水':'關門停灌';
      });
      q('.canal').classList.toggle('flowing',f.active!==null);
      q('.water-plan > b').textContent=weighted?'本輪時數':rotation?'輪灌日程':'調度時段';
      const pending=chapter.id==='urgent'&&pos===0;
      q('.plan-slots').innerHTML=f.path.map((zone,i)=>`<span class="${i===f.slot?'slot-now':i<f.slot?'slot-done':''}">${pending?(i===0?'原定 B':'待評估'):areas[zone]}<small>${weighted?(i+1)+'h':rotation?'第'+(i+1)+'天':'時段'+(i+1)}</small></span>`).join('');
      return f.counts.map((n,i)=>[areas[i]+' 區累計',n+(weighted?' 小時':rotation?' 天':' 時段')]);
    }
    function render(){
      const f=frames[pos];
      q('.scene-cue b').textContent=f.title;q('.scene-cue p').textContent=f.reason;
      const values=world==='irrigation'?drawFields(f):chapter.id==='dispatch'?drawBatches(f):drawRacks(f);
      q('.resource-metrics').innerHTML=[['執行進度',pos+' / '+(frames.length-1)],...values].map(([k,v])=>`<div><span>${k}</span><strong>${v}</strong></div>`).join('');
      q('.resource-log').innerHTML=frames.slice(0,pos+1).map(frame=>'<li>'+frame.title+'</li>').join('');
      control('next').disabled=control('play').disabled=pos===frames.length-1;
    }
    function reset(){
      stop();pos=0;rule=control('rule').value;frames=simulate(chapter.id,rule);
      q('.algorithm-current strong').textContent=chapter.rules.find(([value])=>value===rule)[2];
      board.className='resource-board '+(world==='irrigation'?'water-board':'storage-board');
      board.innerHTML=world==='irrigation'?fieldBoard(chapter.id):chapter.id==='dispatch'?batchBoard(rule):rackBoard();
      render();fit();
    }
    function choose(id){
      chapter=chapters.find(item=>item.id===id);
      nav.querySelectorAll('button').forEach(b=>{const on=b.dataset.topic===id;b.classList.toggle('active',on);b.setAttribute('aria-pressed',String(on));});
      q('h2').textContent=chapter.title;q('.resource-note').textContent=chapter.note;
      q('.rule-label').textContent=chapter.label;
      control('rule').innerHTML=chapter.rules.map(([value,label])=>`<option value="${value}">${label}</option>`).join('');
      reset();
    }
    nav.onclick=e=>{const button=e.target.closest('button');if(button)choose(button.dataset.topic);};
    control('rule').onchange=reset;control('reset').onclick=reset;
    control('next').onclick=()=>{stop();next();};
    control('play').onclick=()=>{if(timer)stop();else play();};
    control('speed').onchange=()=>{if(timer){stop();play();}};
    choose(chapters[0].id);
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden)window.stopResourcePlayback();});
})();
