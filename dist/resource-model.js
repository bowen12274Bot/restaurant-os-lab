const ResourceModel = (() => {
  const areas = ['A', 'B', 'C', 'D'];
  const capacity = [3, 7, 10, 5];
  const hectares = [20, 40, 30];
  const load = 4;

  const topics = {
    warehouse: [
      {id:'manual', name:'依經驗選儲位', title:'四個棧板到貨，倉管會放在哪裡？', caption:'人工經驗判斷（管理方式）', label:'倉管決定',
       rules:['B','C','D'].map(zone=>[zone,'指定 '+zone+' 區','人工經驗判斷（管理方式）・由倉管指定合格儲位']),
       note:'物流中心配送冷凍牛肉餅、雞塊與薯條。收貨時核對數量、批號、效期及保存條件。固定儲區先限定食材類別，ABC 分類再依出貨頻率或重要性規劃位置。倉管可依搬運便利性及經驗在合格位置中選擇，必須留下正確的儲位紀錄。人工判斷沒有固定搜尋順序或指定的 OS 演算法。此頁沿用比較題的容量，讓你扮演倉管。'},
      {id:'fit', name:'比較儲位分配', title:'相同的四個棧板，三種規則會選哪一區？', caption:'First Fit ／ Best Fit ／ Worst Fit', label:'分配規則',
       rules:[['first','依序找第一區','First Fit（最先適應）'],['best','留下最少空位','Best Fit（最佳適應）'],['worst','選最大可用空間','Worst Fit（最差適應）']],
       note:'四區的食品保存、分類、搬運條件都符合要求，搬運便利性相近。A、B、C、D 的初始空位為 3、7、10、5。First Fit 找到第一個能放下整批的區域便停止。Best Fit 比較合格位置的剩餘量，Worst Fit 選最大空間。這是單次配置，長期效果仍取決於後續進出貨。'},
      {id:'dispatch', name:'批次出庫', title:'門市補貨，該先取哪一批牛肉餅？', caption:'FIFO ／ FEFO', label:'批次條件',
       rules:[['fifo','效期無衝突','FIFO（先進先出）・依入庫先後'],['fefo','新批較早到期','FEFO（先到期先出）・依有效期限']],
       note:'兩批牛肉餅保存條件相同，均在有效期限內。先看批號、入庫先後及效期，再決定門市訂單的取貨批次。用新批先到期展示效期順序與入庫順序不同時的選擇。FIFO、FEFO 在此描述食品倉儲出貨，與 OS 的 FIFO 頁面置換用途不同。'}
    ],
    irrigation: [
      {id:'rotation', name:'三區輪流供水', title:'同一條水圳，今天輪到哪一區？', caption:'Round Robin', label:'供水計畫',
       rules:[['rr','固定順序輪灌','Round Robin（輪轉排程）・每天輪一區']],
       note:'近期少雨，河川水量下降。農田水利署與各地管理處規劃水量、時段及順序，由掌水工調整水門。A、B、C 三個稻作灌區共用水源。以一天為輪灌時段，各區定期取得水源。這三區及排程均為 PDF 的教學示例。'},
      {id:'weighted', name:'依面積分配時段', title:'面積不同，各區水門該開幾小時？', caption:'Weighted Round Robin（候選）', label:'供水計畫',
       rules:[['wrr','依面積分配','Weighted Round Robin（加權輪轉排程）・候選對應']],
       note:'假設供水流量及其他條件相近。A 區 20 公頃、B 區 40 公頃、C 區 30 公頃，依同一輪的 A、B、C 順序，分配 2、4、3 小時。圖上每一格代表一個小時。原文將這種按需求調整時段的做法列為輪轉排程的候選延伸。'},
      {id:'urgent', name:'缺水時調整順位', title:'原定 B 區取水，抽穗的 A 區能否先補水？', caption:'Priority Scheduling（候選）／ Round Robin', label:'調度決定',
       rules:[['priority','評估後先補 A 區','Priority Scheduling（優先權排程）・候選對應'],['planned','比較原定輪灌','Round Robin（輪轉排程）・原定計畫對照']],
       note:'A 區正在抽穗開花，B 區需水相對低，C 區田間尚有適當水量。遇水源下降，管理單位須綜合水情、作物需求及灌溉制度評估是否調序。原文示例為原定 B、評估後先補 A。動畫後續安排 B、C 是示意，用來觀察如何避免其他區長期停灌。'}
    ]
  };

  function storage(topic, rule) {
    const frames = [];
    const seen = [];
    let target = null;
    function step(title, reason, phase, scan=null) {
      frames.push({title,reason,phase,scan,seen:[...seen],target,
        free:capacity.map((n,i)=>n-(phase==='stored'&&i===target?load:0))});
    }
    step('收貨口收到四個棧板','這一批是箱裝冷凍牛肉餅，四個棧板要集中存放。','arrival');
    step('核對到貨資料','倉管核對數量、批號、有效期限與冷凍保存條件，確認合格後入庫。','checked');
    if(topic==='manual') {
      target=areas.indexOf(rule);
      step('倉管指定 '+rule+' 區','依員工對貨架與搬運路線的熟悉程度，選擇放得下整批的儲位。','selected');
    } else {
      for(let i=0;i<capacity.length;i++){
        seen.push(i);
        const fits=capacity[i]>=load;
        step('查看 '+areas[i]+' 區的 '+capacity[i]+' 個空位',
          fits?'放得下四個棧板，若分配在此會剩 '+(capacity[i]-load)+' 位。':'三個空位放不下四個棧板，整批不能拆開。','scan',i);
        if(fits && rule==='first')break;
      }
      const eligible=seen.filter(i=>capacity[i]>=load);
      target=eligible.reduce((best,i)=>{
        if(rule==='best'&&capacity[i]<capacity[best])return i;
        if(rule==='worst'&&capacity[i]>capacity[best])return i;
        return best;
      });
      step('選定 '+areas[target]+' 區',
        {first:'B 是搜尋順序中第一個合格區域，到此停止搜尋。',best:'B、C、D 分別會剩 3、6、1 位，D 的餘量最小。',worst:'B、C、D 目前分別有 7、10、5 位，C 有最大的空間。'}[rule],'selected');
    }
    step('將整批運到 '+areas[target]+' 區','搬運車沿通道運送四個棧板，尚未登記占用。','moving');
    step(areas[target]+' 區完成上架','登記批號與儲位。四個棧板都在同一區，該區剩 '+(capacity[target]-load)+' 個空位。','stored');
    return frames;
  }

  function dispatch(rule){
    const chosen=rule==='fifo'?0:1, name=chosen?'今天的新批':'原有舊批';
    return [
      ['order','門市下單補充牛肉餅','冷凍庫內有較早入庫的舊批，以及今天到貨的新批。'],
      ['check','核對兩批的入庫與效期紀錄',chosen?'示例中的新批較早到期，兩批都仍可出貨。':'兩批保存條件相同，效期安排也沒有衝突。'],
      ['pick','選擇'+name,chosen?'FEFO 比較有效期限，優先取較早到期的新批。':'FIFO 比較入庫先後，優先取較早入庫的舊批。'],
      ['ship',name+'送往出貨口','完成門市訂單的批次選擇並登記出庫，另一批保留在庫內。']
    ].map(([phase,title,reason],i)=>({phase,title,reason,target:i>=2?chosen:null,rule}));
  }

  function water(topic,rule){
    const frames=[], counts=[0,0,0];
    const path=topic==='rotation'?[0,1,2,0]:topic==='weighted'?
      hectares.flatMap((area,i)=>Array(area/10).fill(i)):rule==='priority'?[0,1,2]:[1,2,0];
    function step(title,reason,active=null,slot=-1){
      frames.push({title,reason,active,slot,counts:[...counts],path});
    }
    step(topic==='urgent'?'輪灌表原本排定 B 區取水':'三個稻作灌區共用一套渠道',
      topic==='weighted'?'本輪按面積分配 2、4、3 小時，掌水工依 A、B、C 順序開門。':
      topic==='rotation'?'近期少雨，河川水量下降。掌水工準備依固定日程開啟一區的水門。':'河川水量下降，管理人員先查各區田間水情。');
    if(topic==='urgent')step('管理人員評估三區需水程度',
      rule==='priority'?'A 正抽穗開花，B 需水較低，C 尚有水。核對灌溉制度後，先補 A，再安排其餘灌區。':'保留既定輪灌順序作為對照，觀察 A 需要等幾個時段。');
    path.forEach((active,slot)=>{
      const zone=areas[active];
      counts[active]++;
      if(topic==='weighted'){
        const quota=hectares[active]/10;
        step('第 '+(slot+1)+' 小時供水給 '+zone+' 區',zone+' 區本輪取得 '+counts[active]+' / '+quota+' 小時。'+(counts[active]===quota?'該區時段已足額。':'下一小時繼續向同區供水。'),active,slot);
      }else if(topic==='rotation'){
        step('第 '+(slot+1)+' 天由 '+zone+' 區取水',areas.slice(0,3).filter(x=>x!==zone).join('、')+' 區停灌。'+(slot===3?'回到 A 區，第二輪開始。':'本日只有一扇分水門開啟。'),active,slot);
      }else{
        step('第 '+(slot+1)+' 個時段由 '+zone+' 區取水',
          slot===0?(rule==='priority'?'依評估先補充抽穗開花的 A 區。':'原定 B 區先取水，A 區繼續等候。'):'後續示意安排讓其餘灌區也取得供水機會。',active,slot);
      }
    });
    return frames;
  }
  function simulate(topic,rule){
    if(topic==='manual'||topic==='fit')return storage(topic,rule);
    if(topic==='dispatch')return dispatch(rule);
    return water(topic,rule);
  }
  return {topics,areas,capacity,hectares,load,simulate};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=ResourceModel;
