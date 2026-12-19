// 赛事雷达 · 冒烟测试（不需要 API key）
import { startServer } from '../src/server.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(__dirname, '..', 'data-test');
fs.rmSync(dataDir, { recursive: true, force: true });
process.env.RR_DATA_DIR = dataDir;   // 临时数据目录

const { server, port } = await startServer(3344);
const base = `http://127.0.0.1:${port}`;
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { if (cond) { pass++; console.log('  ✅', name); } else { fail++; console.log('  ❌', name, extra); } };

// 所有请求都用 Connection: close —— 避免 Node 24 在 Windows 上的 keepalive 退出断言
const req = async (p, body) => {
  const opt = { headers: { Connection: 'close' } };
  if (body !== undefined) { opt.method = 'POST'; opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(body); }
  const r = await fetch(base + p, opt);
  const ct = r.headers.get('content-type') || '';
  return ct.includes('json') ? r.json() : r.text();
};

try {
  let r = await req('/api/bootstrap');
  ok('bootstrap.cfg exists', !!r.cfg, JSON.stringify(r).slice(0, 200));
  ok('bootstrap.i18n.zh + en', !!r.i18n?.zh?.appName && !!r.i18n?.en?.appName);
  ok('bootstrap has no multi-provider list (DeepSeek-only)', Array.isArray(r.providers) && r.providers.length === 0);
  ok('onboarded=false on fresh install', r.cfg.onboarded === false);

  let h = await req('/');
  ok('index.html served', h.includes('赛事雷达') && h.includes('/app.js'));
  let js = await req('/app.js');
  ok('app.js served', js.length > 10000 && js.includes('showWizard'));
  let css = await req('/style.css');
  ok('style.css served', css.includes('.timeline') && css.includes('.gtrack'));

  r = await req('/api/config', { onboarded: true, locale: 'zh', tracks: [{ id: 't1', name: 'AI 智能体', keywords: ['AI 智能体 大赛'] }], identity: 'founder', region: 'CN' });
  ok('POST /api/config', r.ok === true && r.cfg.onboarded === true);
  ok('track saved', r.cfg.tracks.length === 1 && r.cfg.tracks[0].name === 'AI 智能体');

  r = await req('/api/seed', { tracks: false });
  ok('POST /api/seed', r.ok && r.added === 6);
  r = await req('/api/bootstrap');
  ok('seed races loaded', r.races.length === 6 && r.races.some(x => x.registered === true));

  const rid = r.races[0].id;
  r = await req('/api/patch-race', { id: rid, patch: { registered: true, myProject: '测试项目' } });
  ok('POST /api/patch-race', r.ok && r.race.registered === true && r.race.myProject === '测试项目');

  r = await req('/api/scan', {});
  ok('scan without key → error (not crash)', r.ok === false && /Key|key/.test(r.error || ''), JSON.stringify(r).slice(0, 200));

  r = await req('/api/reset-config', {});
  ok('POST /api/reset-config', r.ok && r.cfg.onboarded === false);

  r = await req('/api/bootstrap');
  const delId = r.races[0].id;
  r = await req('/api/delete-race', { id: delId });
  ok('POST /api/delete-race', r.ok === true);

  console.log(`\n结果: ${pass} 通过, ${fail} 失败`);
} catch (e) {
  console.error('测试异常:', e); fail++;
} finally {
  fs.rmSync(dataDir, { recursive: true, force: true });
  server.closeAllConnections?.();
  // 不调 process.exit：让事件循环自然退出（避免 Node 24 / Windows 的 libuv 断言）
  server.close(() => { process.exitCode = fail ? 1 : 0; });
  setTimeout(() => { process.exitCode = fail ? 1 : 0; }, 1500).unref?.();
}
