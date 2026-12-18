// 赛事雷达 · 搜索适配器（provider 接口）
// 默认：Tavily。留：Serper / Brave / Exa / SearXNG（未实现时给出清晰报错）。
// 每个 provider 输出统一结构： [{ title, url, content, score }]

async function jsonFetch(url, opts, timeoutMs = 30000) {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const r = await fetch(url, { ...opts, signal: ac.signal });
    const text = await r.text();
    let j; try { j = JSON.parse(text); } catch { j = { raw: text.slice(0, 500) }; }
    if (!r.ok) {
      const msg = j?.detail?.error || j?.error || j?.message || (typeof j?.detail === 'string' ? j.detail : '') || text.slice(0, 200);
      throw new Error('HTTP ' + r.status + ' · ' + msg);
    }
    return j;
  } catch (e) {
    if (e.name === 'AbortError') throw new Error('请求超时（' + timeoutMs + 'ms）');
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

// ─────────── Tavily ───────────
async function tavily(search, { apiKey, signal }) {
  if (!apiKey) throw new Error('缺少 Tavily API Key');
  const url = process.env.RR_TAVILY_URL || 'https://api.tavily.com/search';
  const j = await jsonFetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + apiKey },
    body: JSON.stringify({
      api_key: apiKey,
      query: search,
      max_results: 6,
      search_depth: 'basic',
      include_answer: false
    })
  });
  return (j.results || []).map(r => ({ title: r.title || '', url: r.url || '', content: r.content || '', score: r.score || 0 }));
}

// ─────────── Serper (Google) ───────────
async function serper(search, { apiKey }) {
  if (!apiKey) throw new Error('缺少 Serper API Key');
  const j = await jsonFetch('https://google.serper.dev/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-API-KEY': apiKey },
    body: JSON.stringify({ q: search, num: 8 })
  });
  return (j.organic || []).map(r => ({ title: r.title || '', url: r.link || '', content: r.snippet || '', score: 0 }));
}

// ─────────── Brave ───────────
async function brave(search, { apiKey }) {
  if (!apiKey) throw new Error('缺少 Brave API Key');
  const u = 'https://api.search.brave.com/res/v1/web/search?q=' + encodeURIComponent(search) + '&count=8';
  const j = await jsonFetch(u, { headers: { Accept: 'application/json', 'X-Subscription-Token': apiKey } });
  return (j.web?.results || []).map(r => ({ title: r.title || '', url: r.url || '', content: r.description || '', score: 0 }));
}

// ─────────── Exa ───────────
async function exa(search, { apiKey }) {
  if (!apiKey) throw new Error('缺少 Exa API Key');
  const j = await jsonFetch('https://api.exa.ai/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-api-key': apiKey },
    body: JSON.stringify({ query: search, numResults: 8, contents: { text: { maxCharacters: 400 } } })
  });
  return (j.results || []).map(r => ({ title: r.title || '', url: r.url || '', content: r.text || '', score: 0 }));
}

const PROVIDERS = { tavily, serper, brave, exa };

export const PROVIDER_LIST = [
  { id: 'tavily', name: 'Tavily', builtin: true },
  { id: 'serper', name: 'Serper (Google)', builtin: true },
  { id: 'brave', name: 'Brave Search', builtin: true },
  { id: 'exa', name: 'Exa', builtin: true }
];

/** 统一入口 */
export async function webSearch(search, cfg) {
  const prov = (cfg?.search?.provider || 'tavily').toLowerCase();
  const fn = PROVIDERS[prov];
  if (!fn) throw new Error('不支持的搜索服务: ' + prov);
  return fn(search, { apiKey: cfg?.search?.apiKey || '' });
}

export { jsonFetch };
