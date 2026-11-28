const assert=require('node:assert/strict'),model=require('./dist/factory-model.js');
for(const policy of ['unsafe','serial','avoid','buffer']){
 const frames=model.simulate(policy);
 for(let i=0;i<frames.length;i++){
  const f=frames[i],occupants=Object.values(f.slots).filter(Boolean);
  assert.equal(new Set(occupants).size,occupants.length,'No batch in two stations');
  assert.equal(new Set([...occupants,...f.done]).size,occupants.length+f.done.length,'Completed batches leave equipment');
  if(policy!=='buffer')assert.equal(f.slots.buffer,null);
  if(f.slots.sugar)assert.equal(f.phase[f.slots.sugar],1);
  for(const k of ['oven1','oven2'])if(f.slots[k])assert([0,2].includes(f.phase[f.slots[k]]));
  if(i){const old=frames[i-1];for(const id of ['A','B','C'])assert(f.phase[id]>=old.phase[id],'Processing never reverses');}
 }
 const last=frames.at(-1);
 if(policy==='unsafe'){assert.equal(last.done.length,0);assert.equal(last.edges.length,3);assert.deepEqual(last.slots,{oven1:'A',oven2:'C',sugar:'B',buffer:null});}
 else assert.deepEqual(last.done,['B','A','C']);
 if(policy==='avoid'){assert.equal(frames[2].slots.oven2,null);assert.equal(frames[3].slots.oven2,'B');}
 if(policy==='serial')for(const f of frames)assert(Object.values(f.slots).filter(Boolean).length<=1);
 console.log(`PASS: ${policy}, ${frames.length} frames, capacity, unique ownership, process route and completion/deadlock.`);
}
