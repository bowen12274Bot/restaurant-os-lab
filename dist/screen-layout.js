// Keep the complete animated scene in view; explanatory material has its own inspector.
(()=>{
 if(typeof document.querySelector!=='function')return;
 document.body.classList.add('screen-layout');window.fitScenes=[];
 const scenes=[
  {name:'restaurant',room:'.simulation',now:'#now',story:'#story',flow:'#flow',metrics:'.metrics',detail:'.details',background:'.description',summary:'#waitingSummary'},
  {name:'buffet',room:'.buffet-room',now:'.now',story:'#bfStory',flow:'#bfFlow',metrics:'.buffet-metrics',detail:'.buffet-details',settings:'.parameters',note:'.model-note'},
  {name:'fastfood',room:'.ff-room',now:'.now',story:'#ffStory',flow:'#ffFlow',metrics:'.ff-metrics',detail:'.ff-details',settings:'.ff-options',note:'.ff-limit',results:'.ff-history'}
 ];
 const make=(tag,cls)=>{const el=document.createElement(tag);el.className=cls;return el;};
 for(const config of scenes){
  const panel=document.getElementById(config.name+'Panel'),workspace=panel.querySelector('.workspace'),pick=selector=>selector?panel.querySelector(selector):null;
  const controls=make('div','screen-controls'),stage=make('section','screen-stage'),viewport=make('div','scene-viewport'),canvas=make('div','scene-canvas'),inspector=make('aside','screen-inspector');
  const title=pick('.topline'),toolbar=pick('.toolbar'),settings=pick(config.settings),room=pick(config.room),metric=pick(config.metrics),detail=pick(config.detail);
  const fitButton=make('button','inspector-toggle');fitButton.type='button';fitButton.textContent='說明與紀錄';fitButton.setAttribute('aria-expanded','false');fitButton.title='顯示或隱藏步驟與演算法說明';
  const inspectorId=config.name+'Inspector';inspector.id=inspectorId;inspector.setAttribute('aria-label','情境說明與執行紀錄');fitButton.setAttribute('aria-controls',inspectorId);
  const askButton=make('button','ask-ai');askButton.type='button';askButton.textContent='詢問 AI';askButton.setAttribute('aria-controls','ai-sidebar');askButton.setAttribute('aria-expanded','false');
  title.append(fitButton,askButton);controls.append(title,toolbar);if(settings)toolbar.insertBefore(settings,toolbar.querySelector('.playback'));
  if(config.name==='restaurant'){const form=pick('#addForm');form.classList.add('screen-add');toolbar.insertBefore(form,toolbar.querySelector('.playback'));}
  canvas.append(room);viewport.append(canvas);const cue=pick(config.now);cue.classList.add('scene-cue');stage.append(cue,viewport,metric);
  const tablist=make('div','inspector-tabs');tablist.setAttribute('role','tablist');tablist.setAttribute('aria-label','說明內容');inspector.append(tablist);
  const contents={current:[pick(config.flow),pick(config.summary),pick('.explanation')],background:[pick(config.background),pick(config.story)],algorithm:[detail?.children[0],pick(config.note)],log:[detail?.children[1]],results:[pick(config.results)]};
  const mapping=pick('.mapping');if(mapping)contents.algorithm.push(mapping);
  const labels={current:'現在',background:'背景',algorithm:'演算法',log:'紀錄',results:'結果'};
  const tabs=[];
  for(const [key,nodes] of Object.entries(contents)){
   const actual=nodes.filter(Boolean);if(!actual.length)continue;
   const button=make('button','inspector-tab'),pane=make('div','inspector-pane');button.type='button';button.textContent=labels[key];button.id=config.name+'InfoTab'+key;pane.id=config.name+'Info'+key;button.setAttribute('role','tab');button.setAttribute('aria-controls',pane.id);pane.setAttribute('role','tabpanel');pane.setAttribute('aria-labelledby',button.id);
   pane.append(...actual);inspector.append(pane);tablist.append(button);tabs.push({button,pane});
   button.onclick=()=>{for(const entry of tabs){const active=entry.button===button;entry.pane.hidden=!active;entry.button.setAttribute('aria-selected',String(active));entry.button.tabIndex=active?0:-1;}};
   pane.hidden=key!=='current';button.setAttribute('aria-selected',String(key==='current'));button.tabIndex=key==='current'?0:-1;
  }
  tabs.forEach(({button},i)=>button.onkeydown=e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const next=e.key==='Home'?0:e.key==='End'?tabs.length-1:(i+(e.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;tabs[next].button.click();tabs[next].button.focus();});
  workspace.replaceChildren(controls,stage,inspector);
  const fit=()=>{
   if(panel.hidden)return;
   const availableWidth=viewport.clientWidth-12,availableHeight=viewport.clientHeight-12;
   if(availableWidth<=0||availableHeight<=0)return;
   const width=canvas.scrollWidth,height=canvas.scrollHeight;
   const scale=Math.min(availableWidth/width,availableHeight/height);
   canvas.style.transform=`scale(${scale})`;canvas.style.left=`${Math.max(6,(viewport.clientWidth-width*scale)/2)}px`;canvas.style.top=`${Math.max(6,(viewport.clientHeight-height*scale)/2)}px`;
  };
  window.fitScenes.push(fit);
  inspector.hidden=true;workspace.classList.add('inspector-hidden');
  const resize=new ResizeObserver(()=>requestAnimationFrame(fit));resize.observe(viewport);resize.observe(canvas);
  const mutations=new MutationObserver(()=>requestAnimationFrame(fit));mutations.observe(panel,{attributes:true,attributeFilter:['hidden']});
  requestAnimationFrame(fit);
 }
 // One disclosure pattern serves each simulator, including the two comparison activities.
 function toggleNotes(button,open){
  const notes=document.getElementById(button.getAttribute('aria-controls'));
  const workspace=button.closest('.workspace,.extra-lab');
  notes.hidden=!open;
  workspace.classList.toggle('inspector-hidden',!open);
  button.setAttribute('aria-expanded',String(open));
  button.textContent=open?'收起說明':'說明與紀錄';
  requestAnimationFrame(()=>window.fitScenes.forEach(fit=>fit()));
 }
 document.addEventListener('click',event=>{
  const button=event.target.closest('.inspector-toggle');
  if(button)toggleNotes(button,button.getAttribute('aria-expanded')!=='true');
 });
 document.addEventListener('keydown',event=>{
  if(event.key!=='Escape'||document.querySelector('dialog[open]'))return;
  const panel=document.querySelector('main > [role=tabpanel]:not([hidden])');
  const button=panel?.querySelector(':is(.workspace,.extra-lab):not([hidden]) .inspector-toggle[aria-expanded=true]');
  if(button){toggleNotes(button,false);button.focus();}
 });
 const full=make('button','screen-fullscreen');full.type='button';full.textContent='⛶ 全螢幕';full.onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{full.textContent='瀏覽器可按 F11 全螢幕';}};document.querySelector('header').append(full);
 document.addEventListener('fullscreenchange',()=>full.textContent=document.fullscreenElement?'⛶ 離開全螢幕':'⛶ 全螢幕');
})();


