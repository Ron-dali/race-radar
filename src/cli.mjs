#!/usr/bin/env node
// 赛事雷达 · 入口
//   race-radar            → 打开界面（首次向导 / 之后直接看）
//   race-radar --scan     → 立即搜一次（静默）
//   race-radar --boot     → 开机静默：按频率决定要不要搜
//   race-radar --reset    → 重置配置
import { startServer } from './server.mjs';
import * as store from './store.mjs';
import { discover, trackProgress } from './engine.mjs';

function log(...a) { console.log('[race-radar]', ...a); }

async function runScan() {
  const cfg = store.getConfig();
  if (!cfg.search?.apiKey || !cfg.llm?.apiKey) { log('无 API Key，跳过扫描'); return { skipped: true }; }
  try {
    const r1 = await discover({});
    const r2 = await trackProgress({});
    store.addScanRun({ at: new Date().toISOString(), discover: r1, track: r2 });
    cfg.lastScanAt = new Date().toISOString(); store.saveConfig({ lastScanAt: cfg.lastScanAt });
    log('scan done: found', r1.found, '· tracked', r2.tracked);
    return { r1, r2 };
  } catch (e) {
    log('scan error:', e.message);
    store.addScanRun({ at: new Date().toISOString(), error: e.message });
  }
}

function openBrowser(url) {
  try {
    // 用 spawn 而不是 exec 的 shell，避免路径里的引号问题
    const cp = process.getBuiltinModule ? process.getBuiltinModule('node:child_process') : null;
    const mod = cp || require('node:child_process');
    if (process.platform === 'win32') mod.spawn('cmd', ['/c', 'start', '', url], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
    else if (process.platform === 'darwin') mod.spawn('open', [url], { detached: true, stdio: 'ignore' }).unref();
    else mod.spawn('xdg-open', [url], { detached: true, stdio: 'ignore' }).unref();
  } catch { /* ignore */ }
}

export async function main(argv = process.argv.slice(2)) {
  const isScan = argv.includes('--scan');
  const isBoot = argv.includes('--boot');
  const isReset = argv.includes('--reset');

  if (isReset) { store.resetConfig(); log('config reset ✔'); return; }

  if (isScan) { await runScan(); log('done --scan'); return; }

  if (isBoot) {
    const cfg = store.getConfig();
    if (cfg.scanFrequency === 'manual') { log('frequency=manual → skip'); return; }
    const last = cfg.lastScanAt ? new Date(cfg.lastScanAt) : null;
    const hours = cfg.scanFrequency === '6h' ? 6 : cfg.scanFrequency === 'weekly' ? 168 : 24;
    const due = !last || (Date.now() - last.getTime()) > hours * 3600 * 1000;
    if (due) { log('boot: scanning…'); await runScan(); } else { log('boot: not due'); }
    return;
  }

  // 默认：起本地服务
  const { port, url } = await startServer(Number(process.env.RR_PORT) || 3344);
  log('服务已启动 → ' + url);
  if (!argv.includes('--no-open') && !process.env.RR_NO_OPEN) openBrowser(url);
  log('按 Ctrl+C 退出');
}

// 直接执行（node src/cli.mjs 或 SEA exe）
const isMain = (() => {
  try {
    if (process.getBuiltinModule) {
      const sea = process.getBuiltinModule('node:sea');
      if (sea && sea.isSea && sea.isSea()) return true;
    }
  } catch {}
  return /cli\.mjs$/i.test(process.argv[1] || '') || process.env.RR_BUNDLED === '1';
})();
if (isMain) {
  main().then(() => { if (process.argv.includes('--scan') || process.argv.includes('--boot') || process.argv.includes('--reset')) process.exit(0); }).catch(e => { log('fatal:', e.message); process.exit(1); });
}
