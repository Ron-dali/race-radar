// 端到端测试（mock DeepSeek 原生联网）：验证 discover / trackProgress
//   - 走 engine.mjs → adapters/deepseek-web.mjs → fetch → 本地 mock
//   - mock 返回 DeepSeek Chat Completions + deepseek_web_search 的响应形状：
//       message.content        = 模型给的 JSON 文本
//       message.annotations    = url_citation
//       message.server_tool_calls[].calls[].sources = 搜到的来源
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(__dirname, '..', 'data-e2e');
fs.rmSync(dataDir, { recursive: true, force: true });
process.env.RR_DATA_DIR = dataDir;

const DISCOVER_ITEMS = { items: [
  { name: '示例 · 2027 AI 智能体大赏', url: 'https://example.org/agent-award-2027', host: '示例联盟', regStart: '2027-01-15', regEnd: '2027-03-20', eventStart: '2027-04-01', eventEnd: '2027-05-30', nextStage: '4/1 线上初赛', location: '线上', mode: 'online', contact: '张老师 12345678', prize: '8 万元', note: 'AI 智能体方向', tags: ['AI'], confidence: 'medium' },
  { name: '无来源的东西', url: '', host: '无', regStart: '2027-01-01', regEnd: '' }
] };
const DISCOVER_TEXT = '```json\n' + JSON.stringify(DISCOVER_ITEMS) + '\n```';
const TRACK_TEXT = JSON.stringify({ status: 'shortlist', evidence: '示例项目：一个人也能干活 入围了 决赛名单', url: 'https://example.org/agent-award-2027/list', nextStage: '12/26 全国总决赛' });

let gotReq = null;
let mockPort = 0;
const mock = http.createServer((req, res) => {
  let body = '';
  req.on('data', c => body += c);
  req.on('end', () => {
    let j = {}; try { j = JSON.parse(body || '{}'); } catch {}
    res.setHeader('Content-Type', 'application/json');
    if (req.url.endsWith('/chat/completions')) {
      gotReq = j;
      const hasSearchTool = Array.isArray(j.tools) && j.tools.some(t => t.type === 'deepseek_web_search');
      const sys = j.messages?.[0]?.content || '';
      let content = '{"items":[]}';
      if (sys.includes('帮用户找')) content = DISCOVER_TEXT;
      else if (sys.includes('进度识别器')) content = TRACK_TEXT;

      const msg = {
        role: 'assistant', content,
        annotations: [{ type: 'url_citation', url_citation: { url: 'https://example.org/agent-award-2027', title: '示例 · 2027 AI 智能体大赏' } }],
        server_tool_calls: hasSearchTool ? [{ index: 0, calls: [{ index: 0, type: 'deepseek_web_search', kind: 'search', status: 'completed',
          sources: [{ url: 'https://example.org/agent-award-2027', title: '示例 · 2027 AI 智能体大赏', snippet: '报名 2027-01-15 至 2027-03-20' }] }] }] : undefined
      };
      res.end(JSON.stringify({ id: 'mock', model: j.model, choices: [{ index: 0, message: msg, finish_reason: 'stop' }],
        usage: { input_tokens: 100, output_tokens: 50, server_tool_use: { web_search_requests: 1 } } }));
      return;
    }
    res.statusCode = 404; res.end('{}');
  });
});
await new Promise(r => mock.listen(0, '127.0.0.1', r));
mockPort = mock.address().port;

const store = await import('../src/store.mjs');
const engine = await import('../src/engine.mjs');
const dw = await import('../src/adapters/deepseek-web.mjs');

let pass = 0, fail = 0;
const ok = (n, c, e = '') => { if (c) { pass++; console.log('  ✅', n); } else { fail++; console.log('  ❌', n, e); } };

try {
  store.saveConfig({
    onboarded: true, locale: 'zh',
    tracks: [{ id: 't1', name: 'AI 智能体', keywords: ['AI 智能体 大赛'] }],
    llm: { baseUrl: `http://127.0.0.1:${mockPort}/v1`, apiKey: 'sk-mock', model: 'deepseek-chat' }
  });

  // ── 先塞几条「示例」数据（source:'seed'）→ 第一次真搜到东西后应被自动清掉 ──
  store.saveRaces([
    { id: 'seed_01', source: 'seed', name: '示例 · 全国 AI 智能体应用大赛（2027 届）', trackId: 't1', url: 'https://example.com/agent-contest' },
    { id: 'seed_02', source: 'seed', name: '示例 · 全国人工智能创新应用大赛（第四届）', trackId: 't1', url: 'https://example.com/ai-innovation' }
  ]);
  ok('seeded 2 sample races before first scan', store.getRaces().length === 2);

  const r1 = await engine.discover({});
  console.log('discover:', JSON.stringify(r1).slice(0, 300));
  ok('discover found 1 valid race (无 url 的丢弃)', r1.found === 1, JSON.stringify(r1));
  ok('first real scan auto-removed sample data (seedsRemoved=2)', r1.seedsRemoved === 2, JSON.stringify(r1).slice(0, 300));
  ok('no seed_* left after first scan', !store.getRaces().some(x => x.source === 'seed' || /^seed_/.test(x.id || '')), JSON.stringify(store.getRaces().map(x => x.id)));
  ok('discover used deepseek_web_search tool', !!gotReq && gotReq.tools?.[0]?.type === 'deepseek_web_search', JSON.stringify(gotReq?.tools));
  ok('discover used deepseek-flash model', gotReq?.model === 'deepseek-flash', gotReq?.model);

  // ── 新：日期用本机实时时钟（不是写死年份）、条数不限 ──
  const sysNow = gotReq?.messages?.[0]?.content || '';
  const clock = await import('../src/clock.mjs');
  ok('prompt injected live local date (not hard-coded year)', sysNow.includes(clock.nowText().slice(0, 10)), sysNow.slice(0, 200));
  ok('prompt says "以它为准" / system time', sysNow.includes('系统时间') && sysNow.includes('以它为准'));
  ok('prompt has no "最多 5 条" cap', !sysNow.includes('最多 5 条') && sysNow.includes('不限条数'), sysNow.slice(0, 400));
  ok('discover result includes now + expired[]', typeof r1.now === 'string' && Array.isArray(r1.expired), JSON.stringify(r1).slice(0, 200));

  const races = store.getRaces();
  ok('race written to store', races.length === 1);
  const c = races[0];
  ok('race fields parsed', c.regStart === '2027-01-15' && c.regEnd === '2027-03-20', JSON.stringify(c).slice(0, 200));
  ok('race confirmed=false', c.confirmed === false);
  ok('no-url item dropped', !races.some(x => x.name === '无来源的东西'));
  ok('addedAt uses local date', c.addedAt === clock.todayStr(), c.addedAt);

  const r1b = await engine.discover({});
  ok('second discover no duplicate', r1b.found === 0 && store.getRaces().length === 1);

  store.patchRace(c.id, { registered: true, myProject: '示例项目：一个人也能干活' });
  const r2 = await engine.trackProgress({});
  ok('track ran 1', r2.tracked === 1, JSON.stringify(r2).slice(0, 200));
  const after = store.getRaces()[0];
  ok('myStatus = shortlist', after.myStatus === 'shortlist', after.myStatus);
  ok('myStatusAt set', !!after.myStatusAt);
  ok('evidence url saved', (after.myStatusEvidence || '').includes('/list'), after.myStatusEvidence);

  // collectSources 单元验证（annotations + server_tool_calls 汇总去重）
  const srcs = dw.collectSources({ annotations: [{ type: 'url_citation', url_citation: { url: 'https://a.com/x', title: 'A' } }], server_tool_calls: [{ calls: [{ sources: [{ url: 'https://a.com/x', title: 'A2' }, { url: 'https://b.com/y', title: 'B' }] }] }] });
  ok('collectSources dedupes', srcs.length === 2 && srcs[1].url === 'https://b.com/y', JSON.stringify(srcs));

  // ── 新：本机时钟兜底（过期由代码丢弃，不只靠模型听话）──
  const { isStillOpen } = clock;
  ok('isStillOpen: past regEnd → false', isStillOpen({ regEnd: '2020-01-01' }) === false);
  ok('isStillOpen: future regEnd → true', isStillOpen({ regEnd: '2099-01-01' }) === true);
  ok('isStillOpen: empty regEnd → true (unknown kept)', isStillOpen({}) === true);
  ok('isStillOpen: past eventEnd → false', isStillOpen({ eventEnd: '2020-01-01' }) === false);

  console.log(`\n结果: ${pass} 通过, ${fail} 失败`);
} catch (e) { console.error('异常', e); fail++; }
finally {
  try { fs.rmSync(dataDir, { recursive: true, force: true }); } catch {}
  mock.closeAllConnections?.();
  // 不调 process.exit：让事件循环自然退出（避免 Node 24 / Windows 的 libuv 断言）
  mock.close(() => { process.exitCode = fail ? 1 : 0; });
  setTimeout(() => { process.exitCode = fail ? 1 : 0; }, 1500).unref?.();
}
