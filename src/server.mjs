// 赛事雷达 · 本地 HTTP 服务（零依赖）
// 127.0.0.1 only —— 不对外网开放
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as store from './store.mjs';
import { SEED_RACES, SEED_TRACKS } from './seed.mjs';
import { allStrings } from './i18n.mjs';
import { discover, trackProgress, MY_STATUSES } from './engine.mjs';
import { setAutostart, getAutostart } from './autostart.mjs';
import { makeManualRace } from './manual.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_DIR = path.join(__dirname, '..', 'web');

let scanning = false;
let lastProgress = '';
// 扫描实时状态（给前端轮询：正在检索第几个 / 关键词 / 已耗时）
let scanState = { scanning: false, stage: '', index: 0, total: 0, keyword: '', startedAt: 0, keywordStartedAt: 0, found: 0, errors: 0, expired: 0 };

function liveState() {
  const now = Date.now();
  return {
    scanning: scanState.scanning, stage: scanState.stage,
    index: scanState.index, total: scanState.total, keyword: scanState.keyword,
    found: scanState.found, errors: scanState.errors, expired: scanState.expired,
    elapsedMs: scanState.startedAt ? now - scanState.startedAt : 0,
    keywordElapsedMs: scanState.keywordStartedAt ? now - scanState.keywordStartedAt : 0
  };
}
function onScanProgress(p) {
  if (!p) return;
  if (typeof p === 'string') { lastProgress = p; return; }
  if (p.stage === 'start') { scanState.stage = 'searching'; scanState.total = p.total || 0; scanState.index = 0; scanState.startedAt = Date.now(); scanState.keywordStartedAt = 0; scanState.found = 0; scanState.errors = 0; scanState.expired = 0; }
  else if (p.stage === 'searching') { scanState.stage = 'searching'; scanState.index = p.index; scanState.total = p.total; scanState.keyword = p.keyword; scanState.keywordStartedAt = Date.now(); }
  else if (p.stage === 'keywordDone') { scanState.stage = 'searching'; scanState.index = p.index; scanState.total = p.total; scanState.keyword = p.keyword; scanState.keywordStartedAt = 0; scanState.found = (scanState.found || 0) + (p.found || 0); if (p.error) scanState.errors++; }
  else if (p.stage === 'done') { scanState.stage = 'done'; scanState.found = p.found ?? scanState.found; scanState.errors = p.errors ?? scanState.errors; scanState.expired = p.expired ?? scanState.expired; scanState.keyword = ''; }
  lastProgress = typeof p === 'object' ? (p.keyword ? `${p.stage}:${p.keyword}` : p.stage) : p;
}

function send(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(body);
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let d = ''; req.on('data', c => { d += c; if (d.length > 2e6) { reject(new Error('body too large')); req.destroy(); } });
    req.on('end', () => { try { resolve(d ? JSON.parse(d) : {}); } catch (e) { reject(new Error('bad json')); } });
    req.on('error', reject);
  });
}

function mime(p) {
  const e = path.extname(p).toLowerCase();
  return ({ '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' })[e] || 'application/octet-stream';
}

function serveStatic(res, p) {
  if (!p || p === '/' || p === '') p = '/index.html';
  const rel = path.normalize(p).replace(/^([/\\])+/, '').replace(/\\/g, '/');
  // 打包成 SEA exe 后：网页资源内嵌在 exe 里，从 node:sea 的资产读取
  if (store.isSea()) {
    try {
      const sea = process.getBuiltinModule('node:sea');
      const buf = sea.getRawAsset('web/' + rel);
      res.writeHead(200, { 'Content-Type': mime('x' + path.extname(rel)), 'Cache-Control': 'no-cache' });
      return res.end(Buffer.from(buf));
    } catch (e) { return send(res, 404, { error: 'not found (sea)' }); }
  }
  const fp = path.join(WEB_DIR, rel);
  if (!fp.startsWith(WEB_DIR)) return send(res, 403, { error: 'forbidden' });
  if (!fs.existsSync(fp) || fs.statSync(fp).isDirectory()) return send(res, 404, { error: 'not found' });
  res.writeHead(200, { 'Content-Type': mime(fp), 'Cache-Control': 'no-cache' });
  res.end(fs.readFileSync(fp));
}

export function createApp() {
  const server = http.createServer(async (req, res) => {
    try {
      const u = new URL(req.url, 'http://127.0.0.1');
      const p = u.pathname;

      // ── API ──
      if (p.startsWith('/api/')) {
        const m = req.method;

        if (p === '/api/bootstrap' && m === 'GET') {
          const cfg = store.getConfig();
          const races = store.getRaces();
          const scans = store.getScans();
          return send(res, 200, {
            cfg, races, scans, providers: [], statuses: MY_STATUSES,
            i18n: { zh: allStrings('zh'), en: allStrings('en') },
            dataDir: store.dataDir(),
            state: { scanning, progress: lastProgress, scan: liveState() }
          });
        }

        // 扫描实时状态（前端每 500ms 轮询：正在检索第几个 / 关键词 / 已耗时）
        if (p === '/api/scan-state' && m === 'GET') {
          return send(res, 200, { ok: true, state: liveState() });
        }
        // 手动添加赛事
        if (p === '/api/add-race' && m === 'POST') {
          const b = await readBody(req);
          try {
            const race = makeManualRace(b || {});
            const cfg = store.getConfig();
            const tr = (cfg.tracks || []).find(t => t.id === race.trackId) || null;
            const all = store.getRaces();
            store.saveRaces([...all, race]);
            return send(res, 200, { ok: true, race, track: tr ? tr.name : '', races: store.getRaces() });
          } catch (e) { return send(res, 400, { ok: false, error: e.message }); }
        }

        if (p === '/api/config' && m === 'POST') {
          const b = await readBody(req);
          const cfg = store.saveConfig(b);
          return send(res, 200, { ok: true, cfg });
        }
        if (p === '/api/reset-config' && m === 'POST') {
          return send(res, 200, { ok: true, cfg: store.resetConfig() });
        }
        if (p === '/api/autostart' && m === 'POST') {
          const b = await readBody(req);
          try { const r = await setAutostart(!!b.on); return send(res, 200, { ok: true, ...r }); }
          catch (e) { return send(res, 200, { ok: false, error: e.message }); }
        }
        if (p === '/api/autostart' && m === 'GET') {
          return send(res, 200, { ok: true, on: await getAutostart() });
        }
        if (p === '/api/save-races' && m === 'POST') {
          const b = await readBody(req);
          if (!Array.isArray(b.races)) return send(res, 400, { error: 'races must be array' });
          store.saveRaces(b.races);
          return send(res, 200, { ok: true, count: b.races.length });
        }
        if (p === '/api/patch-race' && m === 'POST') {
          const b = await readBody(req);
          const r = store.patchRace(b.id, b.patch || {});
          if (!r) return send(res, 404, { error: 'race not found' });
          return send(res, 200, { ok: true, race: r });
        }
        if (p === '/api/delete-race' && m === 'POST') {
          const b = await readBody(req);
          const ok = store.deleteRace(b.id);
          return send(res, 200, { ok });
        }
        // 隐藏（软删除）：列表不显示、下次搜索不再报、可恢复
        if (p === '/api/hide-race' && m === 'POST') {
          const b = await readBody(req);
          const r = store.patchRace(b.id, { hidden: true, hiddenAt: new Date().toISOString() });
          if (!r) return send(res, 404, { ok: false, error: 'race not found' });
          return send(res, 200, { ok: true, race: r });
        }
        // 恢复被隐藏的赛事
        if (p === '/api/restore-race' && m === 'POST') {
          const b = await readBody(req);
          const r = store.patchRace(b.id, { hidden: false, hiddenAt: '' });
          if (!r) return send(res, 404, { ok: false, error: 'race not found' });
          return send(res, 200, { ok: true, race: r });
        }
        // 清理重复赛事（同赛事多版本 → 只留信息更全的一条）
        if (p === '/api/clean-duplicates' && m === 'POST') {
          try {
            const { cleanDuplicates } = await import('./engine.mjs');
            const r = cleanDuplicates();
            return send(res, 200, { ok: true, ...r, races: store.getRaces() });
          } catch (e) { return send(res, 200, { ok: false, error: e.message }); }
        }
        if (p === '/api/seed' && m === 'POST') {
          const b = await readBody(req) || {};
          const cfg = store.getConfig();
          const races = store.getRaces();
          // only add missing seed ids
          const have = new Set(races.map(r => r.id));
          const add = SEED_RACES.filter(r => !have.has(r.id));
          store.saveRaces([...races, ...add]);
          if (b.tracks && !cfg.tracks.length) store.saveConfig({ tracks: SEED_TRACKS });
          return send(res, 200, { ok: true, added: add.length });
        }
        if (p === '/api/scan' && m === 'POST') {
          if (scanning) return send(res, 409, { error: 'already scanning', progress: lastProgress });
          const b = await readBody(req);
          scanning = true; lastProgress = 'start';
          scanState = { scanning: true, stage: 'searching', index: 0, total: 0, keyword: '', startedAt: Date.now(), keywordStartedAt: 0, found: 0, errors: 0, expired: 0 };
          try {
            const r1 = await discover({ trackId: b.trackId || '', onProgress: onScanProgress });
            lastProgress = 'track';
            scanState.stage = 'track';
            const r2 = await trackProgress({});
            store.addScanRun({ at: new Date().toISOString(), discover: r1, track: r2 });
            const cfg = store.getConfig(); cfg.lastScanAt = new Date().toISOString(); store.saveConfig({ lastScanAt: cfg.lastScanAt });
            return send(res, 200, { ok: true, discover: r1, track: r2, races: store.getRaces() });
          } catch (e) {
            return send(res, 400, { ok: false, error: e.message });
          } finally { scanning = false; lastProgress = ''; scanState.scanning = false; scanState.stage = 'done'; }
        }
        if (p === '/api/track' && m === 'POST') {
          try {
            const b = await readBody(req);
            const r = await trackProgress({ raceId: b.raceId || '' });
            return send(res, 200, { ok: true, ...r, races: store.getRaces() });
          } catch (e) { return send(res, 400, { ok: false, error: e.message }); }
        }
        return send(res, 404, { error: 'unknown api: ' + p });
      }

      // ── 静态 ──
      if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, { error: 'method' });
      return serveStatic(res, p);
    } catch (e) {
      console.error('[server] ', e);
      return send(res, 500, { error: e.message });
    }
  });
  return server;
}

export function startServer(port = 3344, host = '127.0.0.1') {
  const server = createApp();
  return new Promise((resolve, reject) => {
    server.once('error', (e) => {
      // 端口被占 → 试下一个
      if (e.code === 'EADDRINUSE' && port < 3364) { resolve(startServer(port + 1, host)); }
      else reject(e);
    });
    server.listen(port, host, () => resolve({ server, port, url: `http://${host}:${port}` }));
  });
}
