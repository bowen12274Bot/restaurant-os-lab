// Read only the currently displayed frame when a question is submitted.
function reportAiContext(world, area) {
  const text = selector => area.querySelector(selector)?.innerText.trim() || '';
  let frame;
  if (area.readAiFrame) {
    frame = area.readAiFrame();
  } else if (world === 'restaurant') {
    const f = frames[pos];
    const waiting = groups.filter(g => !f.seated.includes(g.id)).sort(candidateOrder);
    frame = {key:scene, policy, step_index:pos, facts:{
      clock:timeText(f.minute), waiting:waiting.map(g => ({id:g.id,size:g.size,...(scene===3?{attendant:g.time}:{registration:g.time}),
        waited_minutes:Math.max(0,f.minute-arrivalMinute(g)),...(g.reserved?{reserved:true}:{})})),
      selected:f.selected, focus_table:f.focus, seated:f.seated,
      tables:f.tables.map(({id,capacity,status,people}) => ({id,capacity,status,people})),
      ...(scene===3 ? {allocation_holder:f.locked||null, conflict:f.conflict} : {})
    }};
  } else if (world === 'buffet') {
    const f = buffetFrames[buffetPos];
    const dishes = f.dishes.filter(d => buffetKind==='jobs' || d.id==='chicken');
    frame = {key:buffetKind,policy:buffetPolicy,step_index:buffetPos,facts:{
      clock:bfTime(f.base+f.minute),capacity_per_dish:f.capacity,
      dishes:dishes.map(d => ({name:d.name,stock:d.stock,
        waiting:f.people.filter(p=>p.dish===d.id && p.status!=='served').length})),
      ...(buffetKind==='tongs' ? {holder:f.holder,signal:f.signal,
        ...(buffetPolicy==='peterson'?{flags:f.flags,turn:f.turn}:{})} :
        {chef:f.chef,requests:f.requests,cook_minutes:Number(bf('bfCook').value),
          ...(buffetKind==='supply'?{arrivals_per_minute:Number(bf('bfCrowd').value)}:{})})
    }};
  } else if (world === 'fastfood') {
    const f = fastFrames[fastPos];
    frame = {key:fastKind,policy:fastPolicy,step_index:fastPos,facts:{
      clock:ffTime(f.minute),active:f.active,selected:f.selected,
      orders:f.orders.filter(o=>o.status!=='upcoming').map(o=>({id:o.id,name:o.name,status:o.status,
        total_minutes:o.total,remaining_minutes:o.remaining,waiting_minutes:o.waiting})),
      ...(fastKind==='aging'?{threshold_minutes:f.threshold}:{})
    }};
  } else if (world === 'factory') {
    const {frame:f, policy, index} = displayedFactoryFrame;
    const slots = {...f.slots};
    if (policy!=='buffer') delete slots.buffer;
    frame = {key:policy,policy,step_index:index,facts:{slots,done:f.done,wait_edges:f.edges,
      next_stage:Object.fromEntries(Object.entries(f.phase).filter(([id])=>!f.done.includes(id))
        .map(([id,phase])=>[id,FactoryModel.route[Object.values(slots).includes(id)?phase+1:0]]))}};
  }
  const {key,...state} = frame;
  const demonstration_id = world+'.'+key;
  const metrics = text('.metrics,.buffet-metrics,.ff-metrics,.fx-metrics,.resource-metrics');
  return {world,scenario_id:world,demonstration_id,title:text('.topline h2'),
    algorithm:text('.algorithm-current strong'),...state,...(metrics?{metrics}:{}),
    step:demonstration_id==='restaurant.fit' ? text('.scene-cue b') : text('.scene-cue')};
}
