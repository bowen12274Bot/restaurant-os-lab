const assert=require('node:assert/strict');
const {areas,capacity,topics,simulate}=require('./dist/resource-model');
let runs=0, advances=0;
for(const [world,chapters] of Object.entries(topics))for(const ch of chapters)for(const [rule] of ch.rules){
  const frames=simulate(ch.id,rule),last=frames.at(-1);
  assert(frames.every(f=>f.title&&f.reason));
  if(ch.id==='fit'||ch.id==='manual'){
    const target=ch.id==='manual'?rule:{first:'B',best:'D',worst:'C'}[rule];
    const scanned=frames.filter(f=>f.phase==='scan').map(f=>areas[f.scan]);
    assert.deepEqual(scanned,ch.id==='manual'?[]:rule==='first'?['A','B']:['A','B','C','D']);
    assert.equal(areas[last.target],target);
    for(const f of frames){
      assert.deepEqual(f.free,capacity.map((n,i)=>n-(i===last.target&&f.phase==='stored'?4:0)));
      assert(f.free.every(n=>n>=0));
    }
  }else if(ch.id==='dispatch'){
    assert.equal(last.phase,'ship');assert.equal(last.target,rule==='fifo'?0:1);
    assert(frames.filter(f=>f.target!==null).every(f=>f.target===last.target));
  }else{
    const slots=frames.filter(f=>f.active!==null);
    const expected={rr:'ABCA',wrr:'AABBBBCCC',priority:'ABC',planned:'BCA'}[rule];
    assert.equal(slots.map(f=>areas[f.active]).join(''),expected);
    assert(slots.every((f,i)=>f.slot===i&&f.counts.reduce((a,b)=>a+b,0)===i+1));
    if(rule==='wrr')assert.deepEqual(last.counts,[2,4,3]);
    if(ch.id==='urgent')assert.equal(frames[1].active,null);
  }
  assert.equal(simulate(ch.id,rule)[0].title,frames[0].title);
  runs++; advances+=frames.length-1;
}
console.log('PASS: '+runs+' source-based configurations, '+advances+' step transitions, capacity, scan order, shipments, water gates and quotas.');
