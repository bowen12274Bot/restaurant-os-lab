const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync('dist/index.html','utf8'),ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(x=>x[1]);
assert.equal(new Set(ids).size,ids.length,'Every ID must be unique');
const elements=new Map(ids.map(id=>[id,{value:id==='speed'?'1400':['bfSpeed','ffSpeed'].includes(id)?'1800':['bfCook','ffThreshold'].includes(id)?'3':'2',innerHTML:'',textContent:'',style:{},firstChild:{textContent:''},parentElement:{className:''},scrollHeight:0,attributes:{},setAttribute(k,v){this.attributes[k]=v},focus(){this.focused=true}}]));
const document={getElementById(id){assert(elements.has(id),'Missing HTML element: '+id);return elements.get(id)}};
let nextId=1;const timers=new Set();const window={location:{hash:''},history:{replaceState(a,b,hash){window.location.hash=hash}},addEventListener(){}};
const context=vm.createContext({document,window,setInterval(){const id=nextId++;timers.add(id);return id},clearInterval(id){timers.delete(id)}}),run=s=>vm.runInContext(s,context);
for(const match of html.matchAll(/<script src="([^"]+)"/g))run(fs.readFileSync('dist/'+match[1],'utf8'));
assert.equal(elements.get('restaurantPanel').hidden,false);assert.equal(elements.get('buffetPanel').hidden,true);
run('next();');const restaurantPos=run('pos');elements.get('play').onclick();assert.equal(timers.size,1);
elements.get('buffetTab').onclick();assert.equal(timers.size,0);assert.equal(window.location.hash,'#buffet');assert.equal(elements.get('buffetPanel').hidden,false);assert.equal(elements.get('restaurantPanel').hidden,true);
run('nextBuffet();');const buffetPos=run('buffetPos');elements.get('bfPlay').onclick();assert.equal(timers.size,1);
elements.get('restaurantTab').onclick();assert.equal(timers.size,0);assert.equal(run('pos'),restaurantPos);assert.equal(run('buffetPos'),buffetPos);
assert.equal(elements.get('restaurantTab').attributes['aria-selected'],'true');
elements.get('restaurantTab').onkeydown({key:'ArrowRight',preventDefault(){}});assert.equal(elements.get('buffetPanel').hidden,false);assert.equal(elements.get('buffetTab').focused,true);
for(let scene=0;scene<4;scene++)run(`load(${scene});for(pos=0;pos<frames.length;pos++)render();pos=0;render();`);
for(const kind of ['supply','jobs','tongs'])run(`loadBuffet('${kind}');for(buffetPos=0;buffetPos<buffetFrames.length;buffetPos++)renderBuffet();buffetPos=0;renderBuffet();`);
assert.match(fs.readFileSync('dist/buffet.html','utf8'),/index.html#buffet/);
elements.get('buffetTab').onkeydown({key:'ArrowRight',preventDefault(){}});
assert.equal(elements.get('fastfoodPanel').hidden,false);assert.equal(elements.get('fastfoodTab').focused,true);
run('nextFastFood()');const fastPos=run('fastPos');elements.get('ffPlay').onclick();assert.equal(timers.size,1);
elements.get('restaurantTab').onclick();assert.equal(timers.size,0);assert.equal(run('fastPos'),fastPos);
elements.get('fastfoodTab').onclick();assert.equal(elements.get('buffetPanel').hidden,true);assert.equal(elements.get('restaurantPanel').hidden,true);
for(const kind of ['fcfs','sjf','srtf','aging']){
 run(`loadFastFood('${kind}')`);const policies=run('fastScenes[fastKind].options.map(o=>o[0])');
 for(const policy of policies)run(`fastPolicy='${policy}';resetFastFood();for(fastPos=0;fastPos<fastFrames.length;fastPos++)renderFastFood();fastPos=0;renderFastFood();`);
}
elements.get('fastfoodTab').onkeydown({key:'ArrowRight',preventDefault(){}});assert.equal(elements.get('factoryPanel').hidden,false);
for(const [from,to] of [['factory','warehouse'],['warehouse','irrigation'],['irrigation','restaurant']]){elements.get(from+'Tab').onkeydown({key:'ArrowRight',preventDefault(){}});assert.equal(elements.get(to+'Panel').hidden,false);}
console.log('PASS: one DOM, unique IDs, six page tabs, timer pausing, preserved progress, keyboard navigation and original UI frames.');
