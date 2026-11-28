(async()=>{
 const paint=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 function check(ok,msg){if(!ok)throw Error(msg);}
 function visible(el){
   const r=el.getBoundingClientRect();
   const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
   check(r.width>0&&r.height>0&&r.x>=-1&&r.y>=-1&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1&&hit&&(el.contains(hit)||hit.contains(el)),'Clipped or covered '+el.outerHTML.slice(0,120));
 }
 const by=id=>document.getElementById(id);
 let topics=0,configurations=0,steps=0;
 for(const t of document.querySelectorAll('.scenario-switch button'))visible(t);
 const positions=[];
 for(const world of ['restaurant','buffet','fastfood','factory','warehouse','irrigation']){
  by(world+'Tab').click();const panel=by(world+'Panel');
  panel.querySelector('nav button').click();await paint();
  const bar=panel.querySelector('.workspace .playback');
  visible(bar);const r=bar.getBoundingClientRect();positions.push([Math.round(r.x),Math.round(r.y)].join(','));
 }
 if(innerWidth>=1280)check(new Set(positions).size===1,'Playback controls shifted between worlds: '+positions.join(' / '));
 for(const world of ['warehouse','irrigation']){
  by(world+'Tab').click();await paint();
  const p=by(world+'Panel'),q=s=>p.querySelector(s),all=s=>[...p.querySelectorAll(s)],control=n=>q('[data-control="'+n+'"]');
  for(const tab of all('nav button')){
   tab.click();await paint();visible(tab.querySelector('.algorithm-caption'));topics++;
   for(const option of [...control('rule').options]){
    control('rule').value=option.value;control('rule').dispatchEvent(new Event('change',{bubbles:true}));
    const id=tab.dataset.topic;
    const expected=ResourceModel.simulate(id,option.value);
    const algo=ResourceModel.topics[world].find(c=>c.id===id).rules.find(x=>x[0]===option.value)[2];
    for(const [index,frame] of expected.entries()){
     await paint();
     const board=q('.resource-board').getBoundingClientRect(),view=q('.resource-viewport').getBoundingClientRect();
     check(board.left>=view.left-.6&&board.top>=view.top-.6&&board.right<=view.right+.6&&board.bottom<=view.bottom+.6,'Board cropped '+id);
     for(const e of [q('.algorithm-current strong'),q('.scene-cue b'),...all('.playback button,.playback select,.resource-metrics strong,.rack,.batch-shelf,.paddy,.plan-slots span')])visible(e);
     check(q('.scene-cue b').textContent===frame.title && q('.algorithm-current strong').textContent===algo,'Stale text '+id);
     check(q('.resource-log').children.length===index+1,'Stale log');
     if(world==='irrigation'){
      const active=all('.field.has-water');
      check(active.length===(frame.active===null?0:1)&&(!active.length||Number(active[0].dataset.zone)===frame.active),'Incorrect gate');
      check(all('.resource-metrics strong').slice(1).every((el,i)=>parseInt(el.textContent)===frame.counts[i]),'Incorrect time');
     }else if(id==='dispatch'){
      check(all('.is-shipped').length===(frame.phase==='ship'?1:0),'Shipment');
     }else{
      check(all('.bay.filled').length===(frame.phase==='stored'?4:0),'Pallet conservation');
      check(all('.rack-count').every((el,i)=>parseInt(el.textContent)===frame.free[i]),'Capacity');
     }
     if(index<expected.length-1){check(!control('next').disabled,'Unexpected stop');control('next').click();steps++;}
    }
    check(control('next').disabled&&control('play').disabled,'Terminal playback');
    control('reset').click();check(!control('next').disabled&&q('.resource-log').children.length===1,'Reset');configurations++;
   }
   const notes=q('.inspector-toggle');notes.click();await paint();visible(q('.resource-note'));
   check(q('.resource-note').textContent.length>20,'Missing context');document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));check(q('.screen-inspector').hidden,'Drawer close');
  }
  control('speed').value='850';control('speed').dispatchEvent(new Event('change'));
  control('play').click();await wait(990);control('play').click();
  check(q('.resource-log').children.length===2,'Autoplay step');await wait(930);check(q('.resource-log').children.length===2,'Pause');
  control('play').click();by('restaurantTab').click();await wait(930);by(world+'Tab').click();check(q('.resource-log').children.length===2&&control('play').textContent.includes('播放'),'Cross-world timer');
  control('reset').click();
 }
 by('restaurantTab').click();
 return {topics,configurations,steps};
})()
