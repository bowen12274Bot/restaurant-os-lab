(() => {
  if (!document.querySelector) return;
  const sidebar = document.createElement('aside');
  sidebar.id = 'ai-sidebar';
  sidebar.hidden = true;
  sidebar.setAttribute('aria-labelledby', 'ai-title');
  sidebar.innerHTML = `<div class="ai-heading"><h2 id="ai-title">詢問 AI</h2>
    <button type="button" data-close aria-label="收合 AI 對話欄">收合</button></div>
    <p class="ai-scene"></p><div class="ai-thread" role="log" aria-label="對話紀錄"></div>
    <p class="ai-status" role="status"></p><form><label for="ai-question">你的問題</label>
    <textarea id="ai-question" rows="2" maxlength="2000" required></textarea><button>送出</button></form>`;
  document.body.append(sidebar);
  const form = sidebar.querySelector('form');
  const input = form.querySelector('textarea');
  const log = sidebar.querySelector('.ai-thread');
  const threads = new Map();
  const currentPanel = () => document.querySelector('main > [role=tabpanel]:not([hidden])');
  const currentArea = () => currentPanel().querySelector('.workspace:not([hidden]),.extra-lab:not([hidden])');

  function conversation() {
    const world = currentPanel().id.replace(/Panel$/, '');
    if (!threads.has(world)) threads.set(world, {world, messages:[], draft:'', busy:false, status:''});
    return threads.get(world);
  }
  function render() {
    if (sidebar.hidden) return;
    const thread = conversation();
    sidebar.querySelector('.ai-scene').textContent = document.getElementById(thread.world+'Tab').textContent;
    log.replaceChildren();
    for (const message of thread.messages) {
      const item = document.createElement('div');
      item.className = 'ai-message ' + message.role;
      const author = document.createElement('b');
      author.textContent = message.role === 'user' ? '你' : 'AI';
      const body = document.createElement('p');
      body.textContent = message.content;
      item.append(author, body);
      log.append(item);
    }
    log.scrollTop = log.scrollHeight;
    input.value = thread.draft;
    sidebar.querySelector('.ai-status').textContent = thread.status;
    form.querySelector('button').disabled = thread.busy;
  }
  function toggle(open) {
    sidebar.hidden = !open;
    document.body.classList.toggle('ai-open', open);
    document.querySelectorAll('.ask-ai').forEach(button => button.setAttribute('aria-expanded', String(open)));
    if (open) { render(); input.focus(); }
    else currentArea().querySelector('.ask-ai')?.focus();
  }
  document.addEventListener('click', event => {
    if (event.target.closest('.ask-ai')) toggle(sidebar.hidden);
  });
  sidebar.querySelector('[data-close]').onclick = () => toggle(false);
  sidebar.addEventListener('keydown', event => {
    if (event.key === 'Escape') { event.stopPropagation(); toggle(false); }
  });
  const observer = new MutationObserver(render);
  document.querySelectorAll('main > [role=tabpanel]').forEach(panel =>
    observer.observe(panel, {attributes:true, attributeFilter:['hidden']}));
  input.oninput = () => { conversation().draft = input.value; };

  form.onsubmit = async event => {
    event.preventDefault();
    const thread = conversation();
    const question = input.value.trim();
    if (!question || thread.busy) return;
    const endpoint = document.querySelector('meta[name="ai-endpoint"]')?.content.trim();
    if (!endpoint && location.protocol === 'file:') {
      thread.draft = input.value;
      thread.status = '請啟動 AI 服務，並從 http://127.0.0.1:8787 開啟報告後提問。';
      render();
      return;
    }
    const area = currentArea();
    const text = selector => area.querySelector(selector)?.innerText.trim() || '';
    const settings = [...area.querySelectorAll('.toolbar select')].filter(el => !el.closest('.playback'))
      .map(el => el.selectedOptions[0]?.textContent).filter(Boolean).join('、');
    const history = thread.messages.filter(message => !message.failed).slice(-6)
      .map(({role, content}) => ({role, content:content.slice(0,800)}));
    const payload = {world:thread.world, title:text('.topline h2'), algorithm:text('.algorithm-current strong'),
      settings, step:text('.scene-cue'), metrics:text('.metrics,.buffet-metrics,.ff-metrics,.fx-metrics,.resource-metrics'), history, question};
    const asked = {role:'user', content:question};
    const reply = {role:'assistant', content:''};
    thread.messages.push(asked);
    thread.draft = '';
    thread.busy = true;
    thread.status = '正在回答…';
    render();
    try {
      const response = await fetch(endpoint || '/api/ask', {method:'POST',
        headers:{'Content-Type':'application/json', Accept:'application/x-ndjson'}, body:JSON.stringify(payload)});
      if (!response.ok || !response.headers.get('content-type')?.includes('application/x-ndjson')) {
        const data = await response.json().catch(() => ({}));
        if (!response.ok || typeof data.answer !== 'string') throw Error(data.error || 'AI 服務未能接受請求。');
        reply.content = data.answer;
        if (data.sources?.length) reply.content += '\n\n檢索來源\n'+data.sources.join('\n');
        thread.messages.push(reply);
        thread.status = '';
        return;
      }
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = '', finished = false;
      try {
        while (!finished) {
          const {value,done} = await reader.read();
          if (done) throw Error('串流中斷，回答未完成。');
          buffer += value;
          let boundary;
          while ((boundary = buffer.indexOf('\n')) >= 0) {
            const part = JSON.parse(buffer.slice(0,boundary));
            buffer = buffer.slice(boundary+1);
            if (part.event === 'done' || part.event === 'error') window.reportAiTiming?.(part);
            if (part.event === 'error') throw Error(part.error);
            if (part.event === 'queued') thread.status = '已排隊，等待模型…';
            if (part.event === 'start') thread.status = '正在回答…';
            if (part.event === 'delta' || part.event === 'done') {
              if (thread.messages.at(-1) !== reply) thread.messages.push(reply);
              if (part.event === 'delta') reply.content += part.text;
              else {
                if (part.finish === 'length') reply.content += '\n〔已達模型生成上限〕';
                if (part.sources?.length) reply.content += '\n\n檢索來源\n'+part.sources.join('\n');
                thread.status = '';
                finished = true;
                break;
              }
            }
          }
          if (conversation() === thread) render();
        }
      } finally { await reader.cancel().catch(() => {}); reader.releaseLock(); }
    } catch (error) {
      window.reportAiTiming?.({event:'error', error:error.message});
      asked.failed = reply.failed = true;
      if (thread.messages.at(-1) === reply) reply.content += '\n〔回答未完成〕';
      else thread.messages.pop();
      if (!thread.draft) thread.draft = question;
      thread.status = error instanceof TypeError ? '無法連上 AI 服務，請確認網路與服務網址。' : error.message;
    } finally {
      thread.busy = false;
      if (conversation() === thread) render();
    }
  };
})();
