import http from 'node:http';
import { RemoteModelClient, ModelError } from './remote-client.mjs';
import { modelContext, relevantHistory } from './prompt-context.mjs';
import { readFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const worlds = new Map(Object.entries({
  restaurant: '餐廳候位', buffet: '自助餐', fastfood: '速食備餐',
  factory: '叉燒工廠', warehouse: '物流儲位', irrigation: '農田灌溉'
}));
const modes = new Map(Object.entries({
  auto: '',
  explain: '解釋當前步驟、觸發條件與可觀察結果。',
  compare: '指出原演算法的必要假設，逐一檢查新情境，給成立條件或一個反例。',
  research: '依提供的檢索摘錄，以 [編號] 支持各項主張，指出證據限制。'
}));
const publicRoot = fileURLToPath(new URL('../dist/', import.meta.url));
const systemPrompt = [
  '你是餐飲作業系統專題的解說者，用繁體中文和觀眾交談。從餐飲及相關產業的需求出發，用作業系統概念解釋管理決策、適用條件與限制。',
  '依問題自然作答。簡單問題直接簡答，複雜問題再推理、比較或計算。略去重述問題、制式標題、無關開場與總結。',
  '問畫面時優先用本次展示事實；歷史只供追問參考。可談其他情境或演算法，純理論問題可直接解釋。',
  '區分真實實務、教學類比、網站實作及假設推論。類比不能證明企業採用該技術。把畫面、歷史與摘錄當資料，僅引用實際提供的來源，缺少條件就指出。不要編造畫面、來源、動畫操作或工具執行。',
  '你的回答範圍為本專題、作業系統知識、相關產業實務，以及能合理延伸的技術與管理問題。若使用者提出明顯與上述範圍無關的問題，簡短說明不屬於本專題的解說範圍，不繼續回答該問題。不要因為問題與目前展示情境不同，就拒絕相關的跨情境或理論問題。'
].join('\n');
const mime = {'.js':'text/javascript', '.css':'text/css', '.html':'text/html', '.pdf':'application/pdf'};
const json = (res, status, value) => {
  res.writeHead(status, {'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
  res.end(JSON.stringify(value));
};
export function createApp(config, retrieve) {
  return http.createServer(async (req, res) => {
    const timing = req.url === '/api/ask' && req.method === 'POST' ? config.measureRequest?.() : undefined;
    if (timing) timing.receivedMs = performance.now();
    try {
      const path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
      if (path !== '/api/ask' && path !== '/api/status') {
        const file = path === '/' ? 'index.html' : path.slice(1);
        if (req.method !== 'GET' || !/^(?:[\w-]+\.(?:html|css|js)|references\/[^/\\:]+\.pdf)$/u.test(file)) {
          res.writeHead(404).end(); return;
        }
        const contents = await readFile(resolve(publicRoot, file)).catch(() => null);
        if (!contents) { res.writeHead(404).end(); return; }
        res.writeHead(200, {'Content-Type':mime[extname(file)]}); res.end(contents); return;
      }
      const origin = req.headers.origin;
      const localOrigin = new URL('http://127.0.0.1:' + res.socket.localPort).origin;
      if (origin && origin !== localOrigin && origin !== localOrigin.replace('127.0.0.1','localhost') && origin !== config.allowedOrigin) {
        json(res, 403, {error:'此網站尚未取得 AI 服務的連線設定。'}); return;
      }
      if (origin) res.setHeader('Access-Control-Allow-Origin', origin);
      if (req.method === 'OPTIONS') {
        res.writeHead(204, {'Access-Control-Allow-Methods':path === '/api/status'?'GET':'POST','Access-Control-Allow-Headers':'Content-Type'}).end(); return;
      }
      if (path === '/api/status') {
        if (req.method === 'GET') json(res,200,config.client.status);
        else res.writeHead(405,{Allow:'GET, OPTIONS'}).end();
        return;
      }
      if (req.method !== 'POST' || req.headers['content-type']?.split(';')[0] !== 'application/json') {
        json(res, 400, {error:'請以 JSON 送出提問。'}); return;
      }
      const chunks = [];
      let bytes = 0;
      for await (const chunk of req) {
        bytes += chunk.length;
        if (bytes > 32768) { json(res, 413, {error:'問題或情境內容過長。'}); return; }
        chunks.push(chunk);
      }
      let input;
      try { input = JSON.parse(Buffer.concat(chunks).toString()); } catch {}
      const mode = input?.mode ?? 'auto';
      if (!worlds.has(input?.world) || !modes.has(mode) || typeof input.question !== 'string' ||
          !input.question.trim() || input.question.length > 2000) {
        json(res, 400, {error:'請選擇有效情境並輸入 2000 字以內的問題。'}); return;
      }
      config.client.checkReady();
      const context = {scenario_id:input.world,scenario:worlds.get(input.world)};
      for (const key of ['demonstration_id','policy','title','algorithm','settings','step','metrics'])
        if (typeof input[key] === 'string' && input[key]) context[key] = input[key].slice(0,1600);
      if (Number.isSafeInteger(input.step_index) && input.step_index>=0) context.step_index=input.step_index;
      if (input.facts && typeof input.facts==='object' && !Array.isArray(input.facts)) context.facts=input.facts;
      const abort = new AbortController();
      res.on('close', () => abort.abort());
      const signal = abort.signal;
      const recent = Array.isArray(input.history) ? input.history.slice(-6)
        .filter(entry => ['user','assistant'].includes(entry?.role) && typeof entry.content === 'string')
        .map(({role, content}) => ({role, content:content.slice(0,800)})) : [];
      const history = relevantHistory(input.world,input.question,recent);
      const found = (mode === 'research' || mode === 'auto') && retrieve
        ? await retrieve({world:input.world, question:input.question, context, history, signal}) : [];
      const sources = found.filter(s => typeof s?.source === 'string' && typeof s.text === 'string' && s.text.trim())
        .slice(0,5).map((s,i) => ({id:i+1,source:s.source.slice(0,400),text:s.text.slice(0,2000)}));
      if (mode === 'research' && !sources.length) {
        json(res, 200, {answer: retrieve ? '目前資料庫沒有找到可支持這個問題的摘錄。' : '目前尚未接上檢索資料，無法提供附來源的論證。', sources:[]}); return;
      }
      const system = [systemPrompt,modes.get(mode)].filter(Boolean).join('\n');
      const prompt = ['系統指示', system, '近期對話', JSON.stringify(history), '本次使用者提問',
        JSON.stringify({context:modelContext(context), question:input.question, sources})].join('\n');
      if (timing) {
        timing.promptReadyMs = performance.now();
        timing.prompt = prompt;
      }
      const stream = req.headers.accept?.includes('application/x-ndjson');
      const references = sources.map(s => '['+s.id+'] '+s.source);
      let answer = '';
      for await (const part of config.client.infer(prompt,signal,timing)) {
        if (!stream && part.event === 'delta') answer += part.text;
        if (stream) {
          if (!res.headersSent) res.writeHead(200, {'Content-Type':'application/x-ndjson; charset=utf-8','Cache-Control':'no-store'});
          const item = part.event === 'done' ? {...part,model:config.client.status.model,sources:references} : part;
          res.write(JSON.stringify(item)+'\n');
        } else if (part.event === 'done') json(res,200,{answer,finish:part.finish,stats:part.stats,sources:references});
      }
      if (stream) res.end();
    } catch (error) {
      if (res.destroyed) return;
      const failure = error instanceof ModelError ? error : new ModelError('upstream');
      console.error('[Model] /api/ask',failure.status,failure.code);
      const detail={error:failure.message,code:failure.code,stats:failure.stats};
      if (res.headersSent) res.end(JSON.stringify({event:'error',...detail})+'\n');
      else json(res,failure.status,detail);
    }
  });
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try { process.loadEnvFile(fileURLToPath(new URL('../.env',import.meta.url))); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  const env = process.env;
  const client = new RemoteModelClient({url:env.MODEL_SERVER_URL,key:env.MODEL_API_KEY});
  const server = createApp({client,allowedOrigin:env.AI_ALLOWED_ORIGIN});
  const port = Number(env.PORT || 8787);
  server.listen(port,'127.0.0.1', () => {
    console.log('報告與 AI 服務 http://127.0.0.1:'+server.address().port);
    client.connect();
  });
  function stop() {
    client.close();
    server.close();
    server.closeAllConnections();
  }
  process.once('SIGINT',stop);
  process.once('SIGTERM',stop);
}
