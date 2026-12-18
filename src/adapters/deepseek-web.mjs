// 赛事雷达 · DeepSeek 原生联网搜索（服务端工具 deepseek_web_search）
// 官方：https://api-docs.deepseek.com/zh-cn/guides/web_tools/
//   · Chat Completions：tools: [{type:'deepseek_web_search'}]，模型用 deepseek-flash
//   · 自 2026-11-18 12:00 起，模型调用时触发的服务端搜索/抓取 不再单独收费（只算 token）
//   · 返回：message.content（答案）+ message.annotations（url_citation）
//           + message.server_tool_calls[].calls[].sources（搜索到的网页）
//   · 不能同时声明别的 tools；response_format 只能是 text（不能 json_object）→ 从文本里抠 JSON
//   · 非流式请求

const DEFAULT_MODEL = 'deepseek-flash';

function joinUrl(base, suffix) { return (base || '').replace(/\/+$/, '') + suffix; }

async function postJSON(url, body, headers, timeoutMs = 120000) {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const r = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body), signal: ac.signal });
    const text = await r.text();
    let j = null; try { j = JSON.parse(text); } catch { /* */ }
    if (!r.ok) {
      const msg = j?.error?.message || j?.message || text.slice(0, 300);
      throw new Error('DeepSeek HTTP ' + r.status + ' · ' + msg);
    }
    if (!j) throw new Error('DeepSeek 返回不是 JSON: ' + text.slice(0, 200));
    return j;
  } catch (e) {
    if (e.name === 'AbortError') throw new Error('DeepSeek 请求超时（' + timeoutMs + 'ms）');
    throw e;
  } finally { clearTimeout(timer); }
}

/** 把响应里各个地方的引用/来源汇总成 [{url,title,snippet}] */
export function collectSources(msg) {
  const out = []; const seen = new Set();
  const add = (u, t, extra = {}) => {
    if (!u || !/^https?:\/\//i.test(u)) return;
    const k = u.split('#')[0];
    if (seen.has(k)) return; seen.add(k);
    out.push({ url: u, title: t || '', ...extra });
  };
  for (const a of (msg?.annotations || [])) {
    if (a && a.type === 'url_citation' && a.url_citation) add(a.url_citation.url, a.url_citation.title);
  }
  for (const sc of (msg?.server_tool_calls || [])) {
    for (const c of (sc.calls || [])) {
      for (const s of (c.sources || [])) add(s.url, s.title, { snippet: s.snippet || '', site_name: s.site_name || '' });
    }
  }
  return out;
}

/**
 * 让 DeepSeek 自己联网搜索，然后按我们的要求回 JSON 文本。
 * @returns {{ content:string, sources:Array<{url,title}>, usage:object, model:string }}
 */
export async function searchChat(messages, cfg, { maxTokens = 3000, model } = {}) {
  const llm = cfg?.llm || {};
  if (!llm.apiKey) throw new Error('缺少 DeepSeek API Key（⚙ 设置里填）');
  const base = llm.baseUrl || 'https://api.deepseek.com/v1';
  const useModel = model || llm.searchModel || DEFAULT_MODEL;

  const body = {
    model: useModel,
    messages,
    max_tokens: maxTokens,
    stream: false,
    tools: [{ type: 'deepseek_web_search' }]
  };

  const j = await postJSON(joinUrl(base, '/chat/completions'), body,
    { 'Content-Type': 'application/json', Authorization: 'Bearer ' + llm.apiKey });

  const msg = j?.choices?.[0]?.message;
  if (!msg) throw new Error('DeepSeek 返回缺 choices: ' + JSON.stringify(j).slice(0, 200));
  return {
    content: typeof msg.content === 'string' ? msg.content : '',
    sources: collectSources(msg),
    usage: j.usage || {},
    model: j.model || useModel
  };
}

export { DEFAULT_MODEL };
