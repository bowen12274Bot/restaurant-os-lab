// Headers for the common report tables. Other homogeneous rows keep their own keys.
const columnLabels = new Map([
  ['id,size,registration,waited_minutes', ['組別','人數','登記時間','已等分鐘']],
  ['id,capacity,status,people', ['桌號','容量（席）','目前狀態','目前人數']],
  ['name,capacity,available,seats_after_seating_party', ['桌號','容量（席）','目前可用','本組入座後餘席']],
  ['id,name,status,total_minutes,remaining_minutes,waiting_minutes',
    ['單號','餐點','目前狀態','預估分鐘','剩餘分鐘','等待分鐘']]
]);

function compactRows(records) {
  if (!Array.isArray(records) || records.length < 2 ||
      !records.every(row => row !== null && typeof row === 'object' && !Array.isArray(row))) return records;
  const keys = Object.keys(records[0]);
  // Optional fields (e.g. reserved) must not turn an absent value into null.
  if (!records.every(row => Object.keys(row).length === keys.length && keys.every(k => Object.hasOwn(row,k)))) return records;
  const labels = keys.some(k => k.includes(',')) ? keys : columnLabels.get(keys.join(',')) ?? keys;
  const table = {columns:labels, rows:records.map(row => keys.map(k => row[k]))};
  return Buffer.byteLength(JSON.stringify(table)) < Buffer.byteLength(JSON.stringify(records)) ? table : records;
}

export function modelContext(context) {
  if (!context.facts) return context;
  const facts = Object.fromEntries(Object.entries(context.facts).map(([k,v]) => [k,compactRows(v)]));
  return {...context,facts};
}

// A domain named as the subject provides stronger evidence than an algorithm name.
const subjects = new Map([
  ['restaurant', /餐廳候位|候位|選桌|桌位分配/],
  ['buffet', /自助餐|補菜|餐夾/],
  ['fastfood', /速食備餐|速食店|速食餐廳|魚排批次/],
  ['factory', /叉燒工廠|叉燒加工/],
  ['warehouse', /物流儲位|倉庫|冷凍倉儲|批次出庫/],
  ['irrigation', /農田|灌溉|輪灌|灌區/]
]);

export function relevantHistory(world, question, history) {
  if (!history.length || /剛才|剛剛|上一|前面|延續|上述|這[個種樣裡]|同樣|一樣|是否也|也[會是能]|如果|假如|比較|對照|相比|差異|不同|相同|異同|兩者|類似|換成/.test(question)) return history;
  if (!/如何|怎麼|為什麼|依什麼|是什麼|什麼是|介紹|解釋|使用|採用|換個問題/.test(question)) return history;
  const subject = question.trim().replace(/^(?:(?:請問|想問|換個問題|另外|關於|介紹|解釋|什麼是|在)[，、：:\s]*)+/u,'');
  const domains = [...subjects].filter(([,pattern]) => pattern.test(question));
  if (domains.length !== 1) return history;
  const [[target,pattern]] = domains;
  if (target === world || subject.search(pattern) !== 0) return history;

  // Keep earlier discussion of this domain, including the question for a matching answer.
  const match = history.findIndex(entry => pattern.test(entry.content));
  if (match < 0) return [];
  const start = history[match].role === 'assistant' && history[match-1]?.role === 'user' ? match-1 : match;
  return history.slice(start);
}
