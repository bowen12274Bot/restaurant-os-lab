/* Discrete, transfer-before-release model. A batch keeps its station until
   the next station accepts it. This is a route-aware safety demonstration. */
const FactoryModel = (() => {
 const route=['初烤','上糖','回爐','完成'];
 // A batch can release its current station only when its next station accepts it.
 function findSafeOrder(slots, phases){
  const visited=new Set();
  function search(occupied,progress,finished){
   if(finished.length===3)return finished;
   const key=JSON.stringify([occupied,progress]);
   if(visited.has(key))return null;
   visited.add(key);
   for(const id of ['B','A','C']){
    if(progress[id]===3)continue;
    const from=Object.keys(occupied).find(station=>occupied[station]===id);
    const step=from ? progress[id]+1 : 0;
    const destinations=step===3?['exit']:step===1?['sugar']:['oven1','oven2'];
    for(const to of destinations){
     if(occupied[to])continue;
     const next={...occupied};
     if(from)next[from]=null;
     if(to!=='exit')next[to]=id;
     const order=search(next,{...progress,[id]:step},to==='exit'?[...finished,id]:finished);
     if(order)return order;
    }
   }
   return null;
  }
  return search(slots,phases,Object.keys(phases).filter(id=>phases[id]===3));
 }
 function simulate(policy){
  let slots={oven1:'A',oven2:null,sugar:'B',buffer:null},phase={A:0,B:1,C:0},done=[],frames=[];
  const push=(title,reason,edges=[])=>frames.push({title,reason,edges,slots:{...slots},phase:{...phase},done:[...done]});
  function move(id,to){const from=Object.keys(slots).find(k=>slots[k]===id);if(slots[to])throw Error('Occupied destination');if(from)slots[from]=null;slots[to]=id;}
  function finish(id){const from=Object.keys(slots).find(k=>slots[k]===id);slots[from]=null;phase[id]=3;done.push(id);}
  if(policy==='serial'){
   slots={oven1:null,oven2:null,sugar:'B',buffer:null};
   push('循序模式：先處理已在上糖的 B','為了展示保守預防，A、C 尚未投入產線；此起始狀態與其餘三模式不同，不能直接比較工時。');
   move('B','oven2');phase.B=2;push('B 上糖完畢，回爐','同一時間只允許一批進入整段製程。');finish('B');push('B 完成，才輪到 A','烤爐 1 雖空著，仍限制新批次進入。');
   for(const id of ['A','C']){move(id,'oven1');push(id+' 開始第一次烘烤','其他批次留在入口等候。');move(id,'sugar');phase[id]=1;push(id+' 移到上糖站','先完成本批，再讓下一批開始。');move(id,'oven1');phase[id]=2;push(id+' 回爐第二次烘烤','不存在跨批次占有並等待。');finish(id);push(id+' 加工完成','釋放設備。');}
  }else{
   push('B 正在上糖，A 初烤，C 等待投入','兩個烤爐位置、一個上糖站；無暫放區時，下一站接收前不能離開原設備。');
   if(policy==='unsafe'||policy==='buffer'){
    move('C','oven2');push('批准 C 進入空著的烤爐 2','C 必須先初烤，不能直接上糖。');
    push('A、C 初烤完成；B 上糖完成','A、C 想進上糖站；B 想回任一烤爐。各批仍占住原設備。',['A → B','C → B','B → A 或 C']);
    if(policy==='unsafe'){push('死結：誰也不能先移動','A、C 等 B 釋放上糖站；B 等 A 或 C 釋放烤爐。沒有合法下一步。',['A → B','C → B','B → A 或 C']);return frames;}
    move('A','buffer');push('把 A 放到新增的暫放區','A 移入符合衛生、溫度與品質要求的暫放區，釋放烤爐 1。新增設備需要空間與維護成本。');
    move('B','oven1');phase.B=2;push('B 取得烤爐 1，釋放上糖站','A 不再占著烤爐等待，循環被打破。');move('A','sugar');phase.A=1;push('A 從暫放區移往上糖站','暫放區恢復空位。');
   }else{
    const proposedOrder=findSafeOrder({...slots,oven2:'C'},phase);
    const reservedOrder=findSafeOrder(slots,phase);
    if(proposedOrder||!reservedOrder)throw Error('Unexpected safety result for the example line');
    push('先試算：如果把烤爐 2 給 C？','試配後三個工位全滿，A、C 需上糖，B 需烤爐。逐一檢查後沒有安全完成順序。');
    push('暫緩 C：保留最後一個烤爐','保留空位後可依序完成 '+reservedOrder.join(' → ')+'。C 留在入口等候。');
    move('B','oven2');phase.B=2;push('B 回烤爐 2；A 仍在烤爐 1','保留空位讓 B 回爐，同時釋放上糖站。');move('A','sugar');phase.A=1;push('A 移往上糖站','A 與 B 可以同時加工，並非整批串行。');
   }
   finish('B');push('B 完成並離開','安全序列第一批完成。');move('A','oven1');phase.A=2;push('A 回爐進行第二次烘烤','上糖站釋放。');
   if(policy==='buffer'){move('C','sugar');phase.C=1;push('C 初烤已完成，現在上糖','C 沒有跳過第一次烘烤。');}
   finish('A');push('A 完成並離開','安全序列第二批完成。');
   if(policy==='avoid'){move('C','oven1');push('現在批准 C 開始初烤','B、A 已完成，C 可依完整路徑加工。');move('C','sugar');phase.C=1;push('C 初烤完成，移往上糖站','烤爐 → 上糖 → 烤爐。');}
   move('C','oven1');phase.C=2;push('C 上糖完成，回爐','每批都遵守相同加工順序。');finish('C');push('三批全部完成','B → A → C；比較空設備是否應立即分配，以及暫放區如何改變等待條件。');
  }
  return frames;
 }
 return {simulate,route,findSafeOrder};
})();
if(typeof module!=='undefined')module.exports=FactoryModel;
