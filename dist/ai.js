(() => {
  if (!document.querySelector) return;
  const sidebar = document.createElement('aside');
  sidebar.id='ai-sidebar';
  sidebar.hidden=true;
  sidebar.setAttribute('aria-labelledby','ai-title');
  sidebar.innerHTML = `<div class="ai-heading"><h2 id="ai-title">詢問 AI</h2><button type="button" data-close aria-label="收合 AI 對話欄">收合</button></div>
    <div class="ai-service">尚未連線</div><p class="ai-scene"></p><div class="ai-thread" role="log" aria-label="對話紀錄"></div>
    <p class="ai-status" role="status"></p><form><label for="ai-question">你的問題</label>
    <textarea id="ai-question" rows="2" maxlength="2000" required></textarea><button>送出</button></form>`;
  document.body.append(sidebar);
  const form=sidebar.querySelector('form'), input=form.querySelector('textarea'), log=sidebar.querySelector('.ai-thread');
  const service=sidebar.querySelector('.ai-service');
  const currentPanel=()=>document.querySelector('main > [role=tabpanel]:not([hidden])');
  const currentArea=()=>currentPanel().querySelector('.workspace:not([hidden]),.extra-lab:not([hidden])');
  const endpoint=document.querySelector('meta[name="ai-endpoint"]')?.content.trim() || (location.protocol==='file:'?'':'/api/ask');
  const threads=new Map();
  let view, status, sampled=0, poll, tick, controller;
  function conversation() {
    const world=currentPanel().id.replace(/Panel$/,'');
    if (!threads.has(world)) threads.set(world,{world,turns:[],draft:'',busy:false,notice:''});
    return threads.get(world);
  }
  function node(tag,cls,text) {
    const el=document.createElement(tag);
    if (cls) el.className=cls;
    if (text!=null) el.textContent=text;
    return el;
  }
  const seconds=ms=>(ms/1000).toFixed(1)+' 秒';
  const stageLabels={retrieval:'正在檢索專題知識',preparation:'正在準備模型輸入',
    model_processing:'正在處理模型請求',thinking:'模型正在思考',generating:'正在生成回答'};
  const statLabels={
    model:'模型',finish:'原生終止原因',queue_ms:'FCFS 等待',task_ms:'開始處理至終止',
    retrieval_ms:'RAG 檢索',documents:'採用文件數',context_tokens:'Context（tokens）',
    input_tokens:'模板化輸入（tokens）',generation_budget:'可用生成額度（tokens）',
    generated_tokens:'實際生成（tokens）',first_native_ms:'引擎請求至首個原生訊框',
    first_visible_ms:'引擎請求至首段可見回答',engine_ms:'引擎請求至原生終止',
    prefill_ms:'原生 Prefill',decode_ms:'原生 Decode',decode_tokens_per_s:'生成速度（tokens/s）',
    cache_tokens:'快取輸入（tokens）',evaluated_tokens:'重新評估（tokens）',
    prompt_eval_count:'Ollama prompt_eval_count',usage_prompt_tokens:'Qwen usage.prompt_tokens',
    thinking_chars:'思考非空白字元數',visible_chars:'回答非空白字元數'
  };
  function elapsed(ms) {
    const s=Math.floor(ms/1000);
    return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');
  }
  function updateClocks() {
    let running=false;
    const state=status?.state;
    const label={CONNECTING:'連線中',LOADING:'模型載入中',READY:'模型已就緒',
      DISCONNECTED:status?.attempted?'模型連線中斷或設定異常':'尚未連線',UNAVAILABLE:'本機服務無法連線'}[state]||'尚未連線';
    const parts=[label,status?.model];
    if (state==='CONNECTING'||state==='LOADING') {
      running=true;
      parts.push(elapsed(status.durations[state]+performance.now()-sampled));
    }
    service.textContent=parts.filter(Boolean).join(' · ');
    service.title=Object.entries(status?.durations||{}).map(([k,v])=>(k==='CONNECTING'?'連線':'模型載入')+' '+seconds(v)).join(' · ');
    const turn=view?.turns.at(-1);
    if (turn && turn.end==null) {
      running=true;
      turn.caption.textContent=turn.stage+' · '+elapsed(performance.now()-turn.start);
    }
    if (running && !tick && !sidebar.hidden) tick=setInterval(updateClocks,250);
    if (!running || sidebar.hidden) {clearInterval(tick); tick=null;}
  }
  async function readStatus(signal) {
    try {
      const res=await fetch(new URL('status',new URL(endpoint,location.href)),{signal:AbortSignal.any([signal,AbortSignal.timeout(4500)]),cache:'no-store'});
      if (!res.ok) throw Error();
      const data=await res.json();
      if (!signal.aborted) {status=data;sampled=performance.now();}
    } catch { if (!signal.aborted) status={state:'UNAVAILABLE'}; }
    if (!signal.aborted) {
      updateClocks();
      poll=setTimeout(()=>readStatus(signal),1500);
    }
  }
  function render() {
    if (sidebar.hidden) return;
    const thread=conversation();
    if (view!==thread) {
      view=thread;
      log.replaceChildren(...thread.turns.flatMap(t=>t.nodes));
      log.scrollTop=log.scrollHeight;
    }
    sidebar.querySelector('.ai-scene').textContent=document.getElementById(thread.world+'Tab').textContent;
    input.value=thread.draft;
    sidebar.querySelector('.ai-status').textContent=thread.notice;
    form.querySelector('button').disabled=thread.busy;
    updateClocks();
  }
  function toggle(open) {
    sidebar.hidden=!open;
    document.body.classList.toggle('ai-open',open);
    document.querySelectorAll('.ask-ai').forEach(b=>b.setAttribute('aria-expanded',String(open)));
    clearTimeout(poll); controller?.abort();
    clearInterval(tick); tick=null;
    if (open) {
      status=undefined;
      if (endpoint) {controller=new AbortController(); readStatus(controller.signal);}
      render(); input.focus();
    } else currentArea().querySelector('.ask-ai')?.focus();
  }
  document.addEventListener('click',e=>{if(e.target.closest('.ask-ai')) toggle(sidebar.hidden);});
  sidebar.querySelector('[data-close]').onclick=()=>toggle(false);
  sidebar.addEventListener('keydown',e=>{if(e.key==='Escape'){e.stopPropagation();toggle(false);}});
  const observer=new MutationObserver(render);
  document.querySelectorAll('main > [role=tabpanel]').forEach(p=>observer.observe(p,{attributes:true,attributeFilter:['hidden']}));
  input.oninput=()=>{conversation().draft=input.value;};

  function newTurn(question,context,start) {
    const user=node('div','ai-message user'), assistant=node('div','ai-message assistant');
    const body=node('div','ai-answer'), caption=node('small','ai-caption');
    user.append(node('b','','你'),node('p','',question));
    assistant.append(node('b','','AI'),body,caption);
    return {question,context,start,body,caption,nodes:[user,assistant],content:'',stage:'正在傳送問題',
      first:null,end:null,model:'',finish:'',error:''};
  }
  function paintAnswer(turn) {
    turn.paint=null;
    const follow=log.scrollHeight-log.scrollTop-log.clientHeight<50;
    renderAiMarkdown(turn.body,turn.content);
    if (turn.first==null && turn.body.textContent.trim()) turn.first=performance.now();
    if (turn.first!=null) turn.stage='正在生成回答';
    if (view?.turns.at(-1)===turn && follow) log.scrollTop=log.scrollHeight;
  }
  function showText(turn,delta) {
    turn.content+=delta;
    if (turn.first==null) paintAnswer(turn);
    else if (turn.paint==null) turn.paint=requestAnimationFrame(()=>paintAnswer(turn));
  }
  function flushAnswer(turn) {
    if (turn.paint!=null) {
      cancelAnimationFrame(turn.paint);
      paintAnswer(turn);
    }
  }
  function finishTurn(turn) {
    const total=seconds(turn.end-turn.start);
    const first=turn.first==null?'':seconds(turn.first-turn.start);
    const outcome=turn.error?'回答失敗 · '+turn.error:turn.finish==='length'?'已達模型生成上限':turn.content.trim()?'回答完成':'回答完成，未產生可見文字';
    turn.caption.textContent=[outcome,first && '首段 '+first,'總耗時 '+total].filter(Boolean).join(' · ');
    const details=node('details','ai-details');
    details.append(node('summary','','本次推論資訊'));
    const rows=[['模型',turn.stats?.model?'':turn.model],['首段回答（本機）',first],['總耗時（本機）',total],
      ['終止原因',turn.stats?.finish===turn.finish?'':turn.finish]];
    for(const [key,value] of rows) if(value) details.append(node('div','',key+'　'+value));
    if (turn.stats && Object.keys(turn.stats).length) {
      details.append(node('strong','','研究室端統計'));
      for (const [key,label] of Object.entries(statLabels)) {
        const value=turn.stats[key];
        if (value!=null) details.append(node('div','',label+'　'+value+(key.endsWith('_ms')?' ms':'')));
      }
    }
    turn.nodes[1].append(details);
  }
  form.onsubmit=async e=>{
    e.preventDefault();
    const start=performance.now(),thread=conversation(),question=input.value.trim();
    if(!question||thread.busy) return;
    if(!endpoint) {
      thread.notice='請啟動 AI 服務，並從 http://127.0.0.1:8787 開啟報告後提問。';
      render(); return;
    }
    const context=reportAiContext(thread.world,currentArea());
    const history=thread.turns.filter(t=>!t.error && t.end!=null && t.content.trim() &&
      t.context.demonstration_id===context.demonstration_id && t.context.policy===context.policy)
      .slice(-3).flatMap(t=>[{role:'user',content:t.question.slice(0,800)},{role:'assistant',content:t.content.slice(0,800)}]);
    const turn=newTurn(question,context,start);
    thread.turns.push(turn); log.append(...turn.nodes);
    thread.busy=true;thread.notice='';thread.draft='';render();
    log.scrollTop=log.scrollHeight;
    try {
      const request=fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/x-ndjson'},
        body:JSON.stringify({...context,history,question})});
      turn.stage='等待模型處理';
      const response=await request;
      if (!response.ok || !response.headers.get('content-type')?.includes('application/x-ndjson')) {
        const data=await response.json().catch(()=>({}));
        turn.stats=data.stats;
        if(!response.ok || typeof data.answer!=='string') throw Error(data.error||'AI 服務未能接受請求。');
        showText(turn,data.answer);
        turn.finish=data.finish||'';
        turn.sources=data.sources;
      } else {
        const reader=response.body.pipeThrough(new TextDecoderStream()).getReader();
        let buffer='';
        try {
          while(!turn.finish) {
            const {value,done}=await reader.read();
            if(done) throw Error('串流中斷，回答未完成。');
            buffer+=value;
            let boundary;
            while((boundary=buffer.indexOf('\n'))>=0) {
              const part=JSON.parse(buffer.slice(0,boundary));
              buffer=buffer.slice(boundary+1);
              if(part.event==='error') {turn.stats=part.stats;turn.end=performance.now();throw Error(part.error);}
              if(part.event==='queued') turn.stage='等待模型處理'+(Number.isInteger(part.position)?' · 排隊位置 '+part.position:'');
              if(part.event==='start') turn.stage='正在處理請求';
              if(part.event==='stage' && Object.hasOwn(stageLabels,part.stage)) turn.stage=stageLabels[part.stage];
              if(part.event==='delta') showText(turn,part.text);
              if(part.event==='done') {
                flushAnswer(turn);
                turn.end=performance.now();turn.finish=part.finish;turn.model=part.model;turn.sources=part.sources;
                turn.stats=part.stats;
                window.reportAiTiming?.(part,{firstMs:turn.first==null?null:turn.first-turn.start,totalMs:turn.end-turn.start});break;
              }
            }
            if(view===thread && !sidebar.hidden) updateClocks();
          }
        } finally {await reader.cancel().catch(()=>{});reader.releaseLock();}
      }
    } catch(error) {
      flushAnswer(turn);
      turn.end??=performance.now();
      turn.error=error instanceof TypeError?'無法連上 AI 服務，請確認網路與服務網址。':error.message;
      window.reportAiTiming?.({event:'error',error:turn.error,stats:turn.stats},{
        firstMs:turn.first==null?null:turn.first-turn.start,totalMs:turn.end-turn.start});
      if (!thread.draft) thread.draft=question;
    } finally {
      turn.end??=performance.now();
      if (turn.sources?.length) turn.nodes[1].append(node('div','ai-sources','檢索來源\n'+turn.sources.join('\n')));
      finishTurn(turn);thread.busy=false;
      if(view===thread) render();
    }
  };
})();
