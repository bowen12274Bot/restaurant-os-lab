const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const context=vm.createContext({setInterval,clearInterval});const run=code=>vm.runInContext(code,context);
run(fs.readFileSync('dist/buffet-model.js','utf8'));
for(const crowd of [1,2,3])for(const cookTime of [2,3,5]){
 const frames=run(`BuffetModel.simulate('supply','buffer',{crowd:${crowd},cookTime:${cookTime}})`);
 for(const [i,f] of frames.entries()){
  assert(f.dishes.every(d=>d.stock>=0&&d.stock<=6));assert(f.chef.ready>=0);
  assert.equal(f.served,f.people.filter(p=>p.status==='served').length);
  assert(i===0||f.minute>=frames[i-1].minute);
 }
 assert.equal(frames.at(-1).served,crowd*6);
}
assert(run("BuffetModel.simulate('supply','buffer').some(f=>f.dishes[0].stock===0&&f.people.some(p=>p.status==='waiting'))"));
assert(run("BuffetModel.simulate('supply','buffer',{crowd:1,cookTime:2}).some(f=>f.chef.ready>0&&f.dishes[0].stock===6)"));
const fcfs=run("BuffetModel.simulate('jobs','fcfs')"),priority=run("BuffetModel.simulate('jobs','priority')");
assert.equal(fcfs.find(f=>f.chef.status==='cooking').chef.dish,'chicken');assert.equal(priority.find(f=>f.chef.status==='cooking').chef.dish,'shrimp');
assert(priority.at(-1).people[0].servedAt<fcfs.at(-1).people[0].servedAt);
for(const policy of ['mutex','binary','peterson']){
 const frames=run(`BuffetModel.simulate('tongs','${policy}')`);
 for(const f of frames){assert.equal(f.signal,f.holder===null?1:0);assert(f.people.filter(p=>p.status==='taking').length<=1);}
 assert.equal(frames.at(-1).served,2);assert.equal(frames.at(-1).dishes[0].stock,2);assert.equal(frames.at(-1).holder,null);
}
const elements=new Map();context.document={getElementById(id){if(!elements.has(id))elements.set(id,{value:id==='bfSpeed'?'1800':id==='bfCook'?'3':'2',innerHTML:'',textContent:'',style:{},firstChild:{textContent:''},parentElement:{className:''},scrollHeight:0});return elements.get(id)}};
run(fs.readFileSync('dist/courtesy.js','utf8'));run(fs.readFileSync('dist/buffet.js','utf8'));
for(const kind of ['supply','jobs','tongs']){
 run(`loadBuffet('${kind}')`);
 const policies=run('buffetScenes[buffetKind].options.map(o=>o[0])');
 for(const policy of policies)run(`buffetPolicy='${policy}';resetBuffet();for(buffetPos=0;buffetPos<buffetFrames.length;buffetPos++)renderBuffet();buffetPos=buffetFrames.length-1;renderBuffet();`);
}
run("loadBuffet('tongs');buffetPolicy='peterson';resetBuffet();");
assert.match(elements.get('foodStations').innerHTML,/flag\[A\]/);
assert.match(elements.get('foodStations').innerHTML,/courtesy-scene/);
const polite=run("BuffetModel.simulate('tongs','peterson')");
for(const phase of ['reach','withdraw','yield-A','yield-B','agreed','using-A','return-A','invite-B','using-B','return-B'])assert(polite.some(f=>f.courtesy===phase),phase);
assert(polite.filter(f=>['reach','withdraw','yield-A','yield-B','agreed'].includes(f.courtesy)).every(f=>f.holder===null));
run("buffetPos=buffetFrames.findIndex(f=>f.courtesy==='yield-A');renderBuffet()");
assert.match(elements.get('foodStations').innerHTML,/你先吧/);
assert.equal((elements.get('foodStations').innerHTML.match(/class="courtesy-single-tongs"/g)||[]).length,1);
for(const file of ['index.html','buffet.html']){
 const html=fs.readFileSync('dist/'+file,'utf8');
 for(const match of html.matchAll(/(?:src|href)="([^"#]+\.(?:css|js|html))"/g))assert(fs.existsSync('dist/'+match[1]),match[1]);
}
console.log('PASS: 9 supply configurations, empty/full blocking, capacity and serving invariants, scheduling comparison, 3 tongs policies, every UI frame and local links.');
