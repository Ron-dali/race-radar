// 端到端测试：用本地 mock 服务器模拟 Tavily + LLM，验证 discover / trackProgress
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(__dirname, '..', 'data-e2e');
fs.rmSync(dataDir, { recursive: true, force: true });
process.env.RR_DATA_DIR = dataDir;

// ── mock 应答内容 ──
const DISCOVER_ITEMS = {
  items: [
    { name: '示例 · 2027 AI 智能体大赏', url: 'https://example.org/agent-award-2027', host: '示例联盟', regStart: '2027-01-15', regEnd: '2027-03-20', eventStart: '2027-04-01', eventEnd: '2027-05-30', nextStage: '4/1 线上初赛', location: '线上', mode: 'online', contact: '张老师 12345678', prize: '8 万元', note: 'AI 智能体方向', tags: ['AI'], confidence: 'medium' },
    { name: '无来源的东西', url: '', host: '无', regStart: '2027-01-01', regEnd: '' }
  ]
};
const DISCOVER_CONTENT = '```json\n' + JSON.stringify(DISCOVER_ITEMS) + '\n```';
const TRACK_RESULT = JSON.stringify({ status: 'shortlist', evidence: '示例项目：一个人也能干活 入围了 决赛名单', url: 'https://example.org/agent-award-2027/list', nextStage: '12/26 全国总决赛' });

let mockPort = 0;
const mock = http.createServer((req, res) => {
  let body = '';
  req.on('data', c => body += c);
  req.on('end', () => {
    let j = {};
    try { j = JSON.parse(body || '{}'); } catch {}
    res.setHeader('Content-Type', 'application/json');
    if (req.url === '/tavily') {
      res.end(JSON.stringify({
        results: [
          { title: '示例 · 2027 AI 智能体大赏（报名中）', url: 'https://example.org/agent-award-2027', content: '报名时间 2027-01-15 至 2027-03-20，线上初赛 4 月。主办：示例联盟。一等奖 8 万元。' },
          { title: '2027 全国大学生 AI 应用创新赛', url: 'https://example.org/student-ai-2027', content: '2027 年 2 月 1 日至 4 月 10 日报名；面向大学生；决赛 6 月。' }
        ]
      }));
      return;
    }
    if (req.url.endsWith('/chat/completions')) {
      const sys = j.messages?.[0]?.content || '';
      let content = '[]';
      if (sys.includes('赛事信息抽取器')) content = DISCOVER_CONTENT;
      else if (sys.includes('赛事进度识别器')) content = TRACK_RESULT;
      res.end(JSON.stringify({ choices: [{ message: { content } }] }));
      return;
    }
    res.statusCode = 404; res.end('{}');
  });
});
await new Promise(r => mock.listen(0, '127.0.0.1', r));
mockPort = mock.address().port;

process.env.RR_TAVILY_URL = `http://127.0.0.1:${mockPort}/tavily`;

const store = await import('../src/store.mjs');
const engine = await import('../src/engine.mjs');

let pass = 0, fail = 0;
const ok = (n, c, e = '') => { if (c) { pass++; console.log('  ✅', n); } else { fail++; console.log('  ❌', n, e); } };

try {
  store.saveConfig({
    onboarded: true, locale: 'zh',
    tracks: [{ id: 't1', name: 'AI 智能体', keywords: ['AI 智能体 大赛'] }],
    search: { provider: 'tavily', apiKey: 'tvly-mock' },
    llm: { baseUrl: `http://127.0.0.1:${mockPort}/v1`, apiKey: 'sk-mock', model: 'deepseek-chat' }
  });

  const r1 = await engine.discover({});
  console.log('discover:', JSON.stringify(r1).slice(0, 300));
  ok('discover found 1 valid race (无 url 的丢弃)', r1.found === 1, JSON.stringify(r1));
  const races = store.getRaces();
  ok('race written to store', races.length === 1);
  const c = races[0];
  ok('race fields parsed (regStart/regEnd)', c.regStart === '2027-01-15' && c.regEnd === '2027-03-20', JSON.stringify(c).slice(0, 300));
  ok('race confirmed=false (待确认)', c.confirmed === false);
  ok('race has sourceUrl', c.sourceUrl === 'https://example.org/agent-award-2027');
  ok('race trackId linked', c.trackId === 't1');
  ok('no-url item dropped', !races.some(x => x.name === '无来源的东西'));

  const r1b = await engine.discover({});
  ok('second discover no duplicate', r1b.found === 0 && store.getRaces().length === 1, JSON.stringify(r1b));

  store.patchRace(c.id, { registered: true, myProject: '示例项目：一个人也能干活' });
  const r2 = await engine.trackProgress({});
  console.log('track:', JSON.stringify(r2).slice(0, 300));
  ok('track ran 1', r2.tracked === 1);
  const after = store.getRaces()[0];
  ok('myStatus = shortlist', after.myStatus === 'shortlist', after.myStatus);
  ok('myStatusAt set', !!after.myStatusAt);
  ok('evidence url saved', (after.myStatusEvidence || '').includes('/list'), after.myStatusEvidence);
  ok('nextStage updated', after.nextStage === '12/26 全国总决赛', after.nextStage);

  console.log(`\n结果: ${pass} 通过, ${fail} 失败`);
} catch (e) {
  console.error('异常', e); fail++;
} finally {
  try { fs.rmSync(dataDir, { recursive: true, force: true }); } catch {}
  mock.closeAllConnections?.();
  mock.close(() => process.exit(fail ? 1 : 0));
  setTimeout(() => process.exit(fail ? 1 : 0), 2000).unref?.();
}
