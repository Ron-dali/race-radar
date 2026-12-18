// 赛事雷达 · 模型适配器（OpenAI 兼容：DeepSeek / OpenAI / 通义 / Ollama 均可）
// 统一入口：chatJSON(messages, cfg) → 已解析的 JSON 对象

async function postJSON(url, body, headers, timeoutMs = 90000) {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const r = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body), signal: ac.signal });
    const text = await r.text();
    let j; try { j = JSON.parse(text); } catch { j = null; }
    if (!r.ok) {
      const msg = j?.error?.message || j?.message || text.slice(0, 300);
      throw new Error('LLM HTTP ' + r.status + ' · ' + msg);
    }
    return j || JSON.parse(text);
  } catch (e) {
    if (e.name === 'AbortError') throw new Error('LLM 请求超时（' + timeoutMs + 'ms）');
    throw e;
  } finally { clearTimeout(timer); }
}

function joinUrl(base, suffix) {
  return (base || '').replace(/\/+$/, '') + suffix;
}

/** 通用 chat 调用，返回 assistant 文本 */
export async function chat(messages, cfg, { temperature = 0.1, maxTokens = 1800 } = {}) {
  const llm = cfg?.llm || {};
  if (!llm.apiKey) throw new Error('缺少模型 API Key');
  const base = llm.baseUrl || 'https://api.deepseek.com/v1';
  const j = await postJSON(joinUrl(base, '/chat/completions'), {
    model: llm.model || 'deepseek-chat',
    messages,
    temperature,
    max_tokens: maxTokens,
    stream: false
  }, { 'Content-Type': 'application/json', Authorization: 'Bearer ' + llm.apiKey });
  const c = j?.choices?.[0]?.message?.content;
  if (typeof c !== 'string') throw new Error('LLM 返回格式异常: ' + JSON.stringify(j).slice(0, 200));
  return c;
}

/** 从文本里抠出 JSON（模型有时会包 ```json 或加前后废话） */
export function extractJson(text) {
  if (!text) throw new Error('空响应');
  let s = String(text).trim();
  // 去 code fence
  const fence = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) s = fence[1].trim();
  // 找第一个 { 或 [
  const i = Math.min(...[s.indexOf('{'), s.indexOf('[')].filter(x => x >= 0));
  if (i === undefined || Number.isNaN(i)) throw new Error('响应里没有 JSON: ' + s.slice(0, 120));
  s = s.slice(i);
  // 平衡截取
  let depth = 0, inStr = false, esc = false, end = -1;
  for (let k = 0; k < s.length; k++) {
    const ch = s[k];
    if (inStr) { if (esc) esc = false; else if (ch === '\\') esc = true; else if (ch === '"') inStr = false; continue; }
    if (ch === '"') { inStr = true; continue; }
    if (ch === '{' || ch === '[') depth++;
    else if (ch === '}' || ch === ']') { depth--; if (depth === 0) { end = k; break; } }
  }
  if (end < 0) {
    // JSON 不完整（常见：模型思考把 max_tokens 用光，输出被截断）→ 尽量抢救：把已完整的 {...} 片断抠出来
    const salvaged = salvageItems(s);
    if (salvaged.length) return { items: salvaged, __truncated: true };
    throw new Error('JSON 不完整');
  }
  return JSON.parse(s.slice(0, end + 1));
}

/** 从被截断的 JSON 文本里抢救：找出所有「顶层数组里的完整对象」 */
function salvageItems(s) {
  const out = [];
  // 找 "items" 后的 [ ，然后从那里逐个平衡抓 {...}
  const m = s.match(/"items"\s*:\s*\[/);
  let p = m ? m.index + m[0].length : s.indexOf('[') + 1;
  if (p < 0) p = 0;
  while (p < s.length) {
    while (p < s.length && !'{'.includes(s[p]) && s[p] !== ']') p++;
    if (p >= s.length || s[p] === ']') break;
    // 平衡抓对象
    let depth = 0, inStr = false, esc = false, end = -1;
    for (let k = p; k < s.length; k++) {
      const ch = s[k];
      if (inStr) { if (esc) esc = false; else if (ch === '\\') esc = true; else if (ch === '"') inStr = false; continue; }
      if (ch === '"') { inStr = true; continue; }
      if (ch === '{') depth++;
      else if (ch === '}') { depth--; if (depth === 0) { end = k; break; } }
    }
    if (end < 0) break; // 最后一个不完整 → 放弃它
    try { out.push(JSON.parse(s.slice(p, end + 1))); } catch { /* skip */ }
    p = end + 1;
  }
  return out;
}

export async function chatJSON(messages, cfg, opts) {
  return extractJson(await chat(messages, cfg, opts));
}
