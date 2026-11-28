/* Deterministic teaching simulation; state snapshots contain the complete restaurant. */
const BuffetModel=(()=>{
 const copy=s=>JSON.parse(JSON.stringify(s));
 function simulate(kind,policy,{crowd=2,cookTime=3}={}){
  const frames=[];let state={kind,policy,minute:0,base:kind==='supply'?1140:kind==='jobs'?1170:1180,capacity:6,dishes:kind==='jobs'?[{id:'chicken',name:'日式唐揚雞',icon:'🍗',stock:0},{id:'shrimp',name:'炸蝦',icon:'🍤',stock:0}]:[{id:'chicken',name:'香草烤雞',icon:'🍗',stock:kind==='supply'?6:4},{id:'lasagna',name:'焗烤千層麵',icon:'🧀',stock:5},{id:'greens',name:'炒蔬菜',icon:'🥦',stock:4},{id:'soup',name:'濃湯',icon:'🍲',stock:5}],people:[],chef:{status:'idle',dish:null,remaining:0,total:cookTime,ready:0},requests:[],holder:null,signal:1,flags:[false,false],turn:null,served:0,selected:null,stage:0};
  const push=(title,reason,stage,selected=null)=>{state.title=title;state.reason=reason;state.stage=stage;state.selected=selected;frames.push(copy(state));};
  const take=(p,d)=>{if(d.stock<=0)throw Error('Cannot consume an empty tray');d.stock--;p.status='served';p.servedAt=state.minute;state.served++;push(`${p.id} 取得一份${d.name}`,`餐盤剩 ${d.stock} 份，${p.id} 帶著餐點離開取餐隊伍。`,3,p.id);};
  if(kind==='supply'){
   push('19:00，晚餐時段開始','廚房是生產者，最多放六份烤雞的餐盤是有限緩衝區，顧客是消費者。其他料理仍正常供應。',0);
   let id=0;
   for(let m=1;m<=45;m++){
    state.minute=m;const dish=state.dishes[0];
    if(m<=6){const incoming=[];for(let n=0;n<crowd;n++){const p={id:String.fromCharCode(65+id++),dish:'chicken',arrived:m,status:'waiting'};state.people.push(p);incoming.push(p.id);}push(`${incoming.join('、')} 來到烤雞區`,`每分鐘有 ${crowd} 位新顧客抵達；每人取一份。`,0);}
    if(state.chef.status==='cooking'){
     state.chef.remaining--;push('廚房繼續製作烤雞',`距離完成還有 ${state.chef.remaining} 分鐘；顧客仍可取用餐檯上現有的餐點。`,2);
     if(!state.chef.remaining){state.chef.status='ready';state.chef.ready=6;push('下一批六份烤雞完成','餐點先留在廚房出餐口，由服務人員送往餐檯。完成製作不代表顧客已經拿到餐點。',2);}
    }
    if(state.chef.ready>0){
     const amount=Math.min(state.capacity-dish.stock,state.chef.ready);
     if(amount){dish.stock+=amount;state.chef.ready-=amount;push(`服務人員補上 ${amount} 份烤雞`,`餐盤現在有 ${dish.stock} / 6 份；${state.chef.ready?`廚房還有 ${state.chef.ready} 份，等待餐盤騰出空間。`:'本批補菜完成。'}`,2);}
     if(state.chef.ready){push('餐盤已滿，剩餘餐點在出餐口等候','有限餐盤不能放超過六份；生產者要等空間，不能直接覆蓋或丟掉原有餐點。',4);}else{state.chef.status='idle';state.chef.dish=null;state.requests=[];}
    }
    for(const p of state.people.filter(p=>p.status==='waiting')){
     if(dish.stock>0)take(p,dish);
     else{push('烤雞空盤，顧客在餐檯前等待',`${state.people.filter(p=>p.status==='waiting').length} 位顧客尚未取到烤雞；空盤時不能取餐，只能等廚房補菜。`,4);break;}
    }
    if(dish.stock<=2&&state.chef.status==='idle'&&(m<6||state.people.some(p=>p.status==='waiting'))){
     state.requests=[{dish:'chicken',status:'pending',notified:m}];push('外場發現只剩三分之一以下，通知廚房',`現在剩 ${dish.stock} / 6 份；提出一筆補菜需求，避免重複下單。`,1);
     state.chef={status:'cooking',dish:'chicken',remaining:cookTime,total:cookTime,ready:0};state.requests[0].status='cooking';push('廚師開始製作下一批',`製作需要 ${cookTime} 分鐘。比較顧客抵達速度與補菜時間，觀察是否會空盤。`,2);
    }
    if(m>=6&&state.people.every(p=>p.status==='served')){push('這一輪顧客都取得餐點','餐廳仍在營業；切換人潮或製作時間，重新觀察空盤與等待的變化。',4);break;}
   }
  }else if(kind==='jobs'){
   state.people=Array.from({length:crowd+2},(_,i)=>({id:String.fromCharCode(65+i),dish:'shrimp',arrived:0,status:'waiting'}));
   state.requests=[{dish:'chicken',notified:-1,status:'pending'},{dish:'shrimp',notified:0,status:'pending'}];
   push('兩道料理都空盤，但只有一台炸鍋','19:29 先通知唐揚雞；19:30 再通知炸蝦。唐揚雞沒人等，炸蝦已有顧客排隊。廚師現在才開始選工作。',0);
   const jobs=[...state.requests].sort((a,b)=>policy==='priority'?(state.people.filter(p=>p.dish===b.dish).length-state.people.filter(p=>p.dish===a.dish).length||a.notified-b.notified):a.notified-b.notified);
   for(const job of jobs){const dish=state.dishes.find(d=>d.id===job.dish),request=state.requests.find(r=>r.dish===job.dish);request.status='cooking';
    state.chef={status:'cooking',dish:job.dish,remaining:cookTime,total:cookTime,ready:0};
    push(`廚師先選擇${dish.name}`,policy==='priority'?`依目前等待人數優先；${dish.name}前有 ${state.people.filter(p=>p.dish===job.dish&&p.status==='waiting').length} 位顧客。工作開始後不插單。`:'依補菜通知先後處理：先唐揚雞，再炸蝦。已經開始的製作不中斷。',1);
    for(let m=0;m<cookTime;m++){state.minute++;state.chef.remaining--;push(`炸鍋正在製作${dish.name}`,`唯一炸鍋被這道料理占用，其他補菜工作先等待。距離完成還有 ${state.chef.remaining} 分鐘。`,2);}
    state.chef.status='ready';state.chef.ready=6;push(`${dish.name}完成，準備送餐`,'製作完成後，服務人員才將料理從出餐口送到餐檯。',2);
    dish.stock=6;state.chef={status:'idle',dish:null,remaining:0,total:cookTime,ready:0};request.status='done';push(`服務人員補滿${dish.name}`,`餐檯有六份${dish.name}，現在才可讓顧客取用。`,3);
    for(const p of state.people.filter(p=>p.dish===job.dish&&p.status==='waiting'))take(p,dish);
   }
   push('兩筆補菜工作都完成',`炸蝦顧客等了 ${state.people[0].servedAt} 分鐘才取到餐點。切換 FCFS 與需求優先，在相同資料下比較等待時間。`,4);
  }else{
   state.people=[{id:'A',dish:'chicken',arrived:0,status:'waiting'},{id:'B',dish:'chicken',arrived:0,status:'waiting'}];
   const acquire=(id)=>{if(state.holder!==null||state.signal!==1)throw Error('Tongs are busy');state.courtesy='using-'+id;state.holder=id;state.signal=0;state.people.find(p=>p.id===id).status='taking';push(`${id} 拿起唯一一支餐夾`,`${id} 進入取餐的臨界區。另一位留在旁邊等待；餐夾可用值現在是 0。`,2,id);};
   const release=(id)=>{
    const diner=state.people.find(p=>p.id===id);
    state.dishes[0].stock--;
    push(id+' 夾好一份烤雞，準備歸還餐夾','顧客仍在餐檯旁，另一位要等餐夾放回。',3,id);
    diner.status='served';diner.servedAt=state.minute;state.served++;state.holder=null;state.signal=1;state.flags[id==='A'?0:1]=false;state.courtesy='return-'+id;push(`${id} 放回餐夾`,`${id} 完成取餐並離開，餐夾可用值恢復為 1，下一位才能拿取。`,3,id);};
   push('A、B 同時來到烤雞餐檯','餐盤有四份烤雞，但只有一支餐夾。限制來自工具數量，不是食物不足。',0);
   if(policy==='peterson'){
    state.courtesy='reach';push('兩人同時伸手，看見對方也想拿','兩人都想使用餐夾，但還沒有人取得。這兩個動作畫面是現場禮讓的前導。',1);
    state.courtesy='withdraw';push('兩人先縮回手，彼此點頭','先停一下，讓彼此有機會確認順序；餐夾仍放在餐檯上，沒有被任何人拿走。',1);
    state.courtesy='yield-A';state.flags[0]=true;state.turn='B';push('A 攤手示意：「你先吧！」','A 看向 B 並讓出位置。教學類比：flag[A] = true、turn = B；現實中以手勢和對話表達。',1,'A');
    state.courtesy='yield-B';state.flags[1]=true;state.turn='A';push('B 回禮：「沒關係，你先！」','B 退半步、攤手讓 A。教學中的交錯次序：flag[B] = true、turn = A，最後確認由 A 先拿。',1,'B');
    state.courtesy='agreed';push('A：「謝謝，那我先。」B：「請！」','雙方確認次序，不再反覆禮讓。A 將前往拿餐夾，B 留在旁邊等待。',1,'A');
    acquire('A');push('B 等在餐檯旁','flag[A] 為 true 且 turn = A，B 先等待。兩人的禮讓已決定次序，不會一直互相退讓。',2,'B');release('A');
    state.courtesy='invite-B';push('A 已歸還餐夾，B：「換我了，謝謝。」','flag[A] 已變成 false，B 不再滿足等待條件。這是理想共享記憶體模型的思想示範。',1,'B');acquire('B');release('B');
   }else{acquire('A');push('B 看見餐夾被 A 拿走，先等候',policy==='binary'?'二元號誌為 0，B 不能成功取得使用許可；等 A 歸還後再試。':'餐夾由 A 持有，B 不能同時進入取餐的臨界區。',2,'B');release('A');acquire('B');release('B');}
   push('兩位顧客都完成取餐','任一步驟都只有一位顧客使用餐夾。Mutex 與二元號誌在這個例子中呈現相同的互斥效果，兩者一般語意仍有差異。',4);
  }
  return frames;
 }
 return {simulate};
})();
