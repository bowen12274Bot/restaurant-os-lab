// Regression checks for the examples and distinctions in the four supplied PDFs.
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const path = require('node:path');
process.chdir(__dirname);
const elements = new Map();
const document = {
  getElementById(id) {
    if (!elements.has(id)) elements.set(id, { value: '2', innerHTML: '', textContent: '' });
    return elements.get(id);
  }
};
const context = vm.createContext({ document, setInterval, clearInterval });
const run = source => vm.runInContext(source, context);
for (const name of ['app','restaurant','guide','buffet-model','fastfood-model']) {
  run(fs.readFileSync(path.join('dist', name + '.js'), 'utf8'));
}
run('load(0)');
assert.equal(run('frames[0].minute'), 19 * 60);
assert.equal(run('groups.length'), 10);
assert(run('frames[0].tables.every(t=>t.status==="dining" && t.capacity===t.people)'));
assert.equal(run('frames.at(-1).seated.join("")'), 'ABCDEFGHIJ');
run("load(3);policy='manager';build()");
assert(run('frames.every(f=>f.locked!=="B"&&!f.conflict)'));
assert(run('frames.some(f=>f.action.includes("B 依 A 的安排帶位"))'));
run('load(2)');
assert.equal(run('groups.map(arrivalMinute).join()'),'1150,1165');
run("policy='ticket';resetGroups()");
assert.equal(run('groups.map(arrivalMinute).join()'),'1168,1165');
const buffet = (kind,policy) => run(`BuffetModel.simulate('${kind}','${policy}')`);
const supply = buffet('supply','buffer');
assert.equal(supply[0].base,1140);
assert.equal(supply.find(f=>f.title.startsWith('外場發現')).dishes[0].stock,2);
assert.equal(supply[0].dishes.map(d=>d.name).join(),'香草烤雞,焗烤千層麵,炒蔬菜,濃湯');
for (const policy of ['mutex','binary','peterson']) {
  const frames=buffet('tongs',policy);
  assert.equal(frames[0].base,1180);
  assert(frames.every(f=>!f.holder||f.people.find(p=>p.id===f.holder).status==='taking'));
}
const orders = run("FastFoodModel.simulate('fcfs','fcfs')[0].orders");
assert.equal(orders.map(o=>o.source).join(),'櫃檯,櫃檯,櫃檯');
assert.equal(orders.map(o=>o.name).join(),'大麥克套餐,麥香雞套餐,單點小薯');
const sjf=run("FastFoodModel.simulate('sjf','sjf')[0].orders");
assert(sjf[0].arrival<sjf[1].arrival && sjf[1].arrival<sjf[2].arrival);
assert.equal(sjf[0].items.map(i=>i.qty).join(),'6,3,6');
const factory = require('./dist/factory-model.js');
const before = factory.simulate('avoid')[0];
assert.equal(factory.findSafeOrder(before.slots,before.phase).join(),'B,A,C');
assert.equal(factory.findSafeOrder({...before.slots,oven2:'C'},before.phase),null);
const buffered = factory.simulate('buffer');
assert(buffered.some(f=>f.slots.buffer==='A'&&f.slots.oven1===null&&f.slots.sugar==='B'));
assert(buffered.some(f=>f.slots.buffer==='A'&&f.slots.oven1==='B'&&f.slots.sugar===null));
assert.equal(fs.readdirSync('dist/references').filter(name=>name.endsWith('.pdf')).length,6);
console.log('PASS: PDF examples, cast, times, batch order, roles, tongs ownership and safety decision.');
