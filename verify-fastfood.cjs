const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const context=vm.createContext({});vm.runInContext(fs.readFileSync('dist/fastfood-model.js','utf8'),context);const simulate=(kind,policy,threshold=3)=>vm.runInContext(`FastFoodModel.simulate('${kind}','${policy}',{threshold:${threshold}})`,context);
const cases=[['fcfs','fcfs'],['sjf','sjf'],['sjf','fcfs'],['srtf','srtf'],['srtf','sjf'],['aging','aging'],['aging','sjf']];
for(const [kind,policy] of cases)for(const threshold of [3,5,7]){
 const frames=simulate(kind,policy,threshold),last=frames.at(-1);
 assert(last.orders.every(o=>o.status==='done'));
 for(const f of frames){
  assert.equal(f.orders.filter(o=>o.status==='running').length,f.active?1:0);
  assert(f.orders.every(o=>o.remaining>=0&&o.remaining<=o.total&&o.waiting>=0));
  assert.equal(f.orders.reduce((n,o)=>n+o.total-o.remaining,0),f.minute,'No work lost or restarted');
  assert(f.orders.filter(o=>o.firstStart!==null).every(o=>o.firstStart>=o.arrival));
 }
 for(const o of last.orders)assert.equal(o.completed-o.arrival,o.total+o.waiting+(o.readyAt===undefined?0:o.readyAt-o.arrival),'Customer elapsed = food preparation wait + scheduler wait + service');
}
const finish=(kind,policy)=>simulate(kind,policy).at(-1).orders;
assert.deepEqual(Array.from(finish('fcfs','fcfs'),o=>o.completed),[4,7,8]);
assert.deepEqual(Array.from(finish('sjf','sjf'),o=>o.completed),[10,1,2]);
assert.deepEqual(Array.from(finish('sjf','fcfs'),o=>o.completed),[8,9,10]);
assert.deepEqual(Array.from(finish('srtf','srtf'),o=>o.completed),[9,3]);
assert.deepEqual(Array.from(finish('srtf','sjf'),o=>o.completed),[8,9]);
assert(simulate('srtf','srtf').some(f=>f.title.startsWith('暫停 A')&&f.orders[0].remaining===6));
assert.equal(finish('aging','aging')[0].firstStart,3);assert.equal(finish('aging','sjf')[0].firstStart,8);
console.log('PASS: 21 model configurations, FCFS/SJF/SRTF schedules, preserved partial work, arrivals, one worker, Aging comparison and all customer waiting times.');
