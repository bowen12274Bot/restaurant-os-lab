import WebSocket from 'ws';

const errors = new Map(Object.entries({
  unauthorized:'模型服務金鑰缺少或錯誤。', disabled:'模型服務帳號已停權。',
  invalid_session:'遠端連線已失效，請重新啟動本地後端。', busy:'遠端服務正在使用或清理中。',
  paused:'遠端服務暫停接受新連線。', not_ready:'遠端模型尚未就緒。',
  upgrade_required:'遠端 WebSocket 握手失敗。', invalid_json:'遠端拒絕 JSON 格式。',
  invalid_prompt:'遠端拒絕此提問格式。', body_too_large:'提問內容超過遠端傳輸上限。',
  expected_json:'遠端要求 JSON 格式。', queue_full:'遠端佇列已滿，請稍後再送出。',
  disconnected:'模型服務未連線，請檢查設定並重新啟動本地後端。',
  connecting:'正在連接模型服務。', loading:'模型正在載入，請稍後再提問。',
  idle_timeout:'等待模型服務資料逾時。', interrupted:'推論串流中斷，回答未完成。',
  no_visible_length:'已達模型生成上限，尚未產生可見回答。',
  upstream:'遠端模型服務回報錯誤。', protocol:'模型服務傳回非預期的通訊格式。'
}));
export class ModelError extends Error {
  constructor(code, status = 502) {
    super(errors.get(code) || errors.get('upstream'));
    this.code = errors.has(code) ? code : 'upstream';
    this.status = status;
  }
}

const stages = new Set(['retrieval','preparation','model_processing','thinking','generating']);
const counts = ['context_tokens','input_tokens','generation_budget','documents','generated_tokens',
  'cache_tokens','evaluated_tokens','prompt_eval_count','usage_prompt_tokens','thinking_chars','visible_chars'];
const measurements = ['queue_ms','task_ms','retrieval_ms','first_native_ms','first_visible_ms','engine_ms',
  'prefill_ms','decode_ms','decode_tokens_per_s'];

// Decode UTF-8 before splitting lines. CRLF may span two chunks.
export async function* readEvents(body, onBytes) {
  const decoder = new TextDecoder('utf-8', {fatal:true});
  let line = '', afterCR = false, event = '', data = [];
  for await (const bytes of body) {
    onBytes();
    for (const ch of decoder.decode(bytes, {stream:true})) {
      if (afterCR && ch === '\n') { afterCR = false; continue; }
      afterCR = ch === '\r';
      if (ch !== '\n' && !afterCR) { line += ch; continue; }
      if (!line) {
        if (data.length) yield {event, data:JSON.parse(data.join('\n'))};
        event = ''; data = [];
      } else {
        const colon = line.indexOf(':');
        const field = colon < 0 ? line : line.slice(0,colon);
        const value = colon < 0 ? '' : line.slice(colon+1).replace(/^ /,'');
        if (field === 'event') event = value;
        if (field === 'data') data.push(value);
      }
      line = '';
    }
  }
  decoder.decode();
}

export class RemoteModelClient {
  #socket;
  #sid;
  #key;
  #url;
  #session = new AbortController();
  #timer;
  #started = false;
  #state = 'DISCONNECTED';
  #model = '';
  #since = performance.now();
  #durations = {};

  constructor({url, key, idleMs = 30000, log = console.log}) {
    this.#url = url;
    this.#key = key;
    this.idleMs = idleMs;
    this.log = log;
  }
  get state() { return this.#state; }
  get status() {
    const durations = {...this.#durations};
    if (['CONNECTING','LOADING'].includes(this.#state))
      durations[this.#state] = performance.now() - this.#since;
    return {state:this.#state, attempted:this.#started, model:this.#model, durations};
  }
  #set(state, detail = '') {
    if (state !== this.#state) {
      const now = performance.now();
      if (['CONNECTING','LOADING'].includes(this.#state)) this.#durations[this.#state] = now-this.#since;
      this.#since = now;
    }
    if (['LOADING','READY'].includes(state)) this.#model = detail;
    this.#state = state;
    this.log(('[Model] '+state+' '+detail).trimEnd());
  }
  #safe(detail) {
    let text = String(detail || '').replace(/[\r\n\x00-\x1f]/g,' ');
    for (const secret of [this.#key,this.#sid,this.#url]) {
      if (secret) text = text.replaceAll(secret,'[已隱藏]');
    }
    return text.replace(/https?:\/\/\S+|(?:\d{1,3}\.){3}\d{1,3}(?::\d+)?/gi,'[位址]').slice(0,180);
  }
  #disconnect(detail, terminate = true) {
    if (this.#session.signal.aborted) return;
    const reason = this.#safe(detail);
    clearTimeout(this.#timer);
    this.#sid = undefined;
    this.#session.abort(new ModelError('disconnected',503));
    this.#set('DISCONNECTED', reason);
    if (terminate) this.#socket?.terminate();
  }
  #terminalStats(raw) {
    if (!raw || typeof raw !== 'object') return undefined;
    const stats = {};
    for (const key of ['model','finish'])
      if (typeof raw[key] === 'string' && raw[key]) stats[key] = this.#safe(raw[key]);
    for (const key of counts)
      if (Number.isSafeInteger(raw[key]) && raw[key]>=0) stats[key]=raw[key];
    for (const key of measurements)
      if (Number.isFinite(raw[key]) && raw[key]>=0) stats[key]=raw[key];
    return stats;
  }
  #deadline(ms, detail) {
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => this.#disconnect(detail), ms);
  }
  connect() {
    if (this.#started) return;
    this.#started = true;
    if (!this.#key || !this.#url) { this.#disconnect('缺少私人連線設定'); return; }
    try {
      const url = new URL('/ws',this.#url);
      if (!['http:','https:'].includes(url.protocol) || url.username || url.password) throw Error();
      url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
      this.#set('CONNECTING');
      const ws = this.#socket = new WebSocket(url, {headers:{Authorization:'Bearer '+this.#key},
        handshakeTimeout:10000, perMessageDeflate:false});
      this.#deadline(10000,'WebSocket 握手逾時');
      ws.on('open', () => this.#deadline(950000,'模型載入逾時'));
      ws.on('message', (bytes, binary) => {
        if (this.#session.signal.aborted) return;
        try {
          if (binary) throw Error();
          const msg = JSON.parse(bytes.toString());
          if (msg.event === 'disconnect') { this.#disconnect(msg.reason || '伺服器中止連線'); return; }
          if (msg.event === 'session' && !this.#sid && typeof msg.session_id === 'string' && msg.session_id.trim()) {
            this.#sid = msg.session_id; return;
          }
          if (msg.event !== 'state' || !this.#sid || !['LOADING','READY'].includes(msg.state)) throw Error();
          if (msg.state === 'READY') this.#deadline(60000,'連線心跳逾時');
          else if (this.state !== 'LOADING') this.#deadline(950000,'模型載入逾時');
          this.#set(msg.state, this.#safe(msg.model));
        } catch { this.#disconnect('WebSocket 訊框格式錯誤'); }
      });
      // ws automatically answers native ping frames, including while loading.
      ws.on('ping', () => { if (this.state === 'READY') this.#deadline(60000,'連線心跳逾時'); });
      ws.on('unexpected-response', async (_req,res) => {
        try {
          let body = '';
          for await (const chunk of res) { body += chunk; if (body.length > 2048) break; }
          let code;
          try { code = JSON.parse(body).error; } catch {}
          this.#disconnect('HTTP '+res.statusCode+' '+(errors.get(code) || 'WebSocket 握手遭拒'));
        } catch { this.#disconnect('WebSocket 握手中斷'); }
      });
      ws.on('error', err => this.#disconnect('WebSocket '+(err.code || '連線失敗')));
      ws.on('close', code => this.#disconnect('WebSocket 關閉 '+code,false));
    } catch { this.#disconnect('連線設定無效'); }
  }
  checkReady() {
    if (this.state !== 'READY' || !this.#sid) throw new ModelError(this.state.toLowerCase(),503);
  }
  close() {
    this.#disconnect('本地後端停止',false);
    const ws = this.#socket;
    if (ws?.readyState === WebSocket.OPEN) {
      ws.close(1000);
      const timeout = setTimeout(() => ws.terminate(),1500);
      ws.once('close', () => clearTimeout(timeout));
    } else if (ws?.readyState === WebSocket.CONNECTING) ws.terminate();
  }

  async *infer(prompt, callerSignal, timing) {
    this.checkReady();
    if (!prompt.trim()) throw new ModelError('invalid_prompt',400);
    const body = JSON.stringify({prompt});
    if (Buffer.byteLength(body,'utf8') > 16384) throw new ModelError('body_too_large',413);
    const request = new AbortController();
    const signal = AbortSignal.any([request.signal,this.#session.signal,callerSignal]);
    let timer;
    const touch = () => {
      clearTimeout(timer);
      timer = setTimeout(() => request.abort(new ModelError('idle_timeout',504)),this.idleMs);
    };
    touch();
    try {
      if (timing) timing.submittedMs = performance.now();
      const response = await fetch(new URL('/api/inference',this.#url), {method:'POST', signal, redirect:'error',
        headers:{Authorization:'Bearer '+this.#key,'X-Session-ID':this.#sid,'Content-Type':'application/json',
          'X-Inference-Telemetry':'1'},body});
      touch();
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        const failure = new ModelError(data?.error,response.status);
        if (['invalid_session','unauthorized','disabled'].includes(failure.code)) this.#disconnect(failure.message);
        throw failure;
      }
      if (response.status !== 200 || !/^text\/event-stream(?:\s*;|$)/i.test(response.headers.get('content-type') || '')) throw new ModelError('protocol');
      let task;
      for await (const {event,data} of readEvents(response.body,touch)) {
        if (!['queued','start','stage','delta','done','error'].includes(event)) continue;
        if (!data?.task_id || (task && data.task_id !== task)) throw new ModelError('protocol');
        task = data.task_id;
        if (event === 'error') {
          if (timing) timing.remoteError = this.#safe(data.reason);
          this.log('[Model] 推論失敗 '+this.#safe(data.reason));
          const failure=new ModelError(data.reason === 'No visible output (length)' ? 'no_visible_length' : data.reason);
          if (failure.code==='upstream' && typeof data.reason==='string' && data.reason.trim())
            failure.message=this.#safe(data.reason);
          failure.stats=this.#terminalStats(data.stats);
          throw failure;
        }
        if (event === 'stage') {
          if (stages.has(data.stage)) yield {event,stage:data.stage};
          continue;
        }
        if (event === 'delta' && typeof data.text !== 'string') throw new ModelError('protocol');
        if (timing && event === 'delta' && data.text.trim() && timing.firstDeltaMs == null) {
          timing.firstDeltaMs = performance.now();
        }
        if (event === 'done') {
          if (!['stop','length'].includes(data.finish)) throw new ModelError('protocol');
          yield {event,finish:data.finish,stats:this.#terminalStats(data.stats)}; return;
        }
        if (event === 'delta') yield {event,text:data.text};
        else if (event === 'queued' && Number.isSafeInteger(data.position) && data.position >= 1)
          yield {event,position:data.position};
        else yield {event};
      }
      throw new ModelError('interrupted');
    } catch (error) {
      if (error instanceof ModelError) throw error;
      if (signal.aborted) throw signal.reason;
      throw new ModelError(error instanceof SyntaxError ? 'protocol' : 'interrupted');
    } finally { clearTimeout(timer); request.abort(); }
  }
}
