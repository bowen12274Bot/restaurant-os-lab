(async()=>{
 const paint=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
 const ensure=(v,m)=>{if(!v)throw Error(m);};
 const near=(r,p)=>r.width>0&&r.height>0&&r.left>=p.left-1&&r.top>=p.top-1&&r.right<=p.right+1&&r.bottom<=p.bottom+1;
 let states=0,movements=0;
 for(const [world,rules,max] of [['restaurant',['best','any'],2],['fastfood',['fifo','new'],3]]){
  document.getElementById(world+'Tab').click();await paint();
  const panel=document.getElementById(world+'Panel');
  panel.querySelector('.extra-tab').click();await paint();
  const lab=panel.querySelector('.extra-lab'), q=s=>lab.querySelector(s),all=s=>[...lab.querySelectorAll(s)];
  const press=k=>q('[data-extra="'+k+'"]').click();
  if(q('.inspector-toggle').getAttribute('aria-expanded')==='true')press('notes');
  for(const policy of rules){
   q('[data-extra=policy]').value=policy;q('[data-extra=policy]').dispatchEvent(new Event('change'));
   for(let pos=0;pos<=max;pos++){
    await paint();states++;
    const view=q('.detail-viewport').getBoundingClientRect(),board=q('.detail-board').getBoundingClientRect();
    ensure(near(board,view),'Board clipping '+world);
    const viewport={left:0,top:0,right:innerWidth,bottom:innerHeight};
    for(const el of all('.detail-board b,.batch-timer,.case-table-status,.decision-line,.assembly-label,.playback button,.playback select,.extra-hint,.algorithm-current strong'))ensure(near(el.getBoundingClientRect(),viewport),'Outside window '+el.outerHTML.slice(0,80));
    ensure(q('.extra-summary').textContent.includes(pos+' / '+max),'Wrong step');
    if(world==='restaurant'){
     ensure(all('.chair-back').length===18 && all('.dish-set').length===18,'Seat count');
     ensure(all('.dining-guest').length===6,'Family size');
     ensure(all('.party-bench .dining-guest').length===(pos===2?0:6),'Family at entrance');
     ensure(all('.dining-bay.excluded').length===(pos===0?0:1),'Capacity filter');
     if(pos===2){
      const chosen=policy==='best'?'B':'C';
      const table=q('[data-table="'+chosen+'"]');
      ensure(table.classList.contains('assigned')&&table.querySelectorAll('.dining-guest').length===6,'Wrong destination');
      ensure(table.querySelectorAll('.chair-back').length-6===(policy==='best'?0:2),'Free chairs');
     }
    }else{
     ensure(q('[data-batch=A] time').textContent.trim()==='06 分'&&q('[data-batch=B] time').textContent.trim()==='02 分','Cabinet clock');
     ensure(all('.cabinet-shelf.recommended').length===(pos===1?1:0),'Oldest batch reminder');
     if(pos>=2){
      const chosen=policy==='fifo'?'A':'B';
      ensure(q('.sandwich-board [data-transfer="fillet-'+chosen+'"]')&&q('.cabinet-shelf.dispensed').dataset.batch===chosen,'Wrong batch');
      ensure(all('.drawer-pan .breaded-fillet').length===1,'Remaining batch');
      ensure(all('.cabinet-shelf.risk').length===(policy==='new'&&pos===3?1:0),'Premature waste warning');
     }
    }
    if(pos===2 && !matchMedia('(prefers-reduced-motion: reduce)').matches){
      const animations=q('.detail-board').getAnimations({subtree:true});
      const count=animations.filter(a=>a.effect.target.matches('.dining-guest,.breaded-fillet')).length;
      if(world==='fastfood')ensure(animations.some(a=>a.effect.target.matches('.bun-crown')),'Missing sandwich assembly');
      ensure(count===(world==='restaurant'?6:1),'Transfer animation count '+world+': '+count);movements+=count;
    }
    if(matchMedia('(prefers-reduced-motion: reduce)').matches)ensure(q('.detail-board').getAnimations({subtree:true}).length===0,'Motion while reduced');
    if(pos<max)press('next');
   }
   press('notes');await paint();ensure(q('.case-source')&&q('.inspector-pane ol').children.length===max+1,'Case source or log');
   document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));ensure(q('.extra-aside').hidden,'Close details');
   press('reset');
  }
 }
 return {states,movements};
})()
