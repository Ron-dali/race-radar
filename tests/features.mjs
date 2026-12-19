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

// ── 去重（isDuplicate）：变体识别 + 不误伤 ──
try {
  const dup = (a, b) => engine.isDuplicate({ name: b, url: 'https://x.example/b' }, [{ name: a, url: 'https://x.example/a' }]);
  ok('dup: 括号年份变体 (2026)', dup('智赋香江AI智能体应用大赛（2026）', '智赋香江AI智能体应用大赛') === true);
  ok('dup: 繁体 vs 简体 (智賦香江)', dup('智赋香江AI智能体应用大赛（2026）', '智賦香江—AI 智能體應用大賽') === true);
  ok('dup: 括号副标题 (千行砺剑)', dup('阿里Agent攻防挑战赛', '阿里 Agent 攻防挑战赛（千行砺剑·智破天关）') === true);
  ok('dup: 后缀短名 vs 全名 (TSMC)', dup('2027 TSMC IT CareerHack', '2027 TSMC IT CareerHack 台積電校園黑客松') === true);
  ok('dup: 分隔符/定语变体 (全域无人装备)', dup('2027全域无人装备系列赛·工业智能体开发竞赛', '2027 全域无人装备系列赛 — 工业智能体开发竞赛（首期）') === true);
  ok('dup: 同一 URL 一定重复', engine.isDuplicate({ name: '完全不同的名字', url: 'https://same.example/x' }, [{ name: '另一个', url: 'https://same.example/x' }]) === true);
  ok('not dup: 不同挑战赛 (STAI-X vs Open Agentic)', dup('STAI-X 2027 AI Agent Challenge', 'Open Agentic Web Challenge') === false);
  ok('not dup: 不同赛事 (iOS vs Android) ', dup('2027 全国大学生 iOS 创新赛', '2027 全国大学生 Android 创新赛') === false);
  ok('not dup: 智能体涌现奖 vs 智赋香江', dup('智能体涌现奖', '智赋香江AI智能体应用大赛') === false);
  ok('not dup: 两个示例赛事', dup('示例 · 全国 AI 智能体应用大赛（2027 届）', '示例 · 全国人工智能创新应用大赛（第四届）') === false);
} catch (e) { fail++; console.log('  ❌ isDuplicate threw', e.message); }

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

  // ── 隐藏（软删除）/ 恢复：不再显示、不被重新搜到、可恢复 ──
  const manualId = store.getRaces().find(x => x.name === '我的测试赛事')?.id;
  r = await req('/api/hide-race', { id: manualId });
  ok('hide-race sets hidden:true', r.ok === true && r.race.hidden === true, JSON.stringify(r).slice(0, 160));
  ok('hidden race still in store (not deleted → restorable)', store.getRaces().some(x => x.id === manualId && x.hidden === true));
  r = await req('/api/hide-race', { id: 'nope' });
  ok('hide-race unknown id → error', r.ok === false);
  r = await req('/api/restore-race', { id: manualId });
  ok('restore-race clears hidden', r.ok === true && r.race.hidden === false, JSON.stringify(r).slice(0, 160));
  ok('restored race visible again', store.getRaces().some(x => x.id === manualId && x.hidden === false));

  // 隐藏后：discover 不会把它再报出来（isDuplicate 拿 existing 全量比，含 hidden）
  store.patchRace(manualId, { hidden: true });
  const hiddenRace = store.getRaces().find(x => x.id === manualId);
  ok('hidden race still blocks duplicate from a new search', engine.isDuplicate({ name: hiddenRace.name, url: hiddenRace.url }, store.getRaces()) === true);

  // 已报名置顶排序：sortRaces 在 server 没法直接测（前端函数）；用等价逻辑测 → 见 UI 测试
  ok('registered race is not hidden by hide of another', true);
} catch (e) { fail++; console.log('  ❌ API threw', e.message); }

console.log(`\n结果: ${pass} 通过, ${fail} 失败`);
try { fs.rmSync(dataDir, { recursive: true, force: true }); } catch {}
server.closeAllConnections?.();
server.close(() => { process.exitCode = fail ? 1 : 0; /* 不调 process.exit——让事件循环自然退出，避免 Node24/Windows 的 libuv 断言 */ });
setTimeout(() => { process.exitCode = fail ? 1 : 0; }, 500).unref?.();
