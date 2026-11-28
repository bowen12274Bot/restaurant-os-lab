(async()=>{
 const coverage={
  restaurant:[
   ['十組',['FCFS'],['FCFS']],
   ['六人桌',['FCFS','Priority Scheduling'],['FCFS','Priority Scheduling']],
   ['六人家庭',['Best Fit'],['Best Fit','對照組']],
   ['取號',['Priority Scheduling','FCFS'],['已報到的預約','依取號時間','依現場報到時間']],
   ['服務員',['Race Condition','Mutual Exclusion','Mutex'],['Race Condition','Mutual Exclusion','紙本','電子候位']]
  ],
  buffet:[
   ['補菜',['Producer–Consumer'],['Producer–Consumer']],
   ['炸蝦',['FCFS','Priority Scheduling'],['FCFS','Priority Scheduling']],
   ['餐夾',['Mutex','Binary Semaphore','Peterson'],['Mutex','Binary Semaphore','思想類比']]
  ],
  fastfood:[
   ['下單順序',['FCFS'],['FCFS']],
   ['小單',['SJF','FCFS'],['SJF','FCFS']],
   ['暫停',['SRTF','SJF'],['候選','SJF']],
   ['久候',['Aging','SJF'],['教學類比','紅色僅提醒']],
   ['魚排',['FIFO'],['FIFO','對照組']]
  ],
  factory:[
   ['回爐',['Deadlock'],['Deadlock（死結）']],
   ['上一批',['Deadlock Prevention'],['Deadlock Prevention']],
   ['最後一個空爐',['Deadlock Avoidance','銀行家類比'],['安全性檢查類比']],
   ['暫放位',['Deadlock Prevention'],['Deadlock Prevention']]
  ],
  warehouse:[
   ['倉管',['人工經驗判斷','管理方式'],['人工經驗判斷','人工經驗判斷','人工經驗判斷']],
   ['四個棧板',['First Fit','Best Fit','Worst Fit'],['First Fit','Best Fit','Worst Fit']],
   ['牛肉餅',['FIFO','FEFO'],['FIFO','FEFO']]
  ],
  irrigation:[
   ['水圳',['Round Robin'],['Round Robin']],
   ['幾小時',['Weighted Round Robin','候選'],['候選對應']],
   ['抽穗',['Priority Scheduling','候選','Round Robin'],['優先權排程）・候選','Round Robin']]
  ]
 };
 const frame=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
 function assert(test,reason){if(!test)throw Error(reason);}
 function visible(el){
   assert(el&&el.textContent.trim(),'Missing text');
   const range=document.createRange();range.selectNodeContents(el);
   for(const r of range.getClientRects()){
     if(!r.width||!r.height)continue;
     const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
     assert(r.x>=-.6&&r.y>=-.6&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1&&hit&&(el.contains(hit)||hit.contains(el)),'Clipped or covered: '+el.textContent);
   }
   assert(el.offsetWidth&&el.offsetHeight,'Hidden: '+el.textContent);
 }
 const mainQuestions=new Set(),questions=new Set();let choices=0;
 for(const [world,topics] of Object.entries(coverage)){
   document.getElementById(world+'Tab').click();await frame();
   const panel=document.getElementById(world+'Panel'),nav=panel.querySelector('nav');
   const main=panel.querySelector('.world-question');
   visible(main);assert(main.textContent.endsWith('？'),'Missing main question '+world);
   mainQuestions.add(main.textContent);
   assert(nav.children.length===topics.length,'Topic count '+world);
   for(const [i,[phrase,sidebar,terms]] of topics.entries()){
     nav.children[i].click();await frame();
     const holder=panel.querySelector(':is(.workspace,.extra-lab):not([hidden])');
     if(holder.querySelector('.inspector-toggle')?.getAttribute('aria-expanded')==='true')holder.querySelector('.inspector-toggle').click();
     const rule=()=>holder.querySelector('.toolbar > label select');
     assert((rule()?.options.length??1)===terms.length,'Rule count '+world+i);
     for(const [j,term] of terms.entries()){
       if(rule()){const select=rule();select.selectedIndex=j;select.dispatchEvent(new Event('change',{bubbles:true}));}
       await frame();
       const caption=nav.children[i].querySelector('.algorithm-caption');
       const question=holder.querySelector('.screen-controls h2'), algorithm=holder.querySelector('.algorithm-current strong');
       visible(caption);visible(question);visible(algorithm);
       assert(sidebar.every(word=>caption.textContent.includes(word)),'Wrong menu label '+world+i);
       assert(question.textContent.includes(phrase)&&question.textContent.endsWith('？')&&question.textContent.length<=40,'Wrong question '+world+i+': '+question.textContent);
       assert(algorithm.textContent.includes(term),'Wrong active rule '+world+i+': '+algorithm.textContent);
       questions.add(question.textContent);choices++;
     }
   }
 }
 assert(mainQuestions.size===6&&questions.size===23&&choices===43,'Incomplete coverage');
 return {worlds:mainQuestions.size,topics:questions.size,choices};
})()
