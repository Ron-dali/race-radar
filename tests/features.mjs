// 新增功能测试：关键词轮换 pickKeywords / 扫描实时进度 / 手动添加赛事 API
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(__dirname, '..', 'data-test2');
fs.rmSync(dataDir, { recursive: true, force: true });
process.env.RR_DATA_DIR = dataDir;

// 静态 import（与 smoke.mjs 保持一致 → 退出稳定）
import { startServer } from '../src/server.mjs';
import * as engine from '../src/engine.mjs';
import * as store from '../src/store.mjs';

let pass = 0, fail = 0;
const ok = (n, c, e = '') => { if (c) { pass++; console.log('  ✅', n); } else { fail++; console.log('  ❌', n, e); } };

// ── pickKeywords 单元：轮换 + 上限 ──
try {
  const kws = ['k1', 'k2', 'k3', 'k4', 'k5', 'k6', 'k7', 'k8', 'k9'];
  const a = engine.pickKeywords(kws, 0, 8);
  ok('pickKeywords picks all when <= limit (4 kw → 4)', engine.pickKeywords(['a','b','c','d'], 0, 8).picked.length === 4);
  ok('pickKeywords limit caps at 8', a.picked.length === 8, JSON.stringify(a));
  ok('pickKeywords rotates: next call starts at cursor', JSON.stringify(engine.pickKeywords(kws, a.nextCursor, 8).picked.slice(0, 2)) === JSON.stringify(['k9', 'k1']), JSON.stringify(engine.pickKeywords(kws, a.nextCursor, 8)));
  ok('pickKeywords no dup within a round', new Set(a.picked).size === a.picked.length);
  ok('pickKeywords empty → []', engine.pickKeywords([], 0, 8).picked.length === 0);
  ok('pickKeywords cursor 0 with 4 kw returns all 4 in order', JSON.stringify(engine.pickKeywords(['a','b','c','d'], 0, 8).picked) === JSON.stringify(['a','b','c','d']));
} catch (e) { fail++; console.log('  ❌ pickKeywords threw', e.message); }

// ── 手动添加 API + 轮换游标 ──
const { server, port } = await startServer(3344);
const base = `http://127.0.0.1:${port}`;
const req = async (p, body) => {
  const opt = { headers: { Connection: 'close' } };
  if (body !== undefined) { opt.method = 'POST'; opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(body); }
  const r = await fetch(base + p, opt);
  return r.json();
};
try {
  await req('/api/config', { onboarded: true, tracks: [{ id: 't1', name: 'AI', keywords: ['k1','k2','k3'] }] });

  // 手动添加
  let r = await req('/api/add-race', { name: '我的测试赛事', url: 'example.org/race', host: '我', prize: '1 万元', trackId: 't1', level: 'A', regEnd: '2099-12-31', mode: 'online', location: '线上', registered: true });
  ok('add-race returns ok', r.ok === true, JSON.stringify(r).slice(0, 200));
  ok('manual race persisted', r.race && r.race.source === 'manual' && r.race.confirmed === true, JSON.stringify(r.race || {}).slice(0, 200));
  ok('url auto-prefixed https', r.race.url === 'https://example.org/race', r.race.url);
  ok('manual race fields kept (host/prize/level)', r.race.host === '我' && r.race.prize === '1 万元' && r.race.level === 'A');
  ok('registered flag set', r.race.registered === true && r.race.myStatus === 'registered');
  ok('manual race appears in store', store.getRaces().some(x => x.name === '我的测试赛事'));

  // 缺名称 → 400
  r = await req('/api/add-race', { url: 'https://x.org' });
  ok('add-race rejects empty name', r.ok === false || r.error, JSON.stringify(r).slice(0, 120));

  // 坏 URL
  r = await req('/api/add-race', { name: '坏链接', url: 'not a url' });
  ok('add-race rejects bad url', r.ok === false, JSON.stringify(r).slice(0, 120));

  // scan-state endpoint
  r = await req('/api/scan-state');
  ok('scan-state returns state object', r.ok === true && !!r.state && typeof r.state.scanning === 'boolean', JSON.stringify(r).slice(0, 200));

  // bootstrap state has scan
  r = await req('/api/bootstrap');
  ok('bootstrap.state.scan present', !!r.state && !!r.state.scan && typeof r.state.scan.elapsedMs === 'number', JSON.stringify(r.state).slice(0, 200));
} catch (e) { fail++; console.log('  ❌ API threw', e.message); }

console.log(`\n结果: ${pass} 通过, ${fail} 失败`);
try { fs.rmSync(dataDir, { recursive: true, force: true }); } catch {}
server.closeAllConnections?.();
server.close(() => { process.exitCode = fail ? 1 : 0; /* 不调 process.exit——让事件循环自然退出，避免 Node24/Windows 的 libuv 断言 */ });
setTimeout(() => { process.exitCode = fail ? 1 : 0; }, 500).unref?.();
